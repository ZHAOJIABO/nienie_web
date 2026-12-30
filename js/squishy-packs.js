import * as THREE from 'three';

// Input directions are shared by the rest mesh, wax surface and texture baker.
function smooth(t) {
  const v = Math.min(1, Math.max(0, t));
  return v*v*(3-2*v);
}

// Compare horizontal alpha spans with the underlying sphere. Smooth and
// bound the deformation so small hair spikes don't create fragile triangles.
function portraitProfile(normal, pressed) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const ctx = c.getContext('2d', {willReadFrequently:true});
  const masks = [normal, pressed].map(image => {
    ctx.clearRect(0,0,128,128); ctx.drawImage(image,0,0,128,128);
    return ctx.getImageData(0,0,128,128).data;
  });
  let area = 0, mismatch = 0;
  const widths = Array.from({length:128}, (_,row) => {
    let count = 0;
    for (let x=0; x<128; x++) {
      const i = (row*128+x)*4+3;
      const inside = masks[0][i]>127;
      if (inside) count++;
      if (inside !== (masks[1][i]>127)) mismatch++;
    }
    area += count;
    const y = (row-63.5)/64;
    return Math.max(.72, Math.min(1.24, count/(128*Math.sqrt(1-y*y))));
  });
  if (area < 4096 || area > 16200 || mismatch > area*.12) throw new Error('Portrait masks empty, opaque or misaligned');
  const spans = widths.map((_,i) => {
    const band = widths.slice(Math.max(0,i-6),i+7);
    return band.reduce((a,b)=>a+b,0)/band.length;
  });
  return y => {
    const p = Math.max(0,Math.min(126.999,(1-y)*64-.5)), i = Math.floor(p);
    return 1 + .85*(spans[i]+(spans[i+1]-spans[i])*(p-i)-1);
  };
}


const MASK = 256;
const clampNum = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// 成图的透明轮廓：只取最大连通块，避免抗锯齿噪点或孤立装饰把轮廓撑坏
function alphaMask(image) {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = MASK;
  const ctx = canvas.getContext('2d', {willReadFrequently:true});
  ctx.drawImage(image, 0, 0, MASK, MASK);
  const rgba = ctx.getImageData(0, 0, MASK, MASK).data;
  const mask = new Uint8Array(MASK*MASK);
  for (let i=0; i<mask.length; i++) mask[i] = rgba[i*4+3] > 127 ? 1 : 0;
  return mask;
}

function largestComponent(mask) {
  const seen = new Uint8Array(MASK*MASK);
  let best = [];
  for (let start=0; start<mask.length; start++) {
    if (!mask[start] || seen[start]) continue;
    const cells = [start]; seen[start] = 1;
    for (let k=0; k<cells.length; k++) {
      const p = cells[k], x = p % MASK;
      for (const q of [x>0 ? p-1 : -1, x<MASK-1 ? p+1 : -1, p-MASK, p+MASK]) {
        if (q >= 0 && q < mask.length && mask[q] && !seen[q]) { seen[q] = 1; cells.push(q); }
      }
    }
    if (cells.length > best.length) best = cells;
  }
  const out = new Uint8Array(MASK*MASK);
  for (const p of best) out[p] = 1;
  return out;
}

function bodyProfile(normal, pressed, g) {
  const masks = [alphaMask(normal), alphaMask(pressed)];
  let area = 0, mismatch = 0;
  for (let i=0; i<masks[0].length; i++) {
    area += masks[0][i];
    if (masks[0][i] !== masks[1][i]) mismatch++;
  }
  if (area < MASK*MASK*.05 || area > MASK*MASK*.985 || mismatch > area*.12) throw new Error('Body silhouette empty, opaque or misaligned');
  const mask = largestComponent(masks[0]);
  let minX = MASK, maxX = -1, minY = MASK, maxY = -1;
  for (let y=0; y<MASK; y++) for (let x=0; x<MASK; x++) if (mask[y*MASK+x]) {
    if (x < minX) minX = x; if (x > maxX) maxX = x;
    if (y < minY) minY = y; if (y > maxY) maxY = y;
  }
  const Hpx = maxY - minY + 1;
  if (Hpx < 16 || maxX - minX + 1 < 12) throw new Error('Body silhouette too small');
  // 沿身体纵轴放样椭圆截面。轮廓只控制横向半径，不再把距离场乘进球面深度。
  const full = g.bodyType === 'full';
  const rows = [];
  for (let y=minY; y<=maxY; y++) {
    let l=minX, r=maxX;
    while (l<r && !mask[y*MASK+l]) l++;
    while (r>l && !mask[y*MASK+r]) r--;
    rows.push([(l+r+1)/2, (r-l+1)/Hpx]);
  }
  const profile = rows.map((_,i) => {
    let w=0, x=0, sum=0;
    for (let j=-12;j<=12;j++) {
      const weight = Math.exp(-j*j/48), row=rows[clampNum(i+j,0,Hpx-1)];
      x+=weight*row[0]; w+=weight*row[1]; sum+=weight;
    }
    return [x/sum,w/sum];
  });
  const head = clampNum(g.headRatio,full ? .32 : .43, full ? .47 : .63);
  const torso = clampNum(.62 + .22*g.torsoDepth/g.torsoWidth + .08*g.neckWidth/g.shoulderWidth,.69,.94);
  const section = (dx,y,z) => {
    const t=(1-y)*.5, f=clampNum(t*Hpx-.5,0,Hpx-1.001), i=Math.floor(f);
    const a=profile[i], b=profile[i+1], w=a[1]+(b[1]-a[1])*(f-i);
    const chord=Math.max(1e-6,Math.hypot(dx,z));
    const radius=w*chord/Math.sqrt(chord*chord+.09*(1-smooth(t/.12))+.14*smooth((t-.89)/.11));
    const x=dx*radius/chord, side=dx/chord;
    const face=1-smooth((t-head+.05)/.13);
    const legs=full?smooth((t-1+Math.min(g.legLength,.34))/.11):0;
    const arm=smooth((Math.abs(side)-.49)/.42)*(1-smooth((t-head-g.armLength)/.09));
    const trunk=torso + arm*clampNum(g.armWidth*.6,0,.1);
    const lower=trunk+(clampNum(.52+g.legWidth,.58,.8)-trunk)*legs;
    const depth=lower+(clampNum((g.depth??.93)/g.faceWidth,.84,1)-lower)*face;
    // 鼻子仅作小幅局部起伏，眼镜、鼻翼和嘴型由原贴图保留。
    const nose=g.noseHeight*.24*Math.max(0,z)*Math.exp(-35*side*side-200*(t/head-.63)**2);
    const groove=legs*.3*Math.exp(-25*side*side);
    return [x+(a[0]+(b[0]-a[0])*(f-i)-MASK/2)*2/Hpx,y,z*radius/chord*depth*(1-groove)+nose];
  };
  const shape=(x,y,z)=>{
    const [px,py,pz]=section(x,.96*y-.28*z,.28*y+.96*z);
    return [px,.96*py+.28*pz,.96*pz-.28*py];
  };
  const toImage=(x,y)=>[.5+x*Hpx/(2*MASK),(minY+(1-y)*Hpx/2)/MASK];
  return {shape,section,toImage,head};
}

function shapeFor(g, profile = () => 1) {
  if (g.template === 'round') return (x,y,z) => [x*g.width, y*g.height, z*g.depth];
  return (dx,dy,dz) => {
    const y = 0.96*dy - 0.28*dz, z = 0.28*dy + 0.96*dz;
    const ear = Math.exp(-30*(y-(g.earY ?? -.04))**2 - 22*(z-.21)**2);
    const nose = Math.max(z,0)*Math.exp(-60*dx*dx - 75*(y-(g.noseY ?? -.09))**2);
    const hair = smooth((y-.55)/.3)*g.hairHeight*(1+(g.hairWave ?? .8)*Math.sin(35*dx+8*z)*Math.cos(16*z));
    const jaw = smooth((-y-.2)/.6)*(g.jaw ?? 0);
    const collar = g.jaw === undefined ? smooth((-y-.55)/.25) : 0;
    const X = dx*(g.faceWidth*profile(y) + jaw + g.earSize*ear + hair + .3*collar);
    const Y = y*g.faceHeight + hair - collar*.09;
    const Z = z*((g.depth ?? .93) + .25*collar) + g.noseHeight*nose;
    return [g.scale*X, g.scale*(0.96*Y + 0.28*Z), g.scale*(0.96*Z - 0.28*Y)];
  };
}

const hex = s => Number.parseInt(s.slice(1), 16);
const rgb = s => [16,8,0].map(shift => (hex(s) >> shift) & 255);

// A square AI portrait is not a radial texture. Project it onto the front
// hemisphere and blend transparent edges into the procedural back and sides.
function projectFront(image, pack, bakeTex, body) {
  const canvas = document.createElement('canvas');
  const size = 1024;
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image, 0, 0, size, size);
  const pixels = ctx.getImageData(0, 0, size, size).data;
  const { skin, hair, clothing } = pack.textures;
  const base = rgb(skin), top = rgb(hair), bottom = rgb(clothing);
  const human = pack.geometry.template === 'human';
  if (body) {
    // 半身/全身：先由静止方向拼出立体表面，再把它按正面投影落回原图，所以贴图和造型轮廓始终对齐
    const { section, toImage } = body;
    const hb = 1 - body.head;
    const blend = (bg, i, a) => [bg[0]*(1-a)+pixels[i]*a, bg[1]*(1-a)+pixels[i+1]*a, bg[2]*(1-a)+pixels[i+2]*a];
    return bakeTex(size, 109, (dx,dy,dz) => {
      const z=.28*dy+.96*dz, p=section(dx,.96*dy-.28*dz,z), t=(1+p[1])/2;
      // 正面图没有后脑，背面沿用发色，侧面保留耳朵的肤色。
      const faceWeight = smooth(z/.38) * (1-smooth((t-.82)/.13));
      const headWeight = smooth((t-hb+.035)/.07);
      const bg = top.map((hair,j) => bottom[j] + headWeight * (hair + faceWeight*(base[j]-hair) - bottom[j]));
      if (z <= 0) return bg;
      const [u,v] = toImage(p[0], p[1]);
      const ix = Math.round(u*(size-1)), iy = Math.round(v*(size-1));
      if (ix < 0 || iy < 0 || ix >= size || iy >= size) return bg;
      const i = (iy*size+ix)*4, a = pixels[i+3]/255 * smooth(z/0.32);
      return blend(bg, i, a);
    });
  }
  return bakeTex(size, 109, (x,dy,dz) => {
    const y = human ? 0.96*dy - 0.28*dz : dy;
    const z = human ? 0.28*dy + 0.96*dz : dz;
    const bg = !human ? base : y < -0.64 + 0.22*Math.abs(x) ? bottom : y > 0.53 || z < -0.06 ? top : base;
    if (z <= 0) return bg;
    const u = Math.round((x+1)*0.5*(size-1)), v = Math.round((1-y)*0.5*(size-1));
    const i = (v*size + u)*4, a = pixels[i+3]/255 * smooth(z/0.32);
    return [bg[0]*(1-a)+pixels[i]*a, bg[1]*(1-a)+pixels[i+1]*a, bg[2]*(1-a)+pixels[i+2]*a];
  });
}

async function loadImage(pack, file) {
  const image = new Image();
  image.src = pack.base + file;
  await image.decode();
  if (image.width !== image.height || image.width > 4096) throw new Error('Expected square texture up to 4096px');
  return image;
}

function textureFor(image, pack, bakeTex, body) {
  if (pack.textures.mapping === 'front') return projectFront(image, pack, bakeTex, body);
  const texture = new THREE.Texture(image);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  texture.needsUpdate = true;
  return texture;
}

export function createPackedToy(pack, { bakeTex, feels, look }) {
  const { geometry, shell, physics, juice, textures } = pack;
  const toy = {
    shape: shapeFor(geometry), feel: feels[physics.preset], look,
    preserveTexture: pack.preserveTexture, tint: pack.tint,
    wax: shell.enabled, clear: shell.transparency, shellT: shell.thickness,
    crackAt: shell.crackAt, shatterAt: shell.shatterAt, detachAt: shell.detachAt,
    yolk: juice.enabled, thumbnail: pack.thumbnail && pack.base + pack.thumbnail,
    // 半身/全身比圆头扁，内胆不能缩进太深，否则薄的地方会穿出表面
    yolkInset: geometry.bodyType === 'half' || geometry.bodyType === 'full' ? .05 : undefined,
  };
  if (juice.enabled) {
    toy.juice = {
      fluid: juice.type, color: hex(juice.color), atten: hex(juice.atten || juice.color),
      stain: juice.stain || rgb(juice.color).map(v => v/255),
    };
  }
  let loading;
  async function prepare() {
    const images = await Promise.all([textures.normal, textures.pressed].map(file => loadImage(pack,file)));
    if (images[0].width !== images[1].width) throw new Error('Mismatched texture sizes');
    let body = null;
    if (geometry.template === 'human' && textures.mapping === 'front') {
      if (geometry.bodyType === 'half' || geometry.bodyType === 'full') {
        body = bodyProfile(...images, geometry);
        toy.shape = body.shape;
      } else {
        toy.shape = shapeFor(geometry, portraitProfile(...images));
      }
    }
    toy.tex = images.map(image => textureFor(image, pack, bakeTex, body));
  }
  toy.prepare = () => loading ??= prepare().catch(error => { loading = null; throw error; });
  return toy;
}
