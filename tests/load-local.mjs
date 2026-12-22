// Isolated loopback smoke test. No external endpoint or production database accepted.
import { createApp } from '../server/server.mjs';
import { fileURLToPath } from 'node:url';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, basename } from 'node:path';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';

const dir = mkdtempSync(join(tmpdir(), 'squishy-load-'));
const app = createApp({root:fileURLToPath(new URL('../',import.meta.url)),dbPath:join(dir,'test.db')});
try {
  await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));
  const base = `http://127.0.0.1:${app.server.address().port}/api/`;
  const timings = [];
  await Promise.all(Array.from({length:50},async()=>{
    let cookie = '';
    async function call(path,body) {
      const start = performance.now();
      const res = await fetch(base+path,{headers:{cookie,'Content-Type':'application/json'},
        ...(body ? {method:'POST',body:JSON.stringify(body)} : {})});
      if (res.headers.has('set-cookie')) cookie=res.headers.get('set-cookie').split(';')[0];
      const data=await res.json();
      assert.equal(res.status,200);
      timings.push(performance.now()-start);
      return data;
    }
    await call('me');
    for(let i=0;i<4;i++) {
      await call('access',{toyId:'peach'});
      await call('play',{toyId:'peach',playId:randomUUID()});
    }
    assert.equal((await call('me')).history[0].count,4);
  }));
  assert.equal(app.store.db.prepare('SELECT total FROM toy_totals WHERE toy_id=?').get('peach').total,200);
  timings.sort((a,b)=>a-b);
  console.log(`50 guest sessions; ${timings.length} successful requests; 200 plays; local p95=${timings[Math.ceil(.95*timings.length)-1].toFixed(1)}ms`);
} finally {
  await new Promise(resolve=>app.server.close(resolve));
  app.close();
  if (dirname(dir)===tmpdir() && /^squishy-load-[a-zA-Z0-9]{6}$/.test(basename(dir))) rmSync(dir,{recursive:true});
}
