// Optional smoke test. Uses local Chrome, playwright-core and Three (see README).
import assert from 'node:assert/strict';
import { mkdtempDisposableSync, cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from '../.shorts-deps/node_modules/playwright-core/index.mjs';
import { createApp } from '../server/server.mjs';
import { createCatalog } from '../server/catalog.mjs';

const temp = mkdtempDisposableSync(join(tmpdir(), 'squishy-browser-'));
const root = temp.path;
const browser = await chromium.launch({channel:'chrome', args:['--enable-unsafe-swiftshader'], timeout:120000});
let app;
try {
  for (const file of ['index.html','js','css','sounds','sounds.js','assets','admin']) {
    cpSync(file, join(root, file), { recursive:true });
  }
  const page = await browser.newPage({viewport:{width:420,height:650}});
  page.setDefaultTimeout(90000);
  const errors = [];
  page.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
  // Add an unseen front-mapped character without modifying any game source.
  const sample = structuredClone(createCatalog(root).packs.find(p=>p.id==='portrait'));
  delete sample.base;
  delete sample.thumbnail;
  sample.id = 'test-face';
  sample.name = {en:'Test Face',zh:'测试脸'};
  sample.geometry.faceWidth = 1.13;
  sample.textures = { mapping:'front', normal:'normal.png', pressed:'pressed.png', skin:'#ffd199', hair:'#221133', clothing:'#7788aa' };
  const dir = join(root, 'assets/squishies', sample.id);
  mkdirSync(dir);
  writeFileSync(join(dir,'config.json'), JSON.stringify(sample));
  for (const file of ['normal.png','pressed.png']) {
    const data = await page.evaluate(pressed => {
      const c = document.createElement('canvas'); c.width = c.height = 256;
      const g = c.getContext('2d'); g.fillStyle = '#ffd199'; g.beginPath(); g.arc(128,128,123,0,Math.PI*2); g.fill();
      g.fillStyle = '#221133'; for (const x of [80,160]) g.fillRect(x,112,16,pressed?4:20);
      return c.toDataURL().split(',')[1];
    }, file==='pressed.png');
    writeFileSync(join(dir,file), Buffer.from(data,'base64'));
  }
  // And a half-body character whose silhouette comes from the image itself.
  const body = structuredClone(sample);
  body.id = 'test-body';
  body.name = {en:'Test Body',zh:'测试半身'};
  Object.assign(body.geometry, { bodyType:'half', headRatio:.5, neckWidth:.1, shoulderWidth:.42, torsoWidth:.38,
    torsoDepth:.32, armWidth:.1, armLength:.3, legWidth:.16, legLength:.2 });
  const bodyDir = join(root, 'assets/squishies', body.id);
  mkdirSync(bodyDir);
  writeFileSync(join(bodyDir,'config.json'), JSON.stringify(body));
  const bodyImages = {};
  for (const file of ['normal.png','pressed.png']) {
    const data = await page.evaluate(pressed => {
      const c = document.createElement('canvas'); c.width = c.height = 256;
      const g = c.getContext('2d');
      const figure = () => {
        g.fillStyle = '#ffd199';
        g.beginPath(); g.ellipse(128,78,58,60,0,0,Math.PI*2); g.fill();          // 头
        g.beginPath(); g.roundRect(84,128,88,122,22); g.fill();                    // 躯干
        g.beginPath(); g.roundRect(54,136,34,92,15); g.fill();                     // 左臂
        g.beginPath(); g.roundRect(168,136,34,92,15); g.fill();                    // 右臂
        g.fillStyle = '#221133'; g.beginPath(); g.ellipse(128,30,58,26,0,Math.PI,0); g.fill();   // 头发
        g.fillStyle = '#161921'; g.beginPath(); g.roundRect(80,176,96,78,10); g.fill();          // 外套
      };
      figure();
      g.fillStyle = '#221133';
      if (pressed) for (const x of [102,138]) g.fillRect(x,84,18,4);
      else for (const x of [102,138]) g.fillRect(x,74,18,20);
      return c.toDataURL().split(',')[1];
    }, file==='pressed.png');
    writeFileSync(join(bodyDir,file), Buffer.from(data,'base64'));
    bodyImages[file] = Buffer.from(data,'base64');
  }
  // Same silhouette, deeper torso: the AI body parameters must actually change the 3D shape.
  const deep = structuredClone(body);
  deep.id = 'test-body-deep';
  deep.name = {en:'Test Deep Body',zh:'测试厚半身'};
  deep.geometry.torsoDepth = .45;
  const deepDir = join(root, 'assets/squishies', deep.id);
  mkdirSync(deepDir);
  writeFileSync(join(deepDir,'config.json'), JSON.stringify(deep));
  for (const [file, data] of Object.entries(bodyImages)) writeFileSync(join(deepDir,file), data);
  app = createApp({root,dbPath:':memory:',env:{}});
  await new Promise(resolve => app.server.listen(0,'127.0.0.1',resolve));
  const base = `http://127.0.0.1:${app.server.address().port}/`;
  await page.route('https://**', r => {
    const file = r.request().url().split('three@0.170.0/')[1];
    return file ? r.fulfill({path:'.shorts-deps/node_modules/three/'+file,headers:{'Access-Control-Allow-Origin':'*'}}) : r.abort();
  });
  await page.route(base, async r => {
    const response = await r.fetch();
    const html = await response.text();
    await r.fulfill({response,body:html.replace('makeThumbs();', `makeThumbs();
      window.probe = () => ({id:toyName,playing,expression:faceU.faceMix.value,shards:shDet.filter(Boolean).length,drops:SL.n,stained:stain.some(Boolean),width:TOYS[toyName]?.shape?.(1,0,0)[0],depth:TOYS[toyName]?.shape?.(0,-.35,.936) [2]});`)});
  });
  const widths = [], depths = {};
  for (const id of ['portrait',sample.id,body.id,deep.id]) {
    await page.goto(base,{waitUntil:'commit'});
    await page.waitForFunction(()=>!!window.probe);
    const card = page.locator(`[data-toy="${id}"]`);
    await page.evaluate(()=>window.NIE_I18N.setLocale('zh'));
    assert.equal(await card.locator('b').textContent(), id===sample.id?'测试脸':id===body.id?'测试半身':id===deep.id?'测试厚半身':'微笑眼镜仔');
    await card.click();
    await page.waitForFunction(()=>window.probe().playing);
    await page.mouse.move(250,340); await page.mouse.down();
    await page.waitForFunction(()=>{const v=window.probe();return v.expression>0.5 && v.shards>0 && v.drops>10;});
    const state = await page.evaluate(()=>window.probe());
    await page.mouse.up();
    console.log(state);
    assert.equal(state.id,id); assert.equal(state.stained,false); widths.push(state.width); depths[id]=state.depth;
    await page.click('#reset');
    await page.waitForFunction(()=>window.probe().drops===0);
  }
  assert.ok(new Set(widths.slice(0,3).map(w=>w.toFixed(3))).size === 3, `distinct widths ${widths}`);
  assert.equal(widths[2].toFixed(3), widths[3].toFixed(3));   // 只有厚度参数变了，正面轮廓不变
  assert.ok(depths[deep.id] > depths[body.id], `torsoDepth changes thickness ${JSON.stringify(depths)}`);
  await page.goto(base+'admin/');
  assert.equal(await page.evaluate(()=>JSON.parse(document.getElementById('squishy-packs').textContent).find(p=>p.id==='test-face').name.zh),'测试脸');
  assert.equal(await page.evaluate(()=>JSON.parse(document.getElementById('squishy-packs').textContent).find(p=>p.id==='test-body').geometry.bodyType),'half');
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
  if (app) { app.server.close(); app.close(); }
  temp.remove();
}
