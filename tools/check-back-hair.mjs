import { chromium } from '../.shorts-deps/node_modules/playwright-core/index.mjs';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const browser = await chromium.launch({channel:'chrome'});
try {
  const page = await browser.newPage();
  const source = readFileSync(new URL('../js/squishy-packs.js',import.meta.url),'utf8');
  const colors = await page.evaluate(async source => {
    const {createPackedToy} = await import(URL.createObjectURL(new Blob([source.replace("import * as THREE from 'three';",'')],{type:'text/javascript'})));
    const c=document.createElement('canvas'); c.width=c.height=256;
    const ctx=c.getContext('2d'); ctx.fillRect(64,0,128,256);
    const url=c.toDataURL(), result=[];
    for (const bodyType of ['half','full']) {
      const toy=createPackedToy({base:'', geometry:{template:'human',bodyType,headRatio:.45,torsoDepth:.25,torsoWidth:.3,neckWidth:.1,shoulderWidth:.4,armLength:.3,armWidth:.1,legWidth:.1,legLength:.3,faceWidth:1,noseHeight:.1},textures:{mapping:'front',normal:url,pressed:url,hair:'#222222',skin:'#fddbB0',clothing:'#000000'},physics:{},shell:{},juice:{}},{feels:{},bakeTex:(_,__,sample)=>[-1,1].flatMap(sign=>[-.08,-.04,0].flatMap(z=>sample(sign*Math.sqrt(.75-z*z),.48+.28*z,.96*z-.14)))});
      await toy.prepare(); result.push(...toy.tex);
    }
    return result;
  },source);
  console.log(colors); assert.ok(colors.every(c=>c.every(v=>v===34)));
} finally { await browser.close(); }
