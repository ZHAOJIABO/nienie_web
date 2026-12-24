import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server.mjs';
import { setAdmin } from '../admin.mjs';

const root = fileURLToPath(new URL('../../',import.meta.url));
async function setup(t) {
  let now = Date.UTC(2026, 1, 20, 12);
  const app = createApp({root, dbPath:':memory:', now:()=>now});
  await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));
  t.after(async()=>{
    await new Promise(resolve=>app.server.close(resolve));
    app.close();
  });
  const base = `http://127.0.0.1:${app.server.address().port}`;
  let cookie = '';
  async function api(path, body, status=200, origin=base) {
    const res = await fetch(base+'/api/'+path, {headers:{cookie,origin,'content-type':'application/json'},
      ...(body ? {method:'POST',body:JSON.stringify(body)} : {})});
    const json = await res.json();
    assert.equal(res.status,status,`${path}: ${JSON.stringify(json)}`);
    if (res.headers.has('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0];
    return json;
  }
  const user = {username:'Ops_user', password:'local-test-only'};
  const role = grant => setAdmin(app.store,app.store.findUserByUsername(user.username),grant);
  return {api, role, user, advance: ms=>now+=ms, store:app.store};
}

test('admin authentication, session rotation, CSRF, expiry and revocation',async t=>{
  const {api,user,role,advance} = await setup(t);
  await api('health');
  await api('admin/overview',null,401);
  await api('register',{...user,isAdmin:true});
  await api('admin/overview',null,403);
  await api('admin/rule',{toyId:'cake',allowed:false,username:null},403);
  role(true);
  await api('admin/overview',null,401);
  await api('login',user);
  await api('admin/rule',{toyId:'cake',allowed:false,username:null},403,'https://example.org');
  assert.equal((await api('admin/overview')).audit.length,0);
  advance(8*3600000);
  await api('admin/overview',null,401);
  await api('login',user);
  role(false);
  await api('admin/users',null,401);
  await api('login',user);
  await api('admin/users',null,403);
});

test('admin totals, prefix search, pagination, overrides and audit',async t=>{
  const {api,user,role,advance,store} = await setup(t);
  const play = {toyId:'cake',playId:randomUUID()};
  await api('play',play);
  await api('play',play);
  await api('register',user);
  role(true);
  await api('login',user);
  for (let i=0;i<51;i++) store.createUser(`Ops${i}`,'not-a-password',0);
  const page1 = await api('admin/users');
  assert.equal(page1.more,true);
  assert.equal(page1.total,52);
  assert.equal(page1.users.length,50);
  assert.equal((await api('admin/users?page=2')).users.length,2);
  const list = await api('admin/users?q=ops_');
  assert.equal(list.users.length,1);
  assert.equal(list.users[0].count,1);
  assert.equal(list.users[0].totalToys,list.totalToys);
  await api('admin/users?page=0',null,400);
  await api('admin/user?username=Nobody',null,404);
  await api('admin/rule',{toyId:'cake',allowed:false},400);
  await api('admin/rule',{toyId:'missing',allowed:false,username:null},400);
  const rule = (username,allowed) => api('admin/rule',{toyId:'cake',username,allowed});
  await rule(null,false);
  await api('access',{toyId:'cake'},403);
  await rule('OPS_USER',true);
  await api('access',{toyId:'cake'});
  const detail = await api('admin/user?username=Ops_user');
  assert.equal(detail.toys.find(toy=>toy.toyId==='cake').override,true);
  await rule(user.username,null);
  await api('access',{toyId:'cake'},403);

  // Batch grant all toys to a user, then reset back to default
  await api('admin/user/rules',{username:'Nobody',allowed:true},404);
  await api('admin/user/rules',{username:user.username,allowed:'yes'},400);
  await api('admin/user/rules',{username:'OPS_USER',allowed:true});
  await api('access',{toyId:'cake'});
  const afterGrantAll = await api('admin/users?q=ops_');
  assert.equal(afterGrantAll.users[0].allAccess,true);
  assert.equal(afterGrantAll.users[0].allGrantedOverride,true);
  const detailAll = await api('admin/user?username=Ops_user');
  assert.ok(detailAll.toys.every(toy=>toy.override===true && toy.allowed===true));
  await api('admin/user/rules',{username:user.username,allowed:null});
  await api('access',{toyId:'cake'},403);

  await rule(null,null);
  await api('access',{toyId:'cake'});
  const stats = await api('admin/overview');
  assert.deepEqual([stats.plays,stats.active,stats.today,stats.days.at(-1).count],[1,1,1,1]);
  assert.equal(stats.audit.length,6);
  assert.equal(stats.audit[0].actor,user.username);
  assert.equal(stats.audit[1].toyId,'*');
  advance(8*86400000);
  await api('login',user);
  const next = await api('admin/overview');
  assert.deepEqual([next.plays,next.active,next.today],[1,0,0]);
});

test('authentication rate limit recovers after the window',async t=>{
  const {api,user,advance}=await setup(t);
  for(let i=0;i<30;i++) await api('login',user,401);
  await api('login',user,429);
  advance(61000);
  await api('login',user,401);
});

test('admin overview and analytics bucket days by Beijing time (UTC+8) by default', async t => {
  // 2026-02-20 17:30 UTC == 2026-02-21 01:30 Asia/Shanghai
  let now = Date.UTC(2026, 1, 20, 17, 30, 0);
  const app = createApp({ root, dbPath: ':memory:', now: () => now });
  await new Promise(resolve => app.server.listen(0, '127.0.0.1', resolve));
  t.after(async () => {
    await new Promise(resolve => app.server.close(resolve));
    app.close();
  });
  const base = `http://127.0.0.1:${app.server.address().port}`;
  let cookie = '';
  async function api(path, body) {
    const res = await fetch(base + '/api/' + path, {
      headers: { cookie, origin: base, 'content-type': 'application/json' },
      ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}),
    });
    if (res.headers.has('set-cookie')) cookie = res.headers.get('set-cookie').split(';')[0];
    return res.json();
  }
  await api('register', { username: 'tzadmin', password: 'local-test-only' });
  setAdmin(app.store, app.store.findUserByUsername('tzadmin'), true);
  await api('login', { username: 'tzadmin', password: 'local-test-only' });
  await api('play', { toyId: 'cake', playId: randomUUID() });

  const ov = await api('admin/overview');
  assert.equal(ov.days.at(-1).date, '2026-02-21');
  assert.equal(ov.today, 1);

  const an = await api('admin/analytics?days=14');
  assert.equal(an.daily.at(-1).date, '2026-02-21');
  assert.equal(an.daily.at(-1).plays, 1);
  assert.equal(an.retention.cohorts.at(-1).date, '2026-02-21');
});

test('admin can dynamically toggle 1-free-play trial mode for any toy', async t => {
  const { api, user, role } = await setup(t);
  await api('register', user);
  role(true);
  await api('login', user);

  // Initially burger is unlimited (not in default 4 trial toys), peach is trial
  const ov0 = await api('admin/overview');
  assert.equal(ov0.toys.find(x => x.toyId === 'peach').mode, 'trial');
  assert.equal(ov0.toys.find(x => x.toyId === 'burger').mode, 'unlimited');

  // Lock burger first, then enable 1-free-play trial on burger — should automatically unlock global rule and enter trial mode
  await api('admin/rule', { username: null, toyId: 'burger', allowed: false });
  assert.equal((await api('admin/overview')).toys.find(x => x.toyId === 'burger').mode, 'disabled');

  await api('admin/rule', { username: null, toyId: 'burger', trial: true });
  const ov1 = await api('admin/overview');
  assert.equal(ov1.toys.find(x => x.toyId === 'burger').mode, 'trial');
  assert.equal(ov1.audit[0].allowed, 'trial');
  assert.equal(ov1.audit[0].toyId, 'burger');

  // Verify /api/me, /api/trial and /api/access enforce 1-free-play on burger
  const me1 = await api('me');
  assert.ok(me1.trials.burger);
  assert.equal(me1.trials.burger.consumed, false);
  await api('trial', { toyId: 'burger', pct: 65 });
  await api('access', { toyId: 'burger', action: 'reset' }, 403);

  // Switch burger to unlimited free (allowed: true) — disables trial mode and allows reset
  await api('admin/rule', { username: null, toyId: 'burger', allowed: true });
  const ov2 = await api('admin/overview');
  assert.equal(ov2.toys.find(x => x.toyId === 'burger').mode, 'unlimited');
  const me2 = await api('me');
  assert.equal(me2.trials.burger, undefined);
  await api('access', { toyId: 'burger', action: 'reset' }, 200);

  // Switch peach to disabled — removes from trials and blocks access
  await api('admin/rule', { username: null, toyId: 'peach', allowed: false });
  const ov3 = await api('admin/overview');
  assert.equal(ov3.toys.find(x => x.toyId === 'peach').mode, 'disabled');
  await api('access', { toyId: 'peach' }, 403);

  // Reject trial flag when username is provided
  await api('admin/rule', { username: user.username, toyId: 'burger', trial: true }, 400);
});
