import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { initVisitors, noteGuest, visitors } from '../visitors.mjs';

test('group only matching IP + UA, preserve legacy counts and expire raw metadata', t => {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  const store = {db};
  db.exec(`CREATE TABLE plays(owner_key,play_id,toy_id,created_at);
    CREATE TABLE users(id); CREATE TABLE play_activity(owner_key,play_id,toy_id,duration_ms);
    INSERT INTO plays VALUES('guest:0','legacy','peach',1);`);
  initVisitors(store, 10);
  for (const i of [1,2,3]) {
    const guest = `guest:${i}`;
    db.prepare('INSERT INTO plays VALUES(?,?,?,?)').run(guest,String(i),'peach',i);
    noteGuest(store, guest, {headers:{'user-agent':i===3?'other':'same'},socket:{remoteAddress:'192.0.2.1'}}, i);
  }
  const stats = visitors(store, 10, 0, 1);
  assert.equal(stats.sessions,4);
  assert.equal(stats.tracked,3);
  assert.equal(stats.estimated,3);
  assert.equal(stats.rows.find(g=>g.ua==='same').toys[0].plays,2);
  assert.equal(stats.daily.at(-1).count,4);
  assert.equal(stats.ms,null);
  const expired = visitors(store, 31*86400000, 0, 1);
  assert.ok(expired.rows.every(g=>!g.ip && !g.ua));
  assert.equal(expired.plays,4);
});
