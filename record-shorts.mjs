// Run from project root: npm i --prefix .shorts-deps playwright-core three@0.170.0 && node record-shorts.mjs
// Requires Chrome and ffmpeg. All requests are intercepted, no server or account needed.
import {chromium} from './.shorts-deps/node_modules/playwright-core/index.mjs';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
const dir='.shorts-deps/frames';await mkdir(dir,{recursive:true});
const fps=24, shots=[['peach','Hear that crack?','WHITE PEACH'],['mango','Now the mango.','GOLDEN MANGO'],['burger','Even the burger?','SQUISHY BURGER']];
const html=(await readFile('index.html','utf8')).replaceAll('https://cdn.jsdelivr.net/npm/three@0.170.0/','/three/').replace('requestAnimationFrame(frame);\nwindow.__loaded',`window.take=(id,i)=>{
 if(!i){renderer.setPixelRatio(2);scene.background=new THREE.Color(['#ffd4de','#ffe4ad','#ffdfcf'][['peach','mango','burger'].indexOf(id)]);enterToy(document.querySelector('[data-toy="'+id+'"]'));renderer.render(scene,camera)}
 const pointerId=8;
 if(i===4||i===42){tool=i===4?'poke':'palm';onDown({pointerId,button:0,clientX:innerWidth*(i===4?(id==='peach'?.45:.46):.5),clientY:innerHeight*(i===4?.5:.53)})}
 if(i===30||i===79)onUp({pointerId});
 advance(1/48);advance(1/48);controls.update();renderer.render(scene,camera);
 return canvas.toDataURL('image/jpeg',.97).split(',')[1];
};\nwindow.__loaded`);
const browser=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required']});
try{
const p=await browser.newPage({viewport:{width:540,height:960},locale:'en-US'});p.on('pageerror',e=>console.error(e.message));
await p.route('**/*',async r=>{const u=new URL(r.request().url()),path=u.pathname;
 if(u.host!=='studio.test')return r.abort();
 if(path==='/')return r.fulfill({contentType:'text/html',body:html});
 if(!/^\/(three|js|css|sounds|assets)\/|^\/sounds.js$/.test(path))return r.fulfill({status:404,body:'{}'});
 try{await r.fulfill({path:'.'+path.replace(/^\/three\//,'/.shorts-deps/node_modules/three/')})}catch{await r.abort()}});
await p.goto('http://studio.test/');await p.waitForFunction(()=>window.take!==undefined,null,{timeout:15000});
await p.evaluate(()=>{window.out=document.createElement('canvas');out.width=1080;out.height=1920});
for(const [s,[id,title,label]] of shots.entries())for(let i=0;i<96;i++){
const data=await p.evaluate(async({s,id,title,label,i})=>{
 const im=new Image();im.src='data:image/jpeg;base64,'+window.take(id,i);await im.decode();const c=out.getContext('2d');const z=1.015+.035*Math.sin(i/96*Math.PI);c.drawImage(im,540*(1-z),960*(1-z),1080*z,1920*z);
 const text=(t,y,size,color='#371637')=>{c.font=`${size}px Arial Rounded MT Bold, Arial Black, sans-serif`;c.fillStyle=color;c.textAlign='center';c.fillText(t,520,y,900)};
 const pill=(y,w,h,color)=>{c.fillStyle=color;c.beginPath();c.roundRect(520-w/2,y,w,h,h/2);c.fill()};
 const end=s===2&&i>=48;
 pill(224,380,66,'#381c39');text('CRISPY SQUISHY',269,33,'#fff5dc');text(end?'Your turn.':title,401,90);
 if(end){pill(1280,730,116,'#9d1653');text('Try it free online',1359,62,'white');text('No download • Paid unlocks',1460,40)}else{pill(1330,490,82,'#fffaf1');text(label,1384,38);for(let k=0;k<3;k++){c.fillStyle=k===s?'#ac1954':'#ffffff';c.fillRect(396+k*86,1448,76,9)}}
 return out.toDataURL('image/jpeg',.95).split(',')[1];},{s,id,title,label,i});
 await writeFile(`${dir}/${s*96+i}.jpg`,Buffer.from(data,'base64'));if(i%24===0)console.log(id,i);
}
}finally{await browser.close()}
const audio=[],filters=[],mix=[];
for(let s=0;s<3;s++)for(const [t,name,vol] of [[220,'crack1',.95],[302,'shatter',.83],[455,'crack2',.45],[610,'squish',.18],[1820,'crack2',.9],[1930,'shatter',1.05],[2130,'crack1',.58],[2360,'squish',.22]]){audio.push('-i',`sounds/${name}.mp3`);let n=mix.length+1;filters.push(`[${n}:a]volume=${vol},adelay=${4000*s+t}:all=1[a${n}]`);mix.push(`[a${n}]`)}
filters.push(mix.join('')+`amix=inputs=${mix.length}:normalize=0,alimiter=limit=0.89,apad,atrim=duration=12[a]`);
execFileSync('ffmpeg',['-loglevel','error','-y','-framerate',String(fps),'-i',`${dir}/%d.jpg`,...audio,'-filter_complex',filters.join(';'),'-map','0:v','-map','[a]','-t','12','-c:v','libx264','-crf','17','-pix_fmt','yuv420p','-c:a','aac','-movflags','+faststart','Crispy-Shorts-Peach.mp4'],{stdio:'inherit'});
