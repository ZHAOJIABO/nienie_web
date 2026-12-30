// 脆皮捏捏后端：同源 API + 白名单静态站点，零第三方依赖（Node 内置 http / crypto / node:sqlite）。
import { createGa4 } from './ga4.mjs';
import { createServer } from 'node:http';
import { createHash, randomBytes } from 'node:crypto';
import { createReadStream, readFileSync, realpathSync, statSync } from 'node:fs';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { changeRule, changeUserAllRules, isAdmin, overview, parseAdminTzOffsetMs, rulesFor, userDetail, userList } from './admin.mjs';
import { initVisitors, noteGuest, linkGuest, visitors } from './visitors.mjs';
import { adminAnalytics, initAnalytics, migrateActivity, recordActivity } from './analytics.mjs';
import { createGeoLocale } from './geo.mjs';
import { createPancake } from './pancake.mjs';
import {
  adminCreateProduct,
  adminSandboxRefund,
  adminShopOverview,
  adminUpdateProduct,
  createCheckoutOrder,
  getShopPayload,
  handleShopWebhook,
  hasEntitlement,
  initShop,
  syncPendingOrdersFromSandbox,
  userEntitlements,
} from './shop.mjs';
import { Store } from './db.mjs';
import { createCatalog } from './catalog.mjs';
import {
  hashPassword,
  verifyPassword,
  isValidUsername,
  isValidPassword,
  isValidToyId,
  isValidUuid,
} from './auth.mjs';

export const COOKIE_NAME = 'sq_session';
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const FREE_TRIAL_TOYS = ['sweetpotato', 'pineapple', 'peach', 'diy'];
export const FREE_TRIAL_THRESHOLD_PCT = 60;
const MAX_BODY = 16 * 1024;

// ── 静态站点白名单 ──────────────────────────────────────
// 只允许站点运行需要的文件；后端文件、文档、wxapp、隐藏文件一律不可经 HTTP 访问。
const STATIC_FILES = new Set(['index.html', 'favicon.ico', 'sounds.js', 'admin/index.html', 'admin/admin.js', 'admin/admin.css']);
const STATIC_DIRS = ['css/', 'js/', 'sounds/', 'docs/', 'assets/'];
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mp3': 'audio/mpeg',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

function resolveStatic(realRoot, pathname) {
  let decoded;
  try {
    decoded = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (decoded.includes('\0') || decoded.includes('\\')) return null;
  if (decoded === '/') decoded = '/index.html';
  if (decoded === '/admin/' || decoded === '/admin') decoded = '/admin/index.html';
  const rel = decoded.replace(/^\/+/, '');
  if (!rel) return null;
  const segs = rel.split('/');
  for (const seg of segs) {
    if (!seg || seg === '.' || seg === '..' || seg.startsWith('.')) return null;
  }
  const allowed =
    STATIC_FILES.has(rel) || STATIC_DIRS.some(d => rel.startsWith(d) && rel.length > d.length);
  if (!allowed) return null;
  const abs = resolve(realRoot, rel);
  if (!abs.startsWith(realRoot + sep)) return null;
  let real;
  try {
    real = realpathSync(abs);
  } catch {
    return null;
  }
  if (!real.startsWith(realRoot + sep)) return null;
  let stat;
  try {
    stat = statSync(real);
  } catch {
    return null;
  }
  if (!stat.isFile()) return null;
  if (!MIME[extname(real).toLowerCase()]) return null;
  return { real, rel, stat };
}

// ── 小工具 ──────────────────────────────────────────────
function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

function sendError(res, status, code) {
  sendJson(res, status, { error: code });
}

function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (k && !(k in out)) {
      try {
        out[k] = decodeURIComponent(v);
      } catch {
        out[k] = v;
      }
    }
  }
  return out;
}

function sha256hex(s) {
  return createHash('sha256').update(s).digest('hex');
}

function readRawBody(req, limit = MAX_BODY) {
  return new Promise(resolvePromise => {
    const cl = req.headers['content-length'];
    if (cl && Number(cl) > limit) {
      req.resume();
      resolvePromise({ ok: false, status: 413, code: 'payload_too_large' });
      return;
    }
    const chunks = [];
    let size = 0;
    let done = false;
    const finish = r => {
      if (done) return;
      done = true;
      resolvePromise(r);
    };
    req.on('data', c => {
      if (done) return;
      size += c.length;
      if (size > limit) {
        finish({ ok: false, status: 413, code: 'payload_too_large' });
        req.resume();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (done) return;
      finish({ ok: true, buffer: Buffer.concat(chunks) });
    });
    req.on('error', () => finish({ ok: false, status: 400, code: 'invalid_request' }));
  });
}

function readJsonBody(req, limit = MAX_BODY) {
  return readRawBody(req, limit).then(raw => {
    if (!raw.ok) return raw;
    let value;
    try {
      value = JSON.parse(raw.buffer.toString('utf8'));
    } catch {
      return { ok: false, status: 400, code: 'invalid_json' };
    }
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return { ok: false, status: 400, code: 'invalid_json' };
    }
    return { ok: true, value };
  });
}

// 只接受同源发起的 POST：浏览器带 Origin / Sec-Fetch-Site，用来挡跨站请求伪造
function isCrossOrigin(req) {
  const origin = req.headers.origin;
  if (origin) {
    if (origin === 'null') return true;
    try {
      if (new URL(origin).host !== req.headers.host) return true;
    } catch {
      return true;
    }
  }
  const sfs = req.headers['sec-fetch-site'];
  if (sfs && sfs !== 'same-origin' && sfs !== 'none') return true;
  return false;
}

export function createApp({ root, dbPath, now = () => Date.now(), env = process.env, pancake: customPancake, ga4Transport } = {}) {
  const resolvedRoot = resolve(root);
  let realRoot = resolvedRoot;
  try {
    realRoot = realpathSync(resolvedRoot);
  } catch {}
  const store = new Store(dbPath);
  const baseToys = createCatalog(resolvedRoot);
  store.initDefaultTrialToys(FREE_TRIAL_TOYS, now());
  initAnalytics(store);
  initVisitors(store, now());
  initShop(store, baseToys(), now());
  store.ga4 = createGa4(store.db, env, now, ga4Transport);
  const pancake = customPancake || createPancake(env, { now });
  const adminTzOffsetMs = parseAdminTzOffsetMs(env);
  const geoLocale = createGeoLocale({
    xdbPath: env.IP2REGION_XDB_PATH || '',
    trustProxy: env.TRUST_PROXY === '1',
  });

  function legalConfig() {
    return {
      operator: String(env.LEGAL_OPERATOR || '').trim(),
      supportEmail: String(env.SUPPORT_EMAIL || '').trim(),
      effectiveDate: String(env.LEGAL_EFFECTIVE_DATE || '').trim(),
      sandbox: Boolean(pancake.sandbox),
      shopMode: pancake.mode,
    };
  }

  function isTrialToy(toyId) {
    return store.isTrialToyEnabled(toyId);
  }

  // 是否拥有该玩具的永久/无限使用权（不含免费单次试玩）
  function hasFullAccess(session, toyId) {
    const username = session && session.kind === 'user' ? session.username : null;
    if (username) {
      const r = store.getRule('user', username.toLowerCase(), toyId);
      if (r !== undefined) return r;
      if (hasEntitlement(store, session.userId, toyId)) return true;
    }
    const g = store.getRule('global', '', toyId);
    if (g !== undefined) return g;
    return true;
  }

  // 是否属于"单次免费试玩模式"（未购、无个人特权、全局未免费开放的指定试玩款，或虽全局开放但属于指定试玩款且未购/无个人授权）
  // 注意：若管理员对某用户单独禁止（user rule === false），则连试玩也不允许。
  function isTrialOnly(session, toyId) {
    if (!isTrialToy(toyId)) return false;
    const username = session && session.kind === 'user' ? session.username : null;
    if (username) {
      const r = store.getRule('user', username.toLowerCase(), toyId);
      if (r !== undefined) return false; // 个人规则优先：true=永久无限，false=彻底禁用
      if (hasEntitlement(store, session.userId, toyId)) return false; // 已购：永久无限
    }
    // 全局规则如果显式禁止（allowed === 0），仍尊重全局禁用以保持向后兼容（管理员手动禁用时生效）
    const g = store.getRule('global', '', toyId);
    if (g === false) return false;
    return true;
  }

  // 生效顺序：该用户的单独规则 > 已购权益 > 全局规则 > 默认开放
  function effectiveAllowed(session, toyId) {
    return hasFullAccess(session, toyId);
  }

  // 判断当前身份对某玩具的访问与重置能力：
  // - full: 已购 / 个人授权 / 非试玩且全局开放 -> 进入与重置均无限制
  // - trial: 指定免费试玩款且未购 -> 进入永远允许（退出可续玩），达到阈值后 Reset 需要购买
  function accessInfo(session, toyId) {
    const allowed = effectiveAllowed(session, toyId);
    if (!allowed) {
      return { allowed: false, unlimited: false, trial: false, consumed: false, maxPct: 0, canReset: false };
    }
    if (!isTrialOnly(session, toyId)) {
      return { allowed: true, unlimited: true, trial: false, consumed: false, maxPct: 0, canReset: true };
    }
    const prog = session ? store.getTrialProgress(ownerKey(session), toyId) : null;
    const consumed = Boolean(prog && prog.consumedAt != null);
    return {
      allowed: true,
      unlimited: false,
      trial: true,
      consumed,
      maxPct: prog ? prog.maxPct : 0,
      canReset: !consumed,
    };
  }

  function allowedList(session) {
    const username = session && session.kind === 'user' ? session.username : null;
    const { overrides, allows } = rulesFor(store, username);
    const owned = session && session.kind === 'user' ? userEntitlements(store, session.userId) : new Set();
    return baseToys().filter(id => {
      if (overrides.has(id)) return overrides.get(id);
      if (owned.has(id)) return true;
      return allows(id);
    });
  }

  // Fixed windows, bounded memory. Trust forwarding headers only behind a private proxy.
  const limits = new Map();
  let inFlight = 0;
  function limited(req, category, max) {
    const proxyIP = process.env.TRUST_PROXY === '1' && req.headers['x-forwarded-for']?.split(',').at(-1).trim();
    const key = `${category}:${proxyIP || req.socket.remoteAddress}`;
    const time = now();
    let bucket = limits.get(key);
    if (!bucket || time >= bucket.until) {
      if (limits.size >= 20000) {
        for (const [k, v] of limits) if (time >= v.until) limits.delete(k);
        if (limits.size >= 20000) return true;
      }
      bucket = {until:time+60000, count:0};
      limits.set(key,bucket);
    }
    return ++bucket.count > max;
  }

  function ownerKey(session) {
    return session.kind === 'user' ? `user:${session.userId}` : `guest:${session.id}`;
  }

  function mePayload(session) {
    const username = session && session.kind === 'user' ? session.username : null;
    const owned = session && session.kind === 'user' ? [...userEntitlements(store, session.userId)] : [];
    const owner = ownerKey(session);
    const trialMap = new Map(store.listTrialProgress(owner).map(t => [t.toyId, t]));
    const trials = {};
    const validCatalog = new Set(baseToys());
    for (const id of store.listEnabledTrialToys()) {
      if (!validCatalog.has(id)) continue;
      if (!isTrialOnly(session, id)) continue;
      const prog = trialMap.get(id);
      const consumed = Boolean(prog && prog.consumedAt != null);
      trials[id] = {
        maxPct: prog ? prog.maxPct : 0,
        consumed,
        canReset: !consumed,
      };
    }
    return {
      username,
      allowed: allowedList(session),
      entitlements: owned,
      trialThreshold: FREE_TRIAL_THRESHOLD_PCT,
      trials,
      history: store.history(owner),
    };
  }

  function currentSession(req) {
    const token = parseCookies(req.headers.cookie)[COOKIE_NAME];
    if (!token) return null;
    return store.findSessionByTokenHash(sha256hex(token), now());
  }

  function issueSession(kind, userId, username, req, res) {
    const token = randomBytes(32).toString('base64url');
    const ttl = isAdmin(store, {kind,userId}) ? 8 * 3600000 : SESSION_TTL_MS;
    const id = store.createSession(kind, userId, sha256hex(token), now(), ttl);
    if (id % 100 === 0) {
      store.db.prepare('DELETE FROM sessions WHERE id IN (SELECT id FROM sessions WHERE expires_at<=? LIMIT 200)').run(now());
    }
    const secure =
      Boolean(req.socket && req.socket.encrypted) || (process.env.TRUST_PROXY === '1' && req.headers['x-forwarded-proto'] === 'https');
    res.setHeader(
      'Set-Cookie',
      `${COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(
        ttl / 1000
      )}${secure ? '; Secure' : ''}`
    );
    return { id, kind, userId, username: kind === 'user' ? username : null };
  }

  function ensureSession(req, res) {
    const s = currentSession(req);
    if (s) return s;
    return issueSession('guest', null, null, req, res);
  }

  // 登录 / 注册成功后切换身份：若原来是游客，先把游客记录迁移到账号，再作废旧会话
  function switchToUser(req, res, user, outcome = 'login') {
    const old = currentSession(req);
    if (old) {
      if (old.kind === 'guest') {
        linkGuest(store, `guest:${old.id}`, `user:${user.id}`, outcome);
        store.migratePlays(`guest:${old.id}`, `user:${user.id}`);
        store.migrateTrials(`guest:${old.id}`, `user:${user.id}`);
        migrateActivity(store, `guest:${old.id}`, `user:${user.id}`);
      }
      store.deleteSession(old.id);
    }
    const s = issueSession('user', user.id, user.username, req, res);
    return sendJson(res, 200, mePayload(s));
  }

  async function routePost(req, res, pathname, body) {
    if (pathname === '/api/register') {
      const { username, password } = body;
      if (typeof username !== 'string' || typeof password !== 'string') {
        return sendError(res, 400, 'invalid_request');
      }
      if (!isValidUsername(username)) return sendError(res, 400, 'invalid_username');
      if (!isValidPassword(password)) return sendError(res, 400, 'invalid_password');
      if (store.findUserByUsername(username)) return sendError(res, 409, 'username_taken');
      const hash = await hashPassword(password);
      let user;
      try {
        user = store.createUser(username, hash, now());
      } catch (e) {
        if (!store.findUserByUsername(username)) throw e;
        // 唯一约束兜底（单进程下基本不会走到）
        return sendError(res, 409, 'username_taken');
      }
      return switchToUser(req, res, user, 'register');
    }

    if (pathname === '/api/login') {
      const { username, password } = body;
      if (typeof username !== 'string' || typeof password !== 'string') {
        return sendError(res, 400, 'invalid_request');
      }
      const user = store.findUserByUsername(username);
      if (!isValidUsername(username) || !isValidPassword(password) || !user || !(await verifyPassword(password, user.passHash))) {
        return sendError(res, 401, 'invalid_credentials');
      }
      return switchToUser(req, res, user);
    }

    if (pathname === '/api/logout') {
      const old = currentSession(req);
      if (old) store.deleteSession(old.id);
      const s = issueSession('guest', null, null, req, res);
      return sendJson(res, 200, mePayload(s));
    }

    if (pathname === '/api/access') {
      const { toyId, action } = body;
      if (!isValidToyId(toyId) || !baseToys().includes(toyId)) return sendError(res, 400, 'invalid_toy');
      const s = currentSession(req);
      const info = accessInfo(s, toyId);
      if (!info.allowed) {
        return sendError(res, 403, 'forbidden');
      }
      if (action === 'reset') {
        if (!info.canReset) return sendError(res, 403, 'trial_consumed');
        return sendJson(res, 200, {
          allowed: true,
          toyId,
          trial: info.trial,
          consumed: info.consumed,
          canReset: info.canReset,
        });
      }
      return sendJson(res, 200, { allowed: true, toyId });
    }

    if (pathname === '/api/trial') {
      const { toyId, pct } = body;
      if (!isValidToyId(toyId) || !baseToys().includes(toyId)) return sendError(res, 400, 'invalid_toy');
      if (typeof pct !== 'number' || !Number.isFinite(pct) || pct < 0 || pct > 100) {
        return sendError(res, 400, 'invalid_progress');
      }
      const s = ensureSession(req, res);
      if (!effectiveAllowed(s, toyId)) return sendError(res, 403, 'forbidden');
      if (!isTrialOnly(s, toyId)) {
        return sendJson(res, 200, {
          ok: true,
          trial: false,
          consumed: false,
          canReset: true,
          maxPct: Math.round(pct),
        });
      }
      const prog = store.recordTrialProgress(ownerKey(s), toyId, pct, FREE_TRIAL_THRESHOLD_PCT, now());
      const consumed = Boolean(prog && prog.consumedAt != null);
      return sendJson(res, 200, {
        ok: true,
        trial: true,
        consumed,
        canReset: !consumed,
        maxPct: prog ? prog.maxPct : 0,
        threshold: FREE_TRIAL_THRESHOLD_PCT,
      });
    }

    if (pathname === '/api/play') {
      const { toyId, playId } = body;
      if (!isValidToyId(toyId) || !baseToys().includes(toyId)) return sendError(res, 400, 'invalid_toy');
      if (!isValidUuid(playId)) return sendError(res, 400, 'invalid_play_id');
      const s = ensureSession(req, res);
      if (!effectiveAllowed(s, toyId)) return sendError(res, 403, 'forbidden');
      const at = now();
      const result = store.recordPlay(ownerKey(s), playId.toLowerCase(), toyId, at);
      if (s.kind === 'guest' && result === 'recorded') noteGuest(store, ownerKey(s), req, at);
      if (result === 'conflict') return sendError(res, 409, 'play_id_conflict');
      return sendJson(res, 200, { ...mePayload(s), recorded: result === 'recorded' });
    }

    if (pathname === '/api/activity') {
      const { toyId, playId, durationMs } = body;
      if (!isValidToyId(toyId) || !baseToys().includes(toyId)) return sendError(res, 400, 'invalid_toy');
      if (!isValidUuid(playId)) return sendError(res, 400, 'invalid_play_id');
      if (typeof durationMs !== 'number' || !Number.isFinite(durationMs) || durationMs < 0) {
        return sendError(res, 400, 'invalid_duration');
      }
      const s = ensureSession(req, res);
      if (!effectiveAllowed(s, toyId)) return sendError(res, 403, 'forbidden');
      const result = recordActivity(store, ownerKey(s), playId.toLowerCase(), toyId, durationMs, now());
      if (result === 'conflict') return sendError(res, 409, 'play_id_conflict');
      if (result === 'invalid_duration') return sendError(res, 400, 'invalid_duration');
      return sendJson(res, 200, { ok: true, status: result });
    }

    if (pathname === '/api/shop/checkout') {
      const s = currentSession(req);
      const result = await createCheckoutOrder(store, s, body, pancake, now());
      if (result.error) return sendError(res, result.status, result.error);
      return sendJson(res, result.status, result.payload);
    }

    if (pathname === '/api/shop/sync') {
      const s = currentSession(req);
      if (!s || s.kind !== 'user' || !s.userId) return sendError(res, 401, 'login_required');
      const { synced } = await syncPendingOrdersFromSandbox(store, s, pancake, now());
      return sendJson(res, 200, {
        ok: true,
        synced,
        me: mePayload(s),
        shop: getShopPayload(store, s, pancake),
      });
    }

    return sendError(res, 404, 'not_found');
  }

  async function handleApi(req, res, pathname) {
    if (pathname === '/api/health' && req.method === 'GET') {
      try { store.db.prepare('SELECT 1 FROM users LIMIT 1').get(); }
      catch { return sendError(res,503,'unavailable'); }
      return sendJson(res, 200, {ok:true});
    }
    if (pathname === '/api/legal' && req.method === 'GET') {
      return sendJson(res, 200, legalConfig());
    }
    if (pathname === '/api/shop/webhook') {
      if (req.method !== 'POST') return sendError(res, 405, 'method_not_allowed');
      const raw = await readRawBody(req, 64 * 1024);
      if (!raw.ok) return sendError(res, raw.status, raw.code);
      const result = await handleShopWebhook(store, req.headers, raw.buffer, pancake, now());
      if (result.error) return sendError(res, result.status, result.error);
      return sendJson(res, result.status, result.payload);
    }
    if (limited(req,'api',600)) return sendError(res,429,'rate_limit');
    if (pathname.startsWith('/api/admin/')) {
      if (isCrossOrigin(req)) return sendError(res,403,'cross_origin');
      const session = currentSession(req);
      if (!session?.userId) return sendError(res,401,'login_required');
      if (!isAdmin(store,session)) return sendError(res,403,'forbidden');
      const path = pathname.slice('/api/admin/'.length);
      if (path === 'rule' || path === 'user/rules' || path === 'product' || path === 'product/create' || path === 'refund') {
        if (req.method !== 'POST') return sendError(res,405,'method_not_allowed');
        const parsed = await readJsonBody(req);
        if (!parsed.ok) return sendError(res,parsed.status,parsed.code);
        if (!isAdmin(store,currentSession(req))) return sendError(res,403,'forbidden');
        if (path === 'rule') {
          const error = changeRule(store,baseToys(),session.username,parsed.value,now());
          return error ? sendError(res,400,error) : sendJson(res,200,{ok:true});
        }
        if (path === 'user/rules') {
          const error = changeUserAllRules(store,baseToys(),session.username,parsed.value,now());
          return error ? sendError(res, error === 'unknown_user' ? 404 : 400, error) : sendJson(res,200,{ok:true});
        }
        if (path === 'product') {
          const error = adminUpdateProduct(store, baseToys(), parsed.value, now());
          return error ? sendError(res, error === 'unknown_sku' ? 404 : 400, error) : sendJson(res, 200, { ok: true });
        }
        if (path === 'product/create') {
          const resCreate = adminCreateProduct(store, baseToys(), parsed.value, now());
          return resCreate.error ? sendError(res, resCreate.status, resCreate.error) : sendJson(res, 201, { ok: true, product: resCreate.product });
        }
        const error = adminSandboxRefund(store, parsed.value, now());
        return error ? sendError(res, error === 'order_not_found' ? 404 : 400, error) : sendJson(res, 200, { ok: true });
      }
      if (req.method !== 'GET') return sendError(res,405,'method_not_allowed');
      const params = new URL(req.url,'http://localhost').searchParams;
      if (path === 'overview') return sendJson(res,200,overview(store,baseToys(),session.username,now(),adminTzOffsetMs));
      if (path === 'visitors') {
        const page = Number(params.get('page') || 1);
        if (!Number.isInteger(page) || page < 1 || page > 1000000) return sendError(res, 400, 'invalid_request');
        res.setHeader('Cache-Control', 'private, no-store');
        return sendJson(res, 200, visitors(store, now(), adminTzOffsetMs, page));
      }
      if (path === 'analytics') {
        const days = Number(params.get('days') || 14);
        if (!Number.isInteger(days) || days < 7 || days > 30) return sendError(res, 400, 'invalid_request');
        return sendJson(res, 200, adminAnalytics(store, baseToys(), days, now(), adminTzOffsetMs));
      }
      if (path === 'shop') {
        const page = Number(params.get('page') || 1);
        if (!Number.isInteger(page) || page < 1 || page > 1000000) return sendError(res, 400, 'invalid_request');
        return sendJson(res, 200, adminShopOverview(store, page, pancake));
      }
      if (path === 'users') {
        const q = params.get('q') || '';
        const page = Number(params.get('page') || 1);
        if (!/^[a-zA-Z0-9_]{0,32}$/.test(q) || !Number.isInteger(page) || page<1 || page>1000000) return sendError(res,400,'invalid_request');
        return sendJson(res,200,userList(store,baseToys(),q,page));
      }
      if (path === 'user') {
        const user = store.findUserByUsername(params.get('username') || '');
        return user ? sendJson(res,200,userDetail(store,baseToys(),user)) : sendError(res,404,'unknown_user');
      }
      return sendError(res,404,'not_found');
    }
    if (pathname === '/api/me') {
      if (req.method !== 'GET') return sendError(res, 405, 'method_not_allowed');
      const s = ensureSession(req, res);
      return sendJson(res, 200, { ...mePayload(s), suggestedLocale: geoLocale.resolveRequestLocale(req) });
    }
    if (pathname === '/api/shop') {
      if (req.method !== 'GET') return sendError(res, 405, 'method_not_allowed');
      const s = currentSession(req);
      return sendJson(res, 200, getShopPayload(store, s, pancake));
    }
    const postPaths = ['/api/ga4/revoke', '/api/register', '/api/login', '/api/logout', '/api/play', '/api/access', '/api/trial', '/api/activity', '/api/shop/checkout', '/api/shop/sync'];
    if (postPaths.includes(pathname)) {
      if (req.method !== 'POST') return sendError(res, 405, 'method_not_allowed');
      if (isCrossOrigin(req)) return sendError(res, 403, 'cross_origin');
      const parsed = await readJsonBody(req);
      if (!parsed.ok) return sendError(res, parsed.status, parsed.code);
      if (pathname === '/api/ga4/revoke') {
        if (limited(req, 'ga4-revoke', 60)) return sendError(res, 429, 'rate_limit');
        if (!store.ga4.revoke(parsed.value?.consent_id)) return sendError(res, 400, 'invalid_consent_id');
        return sendJson(res, 200, { ok: true });
      }
      if (pathname === '/api/login' || pathname === '/api/register') {
        if (limited(req,'auth',30) || inFlight >= 16) return sendError(res,429,'rate_limit');
        inFlight++;
        try { return await routePost(req,res,pathname,parsed.value); }
        finally { inFlight--; }
      }
      return routePost(req, res, pathname, parsed.value);
    }
    return sendError(res, 404, 'not_found');
  }

  function serveStatic(req, res, pathname) {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return sendError(res, 405, 'method_not_allowed');
    }
    const found = resolveStatic(realRoot, pathname);
    if (!found) return sendError(res, 404, 'not_found');
    const { real, rel, stat } = found;
    const type = MIME[extname(real).toLowerCase()];
    if (rel === 'index.html') {
      const geo = geoLocale.resolveRequestLocale(req);
      const html = readFileSync(real, 'utf8').replace(
        '<html lang="en" data-locale="en">',
        `<html lang="en" data-locale="en" data-geo-locale="${geo}">`
      );
      const body = Buffer.from(html, 'utf8');
      res.writeHead(200, {
        'Content-Type': type,
        'Content-Length': body.length,
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'same-origin',
        'X-Frame-Options': 'SAMEORIGIN',
        'Cache-Control': 'no-cache',
        Vary: 'X-Forwarded-For, Accept-Language',
      });
      if (req.method === 'HEAD') return res.end();
      return res.end(body);
    }
    res.writeHead(200, {
      'Content-Type': type,
      'Content-Length': stat.size,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'same-origin',
      'X-Frame-Options': 'SAMEORIGIN',
      'Cache-Control':
        rel.startsWith('admin/')
          ? 'no-cache'
          : rel.startsWith('assets/') || rel.startsWith('sounds/')
            ? 'public, max-age=86400'
            : 'public, max-age=300',
    });
    if (req.method === 'HEAD') return res.end();
    const stream = createReadStream(real);
    stream.on('error', () => res.destroy());
    stream.pipe(res);
  }

  const server = createServer((req, res) => {
    let pathname;
    try {
      pathname = new URL(req.url, 'http://localhost').pathname;
    } catch {
      return sendError(res, 400, 'invalid_request');
    }
    const isApi = pathname === '/api' || pathname.startsWith('/api/');
    const run = isApi ? handleApi(req, res, pathname) : Promise.resolve(serveStatic(req, res, pathname));
    Promise.resolve(run).catch(err => {
      console.error('[server] 未处理的错误:', err);
      if (!res.headersSent) sendError(res, 500, 'internal_error');
      else res.destroy();
    });
  });

  return {
    server,
    store,
    close() {
      try {
        store.ga4.close();
        store.close();
      } catch {}
    },
  };
}

// ── 直接运行入口 ────────────────────────────────────────
const isMain =
  process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (isMain) {
  const here = dirname(fileURLToPath(import.meta.url));
  const root = resolve(here, '..');
  const dbPath = process.env.SQUISHY_DB || join(root, 'server', 'data', 'app.db');
  const port = Number(process.env.PORT || 8787);
  const host = process.env.HOST || '127.0.0.1';
  const app = createApp({ root, dbPath });
  app.server.on('error', err => {
    console.error('[server] 启动失败:', err.message);
    process.exit(1);
  });
  app.server.listen(port, host, () => {
    console.log(`[server] 已启动：http://${host}:${port}/`);
    console.log(`[server] 数据库：${dbPath}`);
  });
  const shutdown = () => {
    app.server.close(() => {
      app.close();
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 1500).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
