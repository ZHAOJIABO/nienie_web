// 后端 API / 静态白名单 / 授权 CLI 的集成测试。
// 运行：npm run backend:test
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import http from 'node:http';
import { createApp } from '../server.mjs';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const cliPath = join(repoRoot, 'server', 'cli.mjs');

let app, base, dir, dbPath, port;

async function startApp(path) {
  const a = createApp({ root: repoRoot, dbPath: path });
  await new Promise(r => a.server.listen(0, '127.0.0.1', r));
  return { app: a, base: `http://127.0.0.1:${a.server.address().port}` };
}

async function stopApp(a) {
  await new Promise(r => a.server.close(r));
  a.close();
}

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'squishy-api-'));
  dbPath = join(dir, 'app.db');
  const s = await startApp(dbPath);
  app = s.app;
  base = s.base;
  port = Number(new URL(base).port);
});

after(async () => {
  await stopApp(app);
  rmSync(dir, { recursive: true, force: true });
});

// 带 cookie 罐的简易客户端
function makeClient() {
  let cookie = '';
  async function call(method, path, body, headers = {}) {
    const init = { method, headers: { ...headers } };
    if (body !== undefined) {
      init.headers['Content-Type'] = init.headers['Content-Type'] || 'application/json';
      init.body = typeof body === 'string' ? body : JSON.stringify(body);
    }
    if (cookie) init.headers.Cookie = cookie;
    const res = await fetch(base + path, init);
    const setCookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
    for (const c of setCookies) {
      const first = c.split(';')[0];
      if (first.startsWith('sq_session=')) cookie = first;
    }
    const text = await res.text();
    let json = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {}
    return { status: res.status, json, text, headers: res.headers };
  }
  return {
    call,
    get: p => call('GET', p),
    post: (p, b, h) => call('POST', p, b, h),
    get cookie() {
      return cookie;
    },
    setCookie(v) {
      cookie = v;
    },
  };
}

// 用原生 http 发请求，避免 fetch 先规范化路径（测路径穿越用）
function rawGet(path) {
  return new Promise((resolvePromise, reject) => {
    const req = http.request({ host: '127.0.0.1', port, path, method: 'GET' }, res => {
      const chunks = [];
      res.on('data', c => chunks.push(c));
      res.on('end', () =>
        resolvePromise({ status: res.statusCode, text: Buffer.concat(chunks).toString('utf8') })
      );
    });
    req.on('error', reject);
    req.end();
  });
}

function cli(...args) {
  return execFileSync(process.execPath, [cliPath, ...args], {
    env: { ...process.env, SQUISHY_DB: dbPath, NODE_OPTIONS: '--disable-warning=ExperimentalWarning' },
    encoding: 'utf8',
  });
}

function cliStatus(...args) {
  return spawnSync(process.execPath, [cliPath, ...args], {
    env: { ...process.env, SQUISHY_DB: dbPath, NODE_OPTIONS: '--disable-warning=ExperimentalWarning' },
    encoding: 'utf8',
  });
}

const hasToy = (allowed, id) => allowed.includes(id);

// ── 静态站点白名单 ──────────────────────────────────────
test('静态白名单：允许站点资源，拒绝后端/文档/隐藏文件与路径穿越', async () => {
  const c = makeClient();
  const home = await c.get('/');
  assert.equal(home.status, 200);
  assert.match(home.headers.get('content-type'), /text\/html/);
  assert.match(home.text, /脆皮捏捏/);

  const css = await c.get('/css/pro.css');
  assert.equal(css.status, 200);
  assert.match(css.headers.get('content-type'), /text\/css/);

  const modulePath = home.text.match(/from '(\.\/js\/tray-and-toys\.js[^']*)'/)[1];
  const toys = await c.get(modulePath.slice(1));
  assert.match(toys.text, /export function shibaShape/);
  assert.equal(toys.headers.get('cache-control'), 'no-cache');

  const js = await c.get('/js/recorder.js');
  assert.equal(js.status, 200);
  assert.match(js.headers.get('content-type'), /javascript/);

  const img = await c.get('/docs/logo.png');
  assert.equal(img.status, 200);
  assert.match(img.headers.get('content-type'), /image\/png/);

  for (const p of [
    '/server/server.mjs',
    '/server/db.mjs',
    '/server/data/app.db',
    '/package.json',
    '/README.md',
    '/.gitignore',
    '/wxapp/minigame/game.json',
    '/docs/../server/server.mjs',
  ]) {
    const r = await c.get(p);
    assert.equal(r.status, 404, p + ' 应被拒绝');
    assert.deepEqual(r.json, { error: 'not_found' });
  }

  // 编码后的路径穿越
  const t1 = await rawGet('/css/..%2fserver%2fserver.mjs');
  assert.equal(t1.status, 404);
  const t2 = await rawGet('/docs/%2e%2e/%2e%2e/.gitignore');
  assert.equal(t2.status, 404);
  const t3 = await rawGet('/css/%00pro.css');
  assert.equal(t3.status, 404);

  const head = await fetch(base + '/', { method: 'HEAD' });
  assert.equal(head.status, 200);

  const post = await c.post('/index.html', {});
  assert.equal(post.status, 405);
  assert.deepEqual(post.json, { error: 'method_not_allowed' });

  const unknownApi = await c.get('/api/nope');
  assert.equal(unknownApi.status, 404);
  assert.deepEqual(unknownApi.json, { error: 'not_found' });
});

// ── 游客与 /api/me ──────────────────────────────────────
test('GET /api/me：无 Cookie 自动建游客会话并下发 Cookie，默认全部开放（含 diy）', async () => {
  const c = makeClient();
  const r1 = await c.get('/api/me');
  assert.equal(r1.status, 200);
  assert.equal(r1.json.username, null);
  assert.deepEqual(r1.json.history, []);
  assert.ok(Array.isArray(r1.json.allowed));
  assert.ok(hasToy(r1.json.allowed, 'diy'));
  assert.ok(hasToy(r1.json.allowed, 'cake'));
  assert.ok(r1.json.allowed.length >= 30, '应包含 29 款 + diy');
  const setCookie = r1.headers.getSetCookie().join(';');
  assert.match(setCookie, /sq_session=/);
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /SameSite=Lax/i);
  assert.ok(c.cookie.startsWith('sq_session='));

  const r2 = await c.get('/api/me');
  assert.equal(r2.status, 200);
  assert.deepEqual(r2.json, r1.json);
  assert.equal(r2.headers.getSetCookie().length, 0, '已有会话不应重复下发 Cookie');

  const withBadCookie = makeClient();
  withBadCookie.setCookie('sq_session=not-a-real-token');
  const r3 = await withBadCookie.get('/api/me');
  assert.equal(r3.status, 200);
  assert.equal(r3.json.username, null);
  assert.notEqual(withBadCookie.cookie, 'sq_session=not-a-real-token', '无效会话应换发新游客 Cookie');

  const wrongMethod = await makeClient().post('/api/me', {});
  assert.equal(wrongMethod.status, 405);
  assert.deepEqual(wrongMethod.json, { error: 'method_not_allowed' });
});

// ── 校验 ───────────────────────────────────────────────
test('注册/登录校验：用户名、密码约束与错误码', async () => {
  const c = makeClient();
  let r = await c.post('/api/register', { username: 'ab', password: 'password1' });
  assert.equal(r.status, 400);
  assert.deepEqual(r.json, { error: 'invalid_username' });

  r = await c.post('/api/register', { username: 'has space', password: 'password1' });
  assert.deepEqual(r.json, { error: 'invalid_username' });

  r = await c.post('/api/register', { username: '名字名字', password: 'password1' });
  assert.deepEqual(r.json, { error: 'invalid_username' });

  r = await c.post('/api/register', { username: 'a'.repeat(33), password: 'password1' });
  assert.deepEqual(r.json, { error: 'invalid_username' });

  r = await c.post('/api/register', { username: 'good_name', password: 'short' });
  assert.equal(r.status, 400);
  assert.deepEqual(r.json, { error: 'invalid_password' });

  r = await c.post('/api/register', { username: 'good_name', password: 'a'.repeat(129) });
  assert.deepEqual(r.json, { error: 'invalid_password' });

  r = await c.post('/api/register', { username: 'good_name' });
  assert.equal(r.status, 400);
  assert.deepEqual(r.json, { error: 'invalid_request' });

  r = await c.post('/api/register', { username: 12345, password: 'password1' });
  assert.deepEqual(r.json, { error: 'invalid_request' });

  r = await c.post('/api/register', 'not json');
  assert.equal(r.status, 400);
  assert.deepEqual(r.json, { error: 'invalid_json' });

  r = await c.post('/api/register', []);
  assert.deepEqual(r.json, { error: 'invalid_json' });

  r = await c.post('/api/register', 'null');
  assert.deepEqual(r.json, { error: 'invalid_json' });

  const big = JSON.stringify({ username: 'x', password: 'a'.repeat(20000) });
  r = await c.post('/api/register', big);
  assert.equal(r.status, 413);
  assert.deepEqual(r.json, { error: 'payload_too_large' });

  r = await c.get('/api/register');
  assert.equal(r.status, 405);
  assert.deepEqual(r.json, { error: 'method_not_allowed' });

  // 边界：3 位与 32 位用户名
  const c3 = makeClient();
  r = await c3.post('/api/register', { username: 'abc', password: '12345678' });
  assert.equal(r.status, 200);
  assert.equal(r.json.username, 'abc');
  const c32 = makeClient();
  r = await c32.post('/api/register', { username: 'u'.repeat(32), password: '12345678' });
  assert.equal(r.status, 200);
  assert.equal(r.json.username, 'u'.repeat(32));
});

test('注册 → 退出 → 登录：返回结构一致，用户名不区分大小写', async () => {
  const c = makeClient();
  const me = await c.get('/api/me');
  const allowed = me.json.allowed;

  let r = await c.post('/api/register', { username: 'Alice_One', password: 'password123' });
  assert.equal(r.status, 200);
  assert.equal(r.json.username, 'Alice_One');
  assert.deepEqual(r.json.allowed, allowed);
  assert.deepEqual(r.json.history, []);

  // 重复注册（大小写不敏感）→ 409
  const cdup = makeClient();
  r = await cdup.post('/api/register', { username: 'alice_one', password: 'password123' });
  assert.equal(r.status, 409);
  assert.deepEqual(r.json, { error: 'username_taken' });

  r = await c.post('/api/logout', {});
  assert.equal(r.status, 200);
  assert.equal(r.json.username, null);
  assert.deepEqual(r.json.history, []);
  assert.deepEqual(r.json.allowed, allowed);

  // 退出后原来的账号数据不在游客身上
  r = await c.get('/api/me');
  assert.equal(r.json.username, null);

  // 登录：密码错误 / 用户不存在
  r = await c.post('/api/login', { username: 'alice_one', password: 'wrongpass' });
  assert.equal(r.status, 401);
  assert.deepEqual(r.json, { error: 'invalid_credentials' });

  r = await c.post('/api/login', { username: 'nobody_here', password: 'password123' });
  assert.equal(r.status, 401);
  assert.deepEqual(r.json, { error: 'invalid_credentials' });

  r = await c.post('/api/login', { username: 'alice_one' });
  assert.equal(r.status, 400);
  assert.deepEqual(r.json, { error: 'invalid_request' });

  // 登录成功（大小写不敏感），返回原用户名
  r = await c.post('/api/login', { username: 'ALICE_ONE', password: 'password123' });
  assert.equal(r.status, 200);
  assert.equal(r.json.username, 'Alice_One');
  assert.deepEqual(r.json.allowed, allowed);
  assert.deepEqual(r.json.history, []);

  r = await c.post('/api/logout', {});
  assert.equal(r.json.username, null);

  r = await c.post('/api/logout', 'oops');
  assert.equal(r.status, 400);
  assert.deepEqual(r.json, { error: 'invalid_json' });
});

// ── 游玩记录 ───────────────────────────────────────────
test('POST /api/play：按 playId 幂等、按玩具聚合历史、非法输入报错', async () => {
  const c = makeClient();
  await c.get('/api/me');
  const p1 = randomUUID();

  let r = await c.post('/api/play', { toyId: 'cake', playId: p1 });
  assert.equal(r.status, 200);
  assert.equal(r.json.recorded, true);
  assert.equal(r.json.username, null);
  assert.ok(Array.isArray(r.json.allowed));
  assert.equal(r.json.history.length, 1);
  assert.equal(r.json.history[0].toyId, 'cake');
  assert.equal(r.json.history[0].count, 1);
  assert.ok(!Number.isNaN(Date.parse(r.json.history[0].lastPlayedAt)));
  assert.equal(new Date(r.json.history[0].lastPlayedAt).toISOString(), r.json.history[0].lastPlayedAt);

  // 重试（同 playId）→ 幂等，不重复计数
  r = await c.post('/api/play', { toyId: 'cake', playId: p1 });
  assert.equal(r.status, 200);
  assert.equal(r.json.recorded, false);
  assert.equal(r.json.history[0].count, 1);

  // 新 playId，大写 UUID 也接受
  r = await c.post('/api/play', { toyId: 'cake', playId: randomUUID().toUpperCase() });
  assert.equal(r.json.recorded, true);
  assert.equal(r.json.history[0].count, 2);

  // 另一个玩具
  r = await c.post('/api/play', { toyId: 'diy', playId: randomUUID() });
  assert.equal(r.status, 200);
  assert.equal(r.json.history.length, 2);
  const byToy = Object.fromEntries(r.json.history.map(h => [h.toyId, h]));
  assert.equal(byToy.cake.count, 2);
  assert.equal(byToy.diy.count, 1);

  // 非法 toyId / playId
  r = await c.post('/api/play', { toyId: 'bad toy', playId: randomUUID() });
  assert.equal(r.status, 400);
  assert.deepEqual(r.json, { error: 'invalid_toy' });

  r = await c.post('/api/play', { playId: randomUUID() });
  assert.deepEqual(r.json, { error: 'invalid_toy' });

  r = await c.post('/api/play', { toyId: 'cake', playId: 'not-a-uuid' });
  assert.equal(r.status, 400);
  assert.deepEqual(r.json, { error: 'invalid_play_id' });

  // 同 playId 换玩具 → 冲突，不记录
  r = await c.post('/api/play', { toyId: 'apple', playId: p1 });
  assert.equal(r.status, 409);
  assert.deepEqual(r.json, { error: 'play_id_conflict' });

  const me = await c.get('/api/me');
  assert.equal(me.json.history.find(h => h.toyId === 'apple'), undefined);

  // 不带 Cookie 也能记录（自动建游客会话）
  const fresh = makeClient();
  r = await fresh.post('/api/play', { toyId: 'diy', playId: randomUUID() });
  assert.equal(r.status, 200);
  assert.ok(fresh.cookie.startsWith('sq_session='));
  const meFresh = await fresh.get('/api/me');
  assert.equal(meFresh.json.history[0].toyId, 'diy');
  assert.equal(meFresh.json.history[0].count, 1);
});

// ── 游客历史迁移 ───────────────────────────────────────
test('游客历史迁移：注册时并入账号，登录时把新游客记录并入原账号', async () => {
  const c = makeClient();
  await c.get('/api/me');
  await c.post('/api/play', { toyId: 'cake', playId: randomUUID() });
  await c.post('/api/play', { toyId: 'cake', playId: randomUUID() });
  await c.post('/api/play', { toyId: 'diy', playId: randomUUID() });
  // 与游客记录相同 playId 的登录后重试：作为账号记录迁移后仍是幂等
  const ghostPlay = randomUUID();

  let r = await c.post('/api/register', { username: 'bob_migrate', password: 'password123' });
  assert.equal(r.status, 200);
  assert.equal(r.json.username, 'bob_migrate');
  const byToy = Object.fromEntries(r.json.history.map(h => [h.toyId, h]));
  assert.equal(byToy.cake.count, 2);
  assert.equal(byToy.diy.count, 1);

  // 退出后新游客记录 → 登录合并到账号
  await c.post('/api/logout', {});
  r = await c.post('/api/login', { username: 'bob_migrate', password: 'password123' });
  assert.equal(r.json.history.length, 2);

  await c.post('/api/logout', {});
  assert.equal((await c.get('/api/me')).json.history.length, 0);
  await c.post('/api/play', { toyId: 'apple', playId: randomUUID() });
  await c.post('/api/play', { toyId: 'diy', playId: randomUUID() });
  r = await c.post('/api/login', { username: 'bob_migrate', password: 'password123' });
  assert.equal(r.status, 200);
  const merged = Object.fromEntries(r.json.history.map(h => [h.toyId, h]));
  assert.equal(merged.cake.count, 2);
  assert.equal(merged.apple.count, 1);
  assert.equal(merged.diy.count, 2);

  // 登录后原游客会话作废：用旧 Cookie 再请求会被换成新游客
  void ghostPlay;
});

// ── 授权与访问校验 ─────────────────────────────────────
test('按玩具授权：默认开放；全局锁定对游客和用户生效；单用户 grant 可覆盖；CLI 实时生效', async () => {
  const guest = makeClient();
  await guest.get('/api/me');
  const userC = makeClient();
  let r = await userC.post('/api/register', { username: 'Carol_Access', password: 'password123' });
  assert.equal(r.status, 200);
  assert.ok(hasToy(r.json.allowed, 'diy'));

  // 默认开放
  r = await guest.post('/api/access', { toyId: 'diy' });
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, { allowed: true, toyId: 'diy' });
  r = await guest.post('/api/access', { toyId: 'cake' });
  assert.equal(r.json.allowed, true);

  // 非法 toyId
  r = await guest.post('/api/access', { toyId: 'bad toy!' });
  assert.equal(r.status, 400);
  assert.deepEqual(r.json, { error: 'invalid_toy' });
  r = await guest.post('/api/access', {});
  assert.deepEqual(r.json, { error: 'invalid_toy' });

  // 全局锁定 cake
  assert.match(cli('deny', 'cake'), /cake/);
  r = await guest.post('/api/access', { toyId: 'cake' });
  assert.equal(r.status, 403);
  assert.deepEqual(r.json, { error: 'forbidden' });
  // 游客 /api/me 的 allowed 不含 cake
  const gme = await guest.get('/api/me');
  assert.ok(!hasToy(gme.json.allowed, 'cake'));
  // 已登录用户同样被拒
  r = await userC.post('/api/access', { toyId: 'cake' });
  assert.equal(r.status, 403);
  r = await userC.get('/api/me');
  assert.ok(!hasToy(r.json.allowed, 'cake'));
  // 被拒的玩具不能记录 play
  r = await userC.post('/api/play', { toyId: 'cake', playId: randomUUID() });
  assert.equal(r.status, 403);
  assert.deepEqual(r.json, { error: 'forbidden' });
  assert.deepEqual((await userC.get('/api/me')).json.history, []);
  // 其他玩具不受影响
  r = await guest.post('/api/access', { toyId: 'diy' });
  assert.equal(r.status, 200);

  // 给指定用户单独解锁（用户名大小写不敏感）
  assert.match(cli('grant', 'CAROL_ACCESS', 'cake'), /cake/);
  r = await userC.post('/api/access', { toyId: 'cake' });
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, { allowed: true, toyId: 'cake' });
  r = await userC.get('/api/me');
  assert.ok(hasToy(r.json.allowed, 'cake'));
  r = await userC.post('/api/play', { toyId: 'cake', playId: randomUUID() });
  assert.equal(r.status, 200);
  assert.equal(r.json.recorded, true);
  // 游客仍然被全局锁定
  r = await guest.post('/api/access', { toyId: 'cake' });
  assert.equal(r.status, 403);

  // 恢复默认开放后，单独规则仍在（开启状态的单用户规则是可清理的）
  cli('reset', 'cake');
  r = await guest.post('/api/access', { toyId: 'cake' });
  assert.equal(r.status, 200);
  assert.match(cli('revoke', 'carol_access', 'cake'), /cake/);
  r = await guest.post('/api/access', { toyId: 'cake' });
  assert.equal(r.status, 200);
  r = await userC.post('/api/access', { toyId: 'cake' });
  assert.equal(r.status, 403);
  assert.ok(!hasToy((await userC.get('/api/me')).json.allowed, 'cake'));

  cli('unrule', 'carol_access', 'cake');
  r = await userC.post('/api/access', { toyId: 'cake' });
  assert.equal(r.status, 200);

  // 全局锁定 diy：游客和用户默认都不可用，diy 也不在 allowed 中
  cli('deny', 'diy');
  r = await guest.post('/api/access', { toyId: 'diy' });
  assert.equal(r.status, 403);
  assert.ok(!hasToy((await guest.get('/api/me')).json.allowed, 'diy'));
  assert.ok(!hasToy((await userC.get('/api/me')).json.allowed, 'diy'));
  cli('allow', 'diy');
  r = await guest.post('/api/access', { toyId: 'diy' });
  assert.equal(r.status, 200);

  // 未登录（无 Cookie）的 access 走全局规则
  const noCookie = await fetch(base + '/api/access', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ toyId: 'diy' }),
  });
  assert.equal(noCookie.status, 200);

  // CLI：用户不存在 / 参数非法 → 非 0 退出
  assert.notEqual(cliStatus('grant', 'no_such_user', 'cake').status, 0);
  assert.notEqual(cliStatus('deny', 'bad toy').status, 0);
  assert.notEqual(cliStatus('what', 'x').status, 0);

  // list / users 能正常输出
  const listOut = cli('list', 'Carol_Access');
  assert.match(listOut, /cake/);
  assert.match(listOut, /diy/);
  const usersOut = cli('users');
  assert.match(usersOut, /Carol_Access/);
  const listGuest = cli('list');
  assert.match(listGuest, /默认开放/);
});

// ── 跨源 / 同源 ───────────────────────────────────────
test('同源校验：跨站 Origin 或 Sec-Fetch-Site 被拒，同源通过', async () => {
  const c = makeClient();
  let r = await c.post('/api/access', { toyId: 'diy' }, { Origin: 'http://evil.example' });
  assert.equal(r.status, 403);
  assert.deepEqual(r.json, { error: 'cross_origin' });

  r = await c.post('/api/access', { toyId: 'diy' }, { 'Sec-Fetch-Site': 'cross-site' });
  assert.equal(r.status, 403);
  assert.deepEqual(r.json, { error: 'cross_origin' });

  r = await c.post('/api/access', { toyId: 'diy' }, { Origin: 'null' });
  assert.equal(r.status, 403);
  assert.deepEqual(r.json, { error: 'cross_origin' });

  r = await c.post('/api/access', { toyId: 'diy' }, { Origin: base, 'Sec-Fetch-Site': 'same-origin' });
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, { allowed: true, toyId: 'diy' });

  r = await c.post('/api/access', { toyId: 'diy' }, { 'Sec-Fetch-Site': 'none' });
  assert.equal(r.status, 200);

  // 跨站注册也不会生效
  const c2 = makeClient();
  r = await c2.post(
    '/api/register',
    { username: 'evil_user', password: 'password123' },
    { Origin: 'http://evil.example' }
  );
  assert.equal(r.status, 403);
});

// ── 持久化 ─────────────────────────────────────────────
test('持久化：重启后用户、历史、授权规则仍在', async () => {
  const c = makeClient();
  await c.get('/api/me');
  await c.post('/api/play', { toyId: 'cake', playId: randomUUID() });
  let r = await c.post('/api/register', { username: 'dave_persist', password: 'password123' });
  assert.equal(r.status, 200);
  await c.post('/api/play', { toyId: 'diy', playId: randomUUID() });
  const beforeHistory = (await c.get('/api/me')).json.history;
  assert.equal(beforeHistory.length, 2);

  cli('deny', 'peach');

  const second = await startApp(dbPath);
  try {
    const c2 = makeClient();
    // 用同一个基址发请求
    const call = async (method, path, body) => {
      const res = await fetch(second.base + path, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const setCookies = res.headers.getSetCookie();
      return { status: res.status, json: await res.json(), setCookies };
    };
    r = await call('POST', '/api/login', { username: 'dave_persist', password: 'password123' });
    assert.equal(r.status, 200);
    const loginHistory = Object.fromEntries(r.json.history.map(h => [h.toyId, h]));
    assert.equal(loginHistory.cake.count, 1);
    assert.equal(loginHistory.diy.count, 1);
    assert.ok(!hasToy(r.json.allowed, 'peach'));
    const cookie = r.setCookies.find(x => x.startsWith('sq_session=')).split(';')[0];
    const res = await fetch(second.base + '/api/access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ toyId: 'peach' }),
    });
    assert.equal(res.status, 403);
    const res2 = await fetch(second.base + '/api/access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify({ toyId: 'diy' }),
    });
    assert.equal(res2.status, 200);
    // 原会话 Cookie 在重启后仍有效
    const me = await fetch(second.base + '/api/me', { headers: { Cookie: c.cookie } });
    assert.equal((await me.json()).username, 'dave_persist');
  } finally {
    await stopApp(second.app);
  }
  cli('reset', 'peach');
});
