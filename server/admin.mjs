import { isValidUsername } from './auth.mjs';

const DAY = 86400000;
const iso = ms => new Date(ms).toISOString();
const day = ms => iso(ms).slice(0, 10);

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

export function overview(store, catalog, username, now) {
  const db = store.db;
  const today = Math.floor(now / DAY) * DAY;
  const start = today - 6 * DAY;
  const days = Array.from({length:7}, (_, i) => ({date:day(start+i*DAY),count:0}));
  for (const r of db.prepare(`SELECT CAST((created_at-?)/86400000 AS INTEGER) AS bucket, COUNT(*) AS n
    FROM plays WHERE created_at BETWEEN ? AND ? GROUP BY bucket`).all(start,start,now)) days[r.bucket].count = r.n;
  const active = db.prepare('SELECT COUNT(DISTINCT owner_key) AS n FROM plays WHERE created_at BETWEEN ? AND ?').get(start,now).n;
  const totals = new Map(db.prepare('SELECT * FROM toy_totals').all().map(r => [r.toy_id,r.total]));
  const { allows } = rulesFor(store, null);
  const toys = catalog.map(toyId => ({toyId, allowed:allows(toyId), count:totals.get(toyId) || 0}));
  const audit = db.prepare('SELECT * FROM rule_audit ORDER BY id DESC LIMIT 50').all().map(r => ({
    actor:r.actor, username:r.username, toyId:r.toy_id, allowed:r.allowed === null ? null : !!r.allowed, at:iso(r.created_at),
  }));
  return { username, users:db.prepare('SELECT COUNT(*) AS n FROM users').get().n,
    plays:[...totals.values()].reduce((a,b)=>a+b,0), today:days[6].count, active, toys, days, audit };
}

export function userList(store, q, page) {
  const rows = store.db.prepare(`SELECT id,username,created_at FROM users WHERE username LIKE ? ESCAPE '!' ORDER BY username LIMIT 21 OFFSET ?`)
    .all(q.replaceAll('_','!_')+'%', (page-1)*20);
  const stats = store.db.prepare('SELECT COUNT(*) AS count, MAX(created_at) AS last FROM plays WHERE owner_key=?');
  return { more:rows.length > 20, users:rows.slice(0,20).map(r => {
    const {count,last} = stats.get(`user:${r.id}`);
    return {username:r.username, createdAt:iso(r.created_at), count, lastPlayedAt:last === null ? null : iso(last)};
  }) };
}

export function userDetail(store, catalog, user) {
  const { allows, overrides } = rulesFor(store, user.username);
  const history = new Map(store.history(`user:${user.id}`).map(h => [h.toyId,h]));
  return { username:user.username, toys:catalog.map(toyId => ({toyId, allowed:allows(toyId),
    override:overrides.get(toyId) ?? null, count:0, lastPlayedAt:null, ...history.get(toyId)})) };
}

export function changeRule(store, catalog, actor, body, now) {
  const { username, toyId, allowed } = body;
  if (!catalog.includes(toyId) || ![true,false,null].includes(allowed) ||
      (username !== null && !isValidUsername(username))) return 'invalid_request';
  const user = username === null ? null : store.findUserByUsername(username);
  if (username !== null && !user) return 'unknown_user';
  const target = [user ? 'user' : 'global', username?.toLowerCase() ?? '', toyId];
  const db = store.db;
  db.exec('BEGIN IMMEDIATE');
  try {
    if (allowed === null) store.deleteRule(...target);
    else store.setRule(...target, allowed, now);
    db.prepare('INSERT INTO rule_audit(actor,username,toy_id,allowed,created_at) VALUES (?,?,?,?,?)')
      .run(actor, user?.username ?? null, toyId, allowed === null ? null : Number(allowed), now);
    db.exec('COMMIT');
  } catch (e) { db.exec('ROLLBACK'); throw e; }
}
