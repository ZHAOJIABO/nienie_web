import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PNG } from 'pngjs';
import { createPortrait } from '../../tools/create-portrait.mjs';

function image(value) {
  const png = new PNG({width:1024,height:1024});
  for (let i=0;i<png.data.length;i+=4) {
    png.data[i] = value*60;
    png.data[i+3] = value && (i/4%1024>96 || value===3) ? 255 : 0;
  }
  return PNG.sync.write(png);
}
function strip(value) {   // 全身人物那样细长、只占画布一小块的透明图
  const png = new PNG({width:1024,height:1024});
  for (let i=0;i<png.data.length;i+=4) {
    const x = i/4%1024;
    png.data[i] = value*60;
    png.data[i+3] = x >= 400 && x < 560 ? 255 : 0;
  }
  return PNG.sync.write(png);
}
const photo = image(1), normal = image(2), pressed = image(3);
const bodyParams = { headRatio: .55, neckWidth: .1, shoulderWidth: .45, torsoWidth: .4, torsoDepth: .28,
  armWidth: .1, armLength: .35, legWidth: .16, legLength: .3 };
const analysis = { landmarks:{eyeY:.46,mouthY:.75}, geometry: { jaw:-.12,depth:.86,hairWave:.25,earY:-.15,noseY:-.18, faceWidth: 9, faceHeight: 0, noseHeight: .115, earSize: .16, hairHeight: .065, scale: .82 },
  textures: { skin: '#ffc397', hair: '#17161c', clothing: '#161921', normal: 'secret' }, id: 'secret' };
const halfAnalysis = { ...analysis, landmarks: { eyeY: .22, mouthY: .32 },
  geometry: { ...analysis.geometry, ...bodyParams } };
const fullAnalysis = { ...analysis, landmarks: { eyeY: .14, mouthY: .2 },
  geometry: { ...analysis.geometry, ...bodyParams } };
const chat = data => ({ choices: [{ message: { content: typeof data === 'string' ? data : JSON.stringify(data) } }] });
const edit = bytes => ({ data: [{ b64_json: bytes.toString('base64') }] });
const detected = type => chat({ bodyType: type });

async function setup(t) {
  const out = await mkdtemp(join(tmpdir(), 'portrait-'));
  t.after(() => rm(out, { recursive: true, force: true })); // unique directory returned by mkdtemp
  const input = join(out, 'private.png');
  await writeFile(input, photo);
  const args = ['--photo', input, '--out', out, '--name-en', 'Pat', '--name-zh', '小派', '--id', 'pat', '--send-photo'];
  const calls = [];
  let replies = [];
  const reply = list => { replies = [...list]; };
  const run = (argv = args, apiKey = 'fake') => createPortrait(argv, { apiKey, fetchImpl: async (url, init) => {
    calls.push({ url, ...init });
    const next = replies.shift();
    if (!next) throw new Error('unexpected request');
    return next instanceof Response ? next : Response.json(next);
  } });
  return { out, args, calls, reply, run };
}

test('consent, credentials, names, ID, body choice and real output path checked before upload', async t => {
  const { out, args, calls, run } = await setup(t);
  await assert.rejects(run(args.slice(0, -1)), /send-photo/);
  await assert.rejects(run(args, ''), /OPENAI_API_KEY/);
  await assert.rejects(run([...args, '--id', '../bad']), /id/);
  await assert.rejects(run([...args, '--name-en', 'x'.repeat(49)]), /48/);
  await assert.rejects(run([...args, '--body', 'seated']), /--body/);
  const link = join(out, 'public');
  await symlink(new URL('../../assets/', import.meta.url).pathname, link);
  await assert.rejects(run([...args, '--out', link]), /项目外/);
  assert.equal(calls.length, 0);
});

test('relayrouter uses a dedicated key and endpoint for all three calls', async t => {
  const { run, args, calls, reply } = await setup(t);
  const argv = [...args, '--provider', 'relayrouter', '--body', 'head'];
  const old = process.env.RELAY_BASE_URL;
  t.after(() => { if (old === undefined) delete process.env.RELAY_BASE_URL; else process.env.RELAY_BASE_URL = old; });
  await assert.rejects(run(argv, ''), /RELAY_API_KEY/);
  process.env.RELAY_BASE_URL = 'https://example.org';
  await assert.rejects(run(argv), /RELAY_BASE_URL/);
  process.env.RELAY_BASE_URL = 'https://api.relayrouter.app/v1/';
  reply([edit(normal), chat(analysis), edit(pressed)]);
  await run(argv);
  assert.deepEqual(calls.map(c => c.url), ['images/edits', 'chat/completions', 'images/edits'].map(p => `https://api.relayrouter.app/v1/${p}`));
  for (const {body} of [calls[0],calls[2]]) {
    assert.equal(body.get('model'), 'gpt-image-2');
    assert.equal(body.get('response_format'), 'b64_json');
  }
});

test('head framing: normal drives pressed edit; only allowed fields and assets saved', async t => {
  const { run, args, calls, reply } = await setup(t);
  reply([edit(normal), chat(analysis), edit(pressed)]);
  const dest = await run([...args, '--body', 'head']);
  assert.deepEqual(calls.map(c => c.url), ['images/edits', 'chat/completions', 'images/edits'].map(p => `https://api.openai.com/v1/${p}`));
  assert.ok(calls.every(c => c.redirect === 'error' && c.headers.Authorization === 'Bearer fake'));
  assert.equal(JSON.parse(calls[1].body).response_format.type, 'json_object');
  for (const [i, source] of [[0, photo], [2, normal]]) {
    const form = calls[i].body;
    assert.equal(form.get('background'), 'transparent');
    assert.match(form.get('prompt'), /46%/);
    assert.deepEqual(Buffer.from(await form.get('image').arrayBuffer()), source);
    assert.equal(form.get('image').name, 'input.png');
  }
  assert.deepEqual((await readdir(dest)).sort(), ['config.json', 'normal.png', 'pressed.png']);
  assert.deepEqual(await readFile(join(dest, 'normal.png')), normal);
  assert.equal(JSON.parse(calls[1].body).messages[0].content[1].image_url.url, 'data:image/png;base64,'+normal.toString('base64'));
  const pixels = PNG.sync.read(await readFile(join(dest, 'pressed.png'))).data;
  assert.equal(pixels[3],0);
  assert.equal(pixels[512*4],120);
  assert.equal(pixels[(512*1024+512)*4],180);
  const text = await readFile(join(dest, 'config.json'), 'utf8');
  assert.doesNotMatch(text, /secret|fake|private/);
  const config = JSON.parse(text);
  assert.equal(config.geometry.jaw,-.12);
  assert.equal(config.geometry.faceWidth, 1.16);
  assert.equal(config.geometry.faceHeight, .95);
  assert.equal(config.geometry.bodyType, undefined);
  assert.equal(config.textures.normal, 'normal.png');
  assert.equal(config.name.zh, '小派');
  await assert.rejects(run([...args, '--body', 'head']), { code: 'EEXIST' });
  assert.equal(calls.length, 3);
});

test('default auto-detects a half-body photo, uses half framing and saves AI body parameters', async t => {
  const { run, calls, reply } = await setup(t);
  reply([detected('half'), edit(normal), chat(halfAnalysis), edit(pressed)]);
  const dest = await run();
  assert.deepEqual(calls.map(c => c.url), ['chat/completions', 'images/edits', 'chat/completions', 'images/edits'].map(p => `https://api.openai.com/v1/${p}`));
  assert.match(JSON.parse(calls[0].body).messages[0].content[0].text, /"half".*"full"/s);
  assert.match(calls[1].body.get('prompt'), /half-body/);
  assert.match(calls[1].body.get('prompt'), /waist/);
  const analysisPrompt = JSON.parse(calls[2].body).messages[0].content[0].text;
  for (const key of Object.keys(bodyParams)) assert.match(analysisPrompt, new RegExp(`"${key}"`));
  assert.equal(JSON.parse(calls[2].body).messages[0].content[1].image_url.url, 'data:image/png;base64,'+normal.toString('base64'));
  const config = JSON.parse(await readFile(join(dest, 'config.json'), 'utf8'));
  assert.equal(config.geometry.bodyType, 'half');
  for (const [key, value] of Object.entries(bodyParams)) assert.equal(config.geometry[key], value);
  const pixels = PNG.sync.read(await readFile(join(dest, 'pressed.png'))).data;
  assert.equal(pixels[(320*1024+512)*4], 180); // expression edit accepted around the smaller face
});

test('explicit full body skips detection and asks for a head-to-toe character', async t => {
  const { run, args, calls, reply } = await setup(t);
  reply([edit(normal), chat(fullAnalysis), edit(pressed)]);
  const dest = await run([...args, '--body', 'full']);
  assert.deepEqual(calls.map(c => c.url), ['images/edits', 'chat/completions', 'images/edits'].map(p => `https://api.openai.com/v1/${p}`));
  assert.match(calls[0].body.get('prompt'), /full-body/);
  assert.match(calls[0].body.get('prompt'), /feet/);
  const config = JSON.parse(await readFile(join(dest, 'config.json'), 'utf8'));
  assert.equal(config.geometry.bodyType, 'full');
  assert.equal(config.geometry.headRatio, .55);
});

test('full-body images may fill a small part of the square', async t => {
  const { run, args, reply } = await setup(t);
  const thin = strip(2), shut = strip(3);
  reply([edit(thin), chat(fullAnalysis), edit(shut)]);
  const dest = await run([...args, '--body', 'full']);
  assert.deepEqual(await readdir(dest), ['config.json', 'normal.png', 'pressed.png']);
  assert.deepEqual(await readFile(join(dest, 'normal.png')), thin);
});

test('reject malformed responses, bad detection, missing body fields and failed edits without partial output', async t => {
  const { run, args, reply, out, calls } = await setup(t);
  const auto = [detected('half'), edit(normal), chat(halfAnalysis), edit(pressed)];
  for (const [responses, message] of [
    [[detected('bust')], /bodyType/],
    [[chat('{}')], /bodyType/],
    [[detected('half'), edit(normal), chat({ ...halfAnalysis, geometry: { ...halfAnalysis.geometry, torsoDepth: undefined } })], /torsoDepth/],
    [[detected('head'), edit(normal), {}], /JSON/],
    [[detected('head'), edit(photo)], /原样/],
    [[detected('head'), edit(image(0))], /RGBA/],
    [[detected('head'), edit(normal), chat(analysis), edit(normal)], /原样/],
    [[detected('head'), edit(normal), chat(analysis), new Response('private', { status: 429 })], /^Error: images\/edits HTTP 429$/],
  ]) {
    const before = calls.length;
    reply(responses);
    await assert.rejects(run(args), message);
    assert.equal(calls.length, before + responses.length);
    assert.deepEqual(await readdir(out), ['private.png']);
  }
  assert.ok(auto.length);
});
