import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createGeoLocale, extractClientIp, parseIpv4 } from '../geo.mjs';
import { createApp } from '../server.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));

test('geo IPv4 binary lookup maps CN/HK/MO/TW to zh and overseas IPs to en', () => {
  const geo = createGeoLocale({ trustProxy: true });
  assert.equal(geo.source, 'zh-bin');
  assert.ok(geo.rangeCount > 20000);

  // Mainland China, Hong Kong, Macao, Taiwan -> zh
  assert.equal(geo.resolveIpLocale('114.114.114.114'), 'zh');
  assert.equal(geo.resolveIpLocale('223.5.5.5'), 'zh');
  assert.equal(geo.resolveIpLocale('202.45.84.58'), 'zh');
  assert.equal(geo.resolveIpLocale('202.175.3.3'), 'zh');
  assert.equal(geo.resolveIpLocale('168.95.1.1'), 'zh');
  assert.equal(geo.resolveIpLocale('::ffff:114.114.114.114'), 'zh');

  // Overseas -> en
  assert.equal(geo.resolveIpLocale('8.8.8.8'), 'en');
  assert.equal(geo.resolveIpLocale('1.1.1.1'), 'en');
  assert.equal(geo.resolveIpLocale('118.200.1.1'), 'en'); // SG

  // Private / reserved / invalid -> null (falls back)
  assert.equal(geo.resolveIpLocale('127.0.0.1'), null);
  assert.equal(geo.resolveIpLocale('192.168.1.10'), null);
  assert.equal(geo.resolveIpLocale('not-an-ip'), null);
  assert.equal(parseIpv4('999.1.1.1'), null);
});

test('extractClientIp prefers rightmost public X-Forwarded-For IP when trustProxy=true', () => {
  const req = {
    headers: { 'x-forwarded-for': '8.8.8.8, 114.114.114.114, 10.0.0.5' },
    socket: { remoteAddress: '172.18.0.2' },
  };
  assert.equal(extractClientIp(req, true), '114.114.114.114');
  assert.equal(extractClientIp(req, false), '172.18.0.2');
});

test('server injects data-geo-locale into index.html and returns suggestedLocale in /api/me', async t => {
  const app = createApp({
    root: ROOT,
    dbPath: ':memory:',
    env: { ...process.env, TRUST_PROXY: '1' },
  });
  await new Promise(resolve => app.server.listen(0, '127.0.0.1', resolve));
  t.after(async () => {
    await new Promise(resolve => app.server.close(resolve));
    app.close();
  });
  const base = `http://127.0.0.1:${app.server.address().port}`;

  // China IP -> zh
  const htmlCn = await (await fetch(`${base}/`, { headers: { 'x-forwarded-for': '223.5.5.5' } })).text();
  assert.match(htmlCn, /<html lang="en" data-locale="en" data-geo-locale="zh">/);
  const meCn = await (await fetch(`${base}/api/me`, { headers: { 'x-forwarded-for': '223.5.5.5' } })).json();
  assert.equal(meCn.suggestedLocale, 'zh');

  // Taiwan IP -> zh
  const htmlTw = await (await fetch(`${base}/`, { headers: { 'x-forwarded-for': '168.95.1.1' } })).text();
  assert.match(htmlTw, /data-geo-locale="zh"/);

  // US IP -> en (even if browser sends zh Accept-Language, IP decides first)
  const htmlUs = await (
    await fetch(`${base}/`, { headers: { 'x-forwarded-for': '8.8.8.8', 'accept-language': 'zh-CN,zh;q=0.9' } })
  ).text();
  assert.match(htmlUs, /data-geo-locale="en"/);
  const meUs = await (await fetch(`${base}/api/me`, { headers: { 'x-forwarded-for': '8.8.8.8' } })).json();
  assert.equal(meUs.suggestedLocale, 'en');
});
