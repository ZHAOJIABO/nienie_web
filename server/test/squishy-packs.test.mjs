import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempDisposableSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../server.mjs';
import { readPacks, validatePack } from '../squishy-packs.mjs';

const source = new URL('../../assets/squishies/portrait/', import.meta.url);
const example = JSON.parse(readFileSync(new URL('config.json', source), 'utf8'));

test('reject malformed geometry, collisions, paths, unexpected data and invalid burst presets', () => {
  for (const change of [
    {version:2}, {id:'constructor'}, {geometry:{...example.geometry,scale:9}},
    {thumbnail:'../original.png'}, {textures:{...example.textures,pressed:'https://example.com/image.png'}},
    {shell:{...example.shell,detachAt:0.01}}, {physics:{preset:'soft'}},
    {name:{en:'</script>',zh:'错误'}}, {sourcePhoto:'private.jpg'},
  ]) assert.throws(()=>validatePack({...example,...change},change.id || example.id), /invalid/);
});

test('body templates accept full body parameters and reject incomplete or impossible ones', () => {
  const body = { headRatio: .55, neckWidth: .1, shoulderWidth: .45, torsoWidth: .4, torsoDepth: .28,
    armWidth: .1, armLength: .35, legWidth: .16, legLength: .3 };
  for (const bodyType of ['half', 'full']) {
    const pack = { ...example, geometry: { ...example.geometry, bodyType, ...body } };
    assert.doesNotThrow(() => validatePack(pack, example.id));
    for (const bad of [
      { bodyType: 'seated' }, { bodyType: 'head', ...body },
      { torsoDepth: undefined }, { headRatio: 9 }, { torsoDepth: 0 },
      { legWidth: 'wide' }, { bodyType: undefined },
    ]) assert.throws(() => validatePack({ ...pack, geometry: { ...pack.geometry, ...bad } }, example.id), /invalid/);
  }
  assert.doesNotThrow(() => validatePack(example, example.id));
});

test('a new directory alone registers a public pack, never its undeclared files', async t => {
  const temp = mkdtempDisposableSync(join(tmpdir(),'pack-test-'));
  t.after(()=>temp.remove());
  const root = temp.path;
  writeFileSync(join(root,'index.html'),'<head></head><button data-toy="cake"></button>');
  for (const id of ['cake','newbie','missing']) {
    const dir = join(root,'assets/squishies',id);
    cpSync(source,dir,{recursive:true});
    const pack = {...example,id,name:{en:'New Face',zh:'新人物'}};
    if (id === 'missing') pack.thumbnail = 'missing.webp';
    writeFileSync(join(dir,'config.json'),JSON.stringify(pack));
    writeFileSync(join(dir,'private.png'),'not a texture');
  }
  const warnings = [];
  assert.deepEqual(readPacks(root,['cake'],msg=>warnings.push(msg)).map(p=>p.id),['newbie']);
  assert.equal(warnings.length,2);
  const app = createApp({root,dbPath:':memory:',env:{}});
  t.after(()=>{ app.server.close(); app.close(); });
  await new Promise(done=>app.server.listen(0,'127.0.0.1',done));
  const get = path=>fetch(`http://127.0.0.1:${app.server.address().port}${path}`);
  assert.match(await (await get('/')).text(),/"id":"newbie"/);
  assert.ok((await (await get('/api/me')).json()).allowed.includes('newbie'));
  const product = app.store.db.prepare('SELECT name, active FROM products WHERE sku=?').get('single:newbie');
  assert.equal(product.name,'New Face'); assert.equal(product.active,0);
  for (const [file,status] of [['normal.webp',200],['config.json',404],['private.png',404]]) {
    const res = await get('/assets/squishies/newbie/'+file);
    assert.equal(res.status,status); await res.arrayBuffer();
  }
});
