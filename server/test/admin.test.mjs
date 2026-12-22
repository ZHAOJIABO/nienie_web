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
  for (let i=0;i<21;i++) store.createUser(`Ops${i}`,'not-a-password',0);
  assert.equal((await api('admin/users')).more,true);
  assert.equal((await api('admin/users?page=2')).users.length,2);
  const list = await api('admin/users?q=ops_');
  assert.equal(list.users.length,1);
  assert.equal(list.users[0].count,1);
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
  await rule(null,null);
  await api('access',{toyId:'cake'});
  const stats = await api('admin/overview');
  assert.deepEqual([stats.plays,stats.active,stats.today,stats.days.at(-1).count],[1,1,1,1]);
  assert.equal(stats.audit.length,4);
  assert.equal(stats.audit[0].actor,user.username);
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
