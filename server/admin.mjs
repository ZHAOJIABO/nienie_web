import { isValidUsername } from './auth.mjs';
import { userEntitlements } from './shop.mjs';

const DAY = 86400000;
export const DEFAULT_TZ_OFFSET_MS = 8 * 3600 * 1000; // 默认北京时间 UTC+8
const iso = ms => new Date(ms).toISOString();
const day = (ms, tzOffsetMs = DEFAULT_TZ_OFFSET_MS) => new Date(ms + tzOffsetMs).toISOString().slice(0, 10);
const localDayStart = (ms, tzOffsetMs = DEFAULT_TZ_OFFSET_MS) =>
  Math.floor((ms + tzOffsetMs) / DAY) * DAY - tzOffsetMs;

export function parseAdminTzOffsetMs(env = process.env) {
  const raw = env?.ADMIN_TZ_OFFSET_MINUTES;
  if (raw === undefined || raw === null || String(raw).trim() === '') return DEFAULT_TZ_OFFSET_MS;
  const mins = Number(raw);
  if (!Number.isFinite(mins) || mins < -720 || mins > 840) return DEFAULT_TZ_OFFSET_MS;
  return Math.trunc(mins) * 60000;
}

// Two indexed range lookups, regardless of the number of users or toys.
export function rulesFor(store, username) {
  const read = store.db.prepare('SELECT toy_id,allowed FROM toy_rules WHERE scope=? AND subject=?');
  const map = (scope, subject) => new Map(read.all(scope, subject).map(r => [r.toy_id, Boolean(r.allowed)]));
  const defaults = map('global', '');
  const overrides = username ? map('user', username.toLowerCase()) : new Map();
  return { overrides, allows: id => overrides.get(id) ?? defaults.get(id) ?? true };
}

export function setAdmin(store, user, grant) {
  const db = store.db;
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(grant ? 'INSERT OR IGNORE INTO admins VALUES (?)' : 'DELETE FROM admins WHERE user_id=?').run(user.id);
    // Never elevate previously issued browser sessions.
    db.prepare('DELETE FROM sessions WHERE user_id=?').run(user.id);
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
}

export function isAdmin(store, session) {
  return session?.kind === 'user' && !!store.db.prepare('SELECT 1 FROM admins WHERE user_id=?').get(session.userId);
}

export function overview(store, catalog, username, now, tzOffsetMs = DEFAULT_TZ_OFFSET_MS) {
  const db = store.db;
  const today = localDayStart(now, tzOffsetMs);
  const start = today - 6 * DAY;
  const days = Array.from({length:7}, (_, i) => ({date:day(start+i*DAY, tzOffsetMs),count:0}));
  for (const r of db.prepare(`SELECT CAST((created_at-?)/86400000 AS INTEGER) AS bucket, COUNT(*) AS n
    FROM plays WHERE created_at BETWEEN ? AND ? GROUP BY bucket`).all(start,start,now)) days[r.bucket].count = r.n;
  const active = db.prepare('SELECT COUNT(DISTINCT owner_key) AS n FROM plays WHERE created_at BETWEEN ? AND ?').get(start,now).n;
  const totals = new Map(db.prepare('SELECT * FROM toy_totals').all().map(r => [r.toy_id,r.total]));
  const { allows } = rulesFor(store, null);
  const trialSet = new Set(store.listEnabledTrialToys());
  const toys = catalog.map(toyId => {
    const allowed = allows(toyId);
    const trial = trialSet.has(toyId);
    return {
      toyId,
      allowed,
      trial,
      // 展示用模式：disabled=全局禁用（需购买） | trial=免费体验1次 | unlimited=永久免费
      mode: !allowed ? 'disabled' : trial ? 'trial' : 'unlimited',
      count: totals.get(toyId) || 0,
    };
  });
  const audit = db.prepare('SELECT * FROM rule_audit ORDER BY id DESC LIMIT 50').all().map(r => ({
    actor:r.actor, username:r.username, toyId:r.toy_id, allowed:r.allowed === null ? null : Number(r.allowed) === 2 ? 'trial' : !!r.allowed, at:iso(r.created_at),
  }));
  return { username, users:db.prepare('SELECT COUNT(*) AS n FROM users').get().n,
    plays:[...totals.values()].reduce((a,b)=>a+b,0), today:days[6].count, active, toys, days, audit };
}

export function userList(store, catalog, q, page) {
  const db = store.db;
  const pattern = q.replaceAll('_', '!_') + '%';
  const total = db.prepare(`SELECT COUNT(*) AS n FROM users WHERE username LIKE ? ESCAPE '!'`).get(pattern).n;
  const rows = db
    .prepare(`SELECT id,username,created_at FROM users WHERE username LIKE ? ESCAPE '!' ORDER BY created_at DESC, username ASC LIMIT 51 OFFSET ?`)
    .all(pattern, (page - 1) * 50);
  const stats = db.prepare('SELECT COUNT(*) AS count, MAX(created_at) AS last FROM plays WHERE owner_key=?');
  const defaults = new Map(
    db.prepare(`SELECT toy_id, allowed FROM toy_rules WHERE scope = 'global' AND subject = ''`).all().map(r => [r.toy_id, Boolean(r.allowed)])
  );
  const readUserRules = db.prepare(`SELECT toy_id, allowed FROM toy_rules WHERE scope = 'user' AND subject = ?`);
  const totalToys = catalog.length;

  return {
    total,
    totalToys,
    more: rows.length > 50,
    users: rows.slice(0, 50).map(r => {
      const { count, last } = stats.get(`user:${r.id}`);
      const overrides = new Map(readUserRules.all(r.username.toLowerCase()).map(x => [x.toy_id, Boolean(x.allowed)]));
      const owned = userEntitlements(store, r.id);
      let allowedCount = 0;
      let grantedOverrideCount = 0;
      for (const id of catalog) {
        if (overrides.get(id) === true) grantedOverrideCount++;
        const allowed = overrides.has(id) ? overrides.get(id) : (owned.has(id) ? true : (defaults.get(id) ?? true));
        if (allowed) allowedCount++;
      }
      return {
        username: r.username,
        createdAt: iso(r.created_at),
        count,
        lastPlayedAt: last === null ? null : iso(last),
        allowedCount,
        totalToys,
        allAccess: totalToys > 0 && allowedCount === totalToys,
        allGrantedOverride: totalToys > 0 && grantedOverrideCount === totalToys,
        ownedCount: owned.size,
      };
    }),
  };
}

export function userDetail(store, catalog, user) {
  const { allows, overrides } = rulesFor(store, user.username);
  const owned = userEntitlements(store, user.id);
  const history = new Map(store.history(`user:${user.id}`).map(h => [h.toyId, h]));
  return {
    username: user.username,
    toys: catalog.map(toyId => ({
      toyId,
      allowed: overrides.has(toyId) ? overrides.get(toyId) : (owned.has(toyId) ? true : allows(toyId)),
      owned: owned.has(toyId),
      override: overrides.get(toyId) ?? null,
      count: 0,
      lastPlayedAt: null,
      ...history.get(toyId),
    })),
  };
}

export function changeRule(store, catalog, actor, body, now) {
  const { username, toyId, allowed, trial } = body;
  if (!catalog.includes(toyId) ||
      (username !== null && !isValidUsername(username))) return 'invalid_request';
  // 支持在全局权限中直接设置「免费体验1次」(trial: true) 或开关 trial
  if (trial !== undefined) {
    if (username !== null || typeof trial !== 'boolean') return 'invalid_request';
    if (allowed !== undefined && ![true, false, null].includes(allowed)) return 'invalid_request';
    const db = store.db;
    db.exec('BEGIN IMMEDIATE');
    try {
      store.setTrialToy(toyId, trial, now);
      if (trial) {
        // 开启「免费体验 1 次」时若当前被全局禁用，自动放开全局权限（恢复默认/允许）使试玩立即生效
        const cur = store.getRule('global', '', toyId);
        if (cur === false) store.deleteRule('global', '', toyId);
      } else if (allowed !== undefined) {
        if (allowed === null) store.deleteRule('global', '', toyId);
        else store.setRule('global', '', toyId, allowed, now);
      }
      db.prepare('INSERT INTO rule_audit(actor,username,toy_id,allowed,created_at) VALUES (?,?,?,?,?)')
        .run(actor, null, toyId, trial ? 2 : (allowed === null || allowed === undefined ? null : Number(allowed)), now);
      db.exec('COMMIT');
    } catch (e) { db.exec('ROLLBACK'); throw e; }
    return;
  }
  if (![true,false,null].includes(allowed)) return 'invalid_request';
  const user = username === null ? null : store.findUserByUsername(username);
  if (username !== null && !user) return 'unknown_user';
  const target = [user ? 'user' : 'global', username?.toLowerCase() ?? '', toyId];
  const db = store.db;
  db.exec('BEGIN IMMEDIATE');
  try {
    if (allowed === null) store.deleteRule(...target);
    else store.setRule(...target, allowed, now);
    // 管理员对全局显式点「授权（永久免费）」或「禁用（付费锁定）」时，关闭单次试玩标记，让三种模式清晰互斥
    if (user === null && (allowed === true || allowed === false)) {
      store.setTrialToy(toyId, false, now);
    }
    db.prepare('INSERT INTO rule_audit(actor,username,toy_id,allowed,created_at) VALUES (?,?,?,?,?)')
      .run(actor, user?.username ?? null, toyId, allowed === null ? null : Number(allowed), now);
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
}

export function changeUserAllRules(store, catalog, actor, body, now) {
  const { username, allowed } = body || {};
  if (typeof username !== 'string' || !isValidUsername(username) || ![true, false, null].includes(allowed)) {
    return 'invalid_request';
  }
  const user = store.findUserByUsername(username);
  if (!user) return 'unknown_user';
  const subject = user.username.toLowerCase();
  const db = store.db;
  db.exec('BEGIN IMMEDIATE');
  try {
    if (allowed === null) {
      store.deleteUserRules(subject);
    } else {
      for (const toyId of catalog) {
        store.setRule('user', subject, toyId, allowed, now);
      }
    }
    db.prepare('INSERT INTO rule_audit(actor,username,toy_id,allowed,created_at) VALUES (?,?,?,?,?)')
      .run(actor, user.username, '*', allowed === null ? null : Number(allowed), now);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
