import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export const human = {
  faceWidth: [0.9,1.16], faceHeight: [0.95,1.22], noseHeight: [0.04,0.16],
  earSize: [0.06,0.2], hairHeight: [0,0.12], scale: [0.72,0.85],
};
export const sculpt = {
  jaw: [-.18,.12], depth: [.78,1.08], hairWave: [0,.9], earY: [-.38,.12], noseY: [-.52,.04],
};
// 半身/全身的尺寸，都是相对角色总身高的比例：肩宽等是半宽，头身比是头高占身高的比例
export const bodyTypes = ['head','half','full'];
export const body = {
  headRatio: [.28,.8], neckWidth: [.04,.3], shoulderWidth: [.15,.75], torsoWidth: [.12,.7],
  torsoDepth: [.08,.5], armWidth: [.03,.25], armLength: [.08,.6], legWidth: [.04,.3], legLength: [.05,.5],
};
const round = { width: [0.6,1.4], height: [0.5,1.1], depth: [0.6,1.4] };
const color = s => typeof s === 'string' && /^#[\da-f]{6}$/i.test(s);
const range = (v,min,max) => Number.isFinite(v) && v >= min && v <= max;
const triple = a => Array.isArray(a) && a.length === 3 && a.every(v => range(v,0,1));
function check(ok, field) {
  if (!ok) throw new Error(`invalid ${field}`);
}

export function validatePack(p, id) {
  check(p?.version === 1, 'version');
  check(p.id === id && /^[a-z][a-z0-9_-]{0,31}$/.test(id) && !(id in Object.prototype), 'id');
  for (const lang of ['en','zh']) {
    const text = p.name?.[lang];
    check(typeof text === 'string' && text.trim() && [...text].length <= 48 && !/[<>\p{Cc}]/u.test(text), `name.${lang}`);
  }
  const {geometry:g, textures:t, shell:s, juice:j, physics} = p;
  // The public manifest must never include notes, prompts, credentials or source images.
  for (const [obj, allowed] of [
    [p,'version id name geometry textures physics shell juice tint preserveTexture thumbnail'],
    [p.name,'en zh'], [physics,'preset'],
    [g,'template bodyType ' + Object.keys(g?.template === 'human' ? {...human,...sculpt,...body} : round).join(' ')],
    [t,'normal pressed mapping skin hair clothing'], [j,'enabled type color atten stain'],
    [s,'enabled thickness transparency crackAt shatterAt detachAt'],
  ]) {
    check(obj && Object.keys(obj).every(k => allowed.split(' ').includes(k)), 'unknown field');
  }
  check(['human','round'].includes(g?.template), 'geometry.template');
  for (const [key,limits] of Object.entries(g.template === 'human' ? human : round)) {
    check(range(g[key], ...limits), `geometry.${key}`);
  }
  if (g.template === 'human') for (const [key,limits] of Object.entries(sculpt)) {
    if (key in g) check(range(g[key], ...limits), `geometry.${key}`);
  }
  const fullBody = g.bodyType === 'half' || g.bodyType === 'full';
  check(g.bodyType === undefined || bodyTypes.includes(g.bodyType), 'geometry.bodyType');
  check(g.template === 'human' || (!('bodyType' in g) && !Object.keys(body).some(k => k in g)), 'geometry.bodyType');
  for (const [key,limits] of Object.entries(body)) {
    if (fullBody) check(range(g[key], ...limits), `geometry.${key}`);
    else check(!(key in g), `geometry.${key}`);   // 头像造型不用这些，混进来说明数据不对
  }
  check(['front','radial'].includes(t?.mapping), 'textures.mapping');
  if (t.mapping === 'front' || t.skin || t.hair || t.clothing) check([t.skin,t.hair,t.clothing].every(color), 'front colors');
  const files = [t.normal,t.pressed];
  if (p.thumbnail !== undefined) files.push(p.thumbnail);
  check(files.every(f => typeof f === 'string' && /^[a-zA-Z0-9_-]{1,64}\.(png|webp)$/.test(f)), 'texture file');
  check(t.mapping !== 'radial' || p.thumbnail, 'radial thumbnail');
  check(typeof s?.enabled === 'boolean' && typeof j?.enabled === 'boolean', 'shell/juice');
  check(['egg','clay','soft'].includes(physics?.preset), 'physics.preset');
  check(!j.enabled || (s.enabled && physics.preset === 'egg'), 'burst requires egg and shell');
  if (s.enabled) {
    check(range(s.thickness,0.02,0.12) && range(s.transparency,0,1), 'shell material');
    check([s.crackAt,s.shatterAt,s.detachAt].every(v => range(v,0.01,1)) && s.crackAt < s.shatterAt && s.shatterAt < s.detachAt, 'shell thresholds');
  }
  if (j.enabled) {
    check(['cream','yolk'].includes(j.type) && color(j.color), 'juice');
    check(j.atten === undefined || color(j.atten), 'juice.atten');
    check(j.stain === undefined || triple(j.stain), 'juice.stain');
  }
  check(typeof p.preserveTexture === 'boolean' && (p.tint === undefined || triple(p.tint)), 'texture options');
  return files;
}

// Take one catalog snapshot per process, so permissions, shop seeding and the two
// pages all agree. Bad packages are isolated rather than breaking existing toys.
export function readPacks(root, builtins, warn = console.warn) {
  const dir = join(root,'assets','squishies');
  let entries;
  try { entries = readdirSync(dir,{withFileTypes:true}); }
  catch (e) { if (e.code === 'ENOENT') return []; throw e; }
  const result = [];
  for (const entry of entries.sort((a,b) => a.name.localeCompare(b.name))) {
    const id = entry.name;
    if (!entry.isDirectory() || id.startsWith('.')) continue;
    try {
      check(!builtins.includes(id), 'duplicate id');
      const file = join(dir,id,'config.json');
      const stat = lstatSync(file);
      check(stat.isFile() && stat.size <= 16384, 'config.json');
      const pack = JSON.parse(readFileSync(file,'utf8'));
      for (const name of validatePack(pack,id)) {
        const image = lstatSync(join(dir,id,name));
        check(image.isFile() && image.size > 0 && image.size <= 16*1024*1024, name);
      }
      result.push({...pack, base:`/assets/squishies/${id}/`});
    } catch (e) { warn(`[squishies] skipped ${id}: ${e instanceof SyntaxError ? 'invalid JSON' : e.message}`); }
  }
  return result;
}
