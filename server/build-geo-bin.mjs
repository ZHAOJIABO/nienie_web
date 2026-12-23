#!/usr/bin/env node
// 从 ip2region v4 .xdb 文件提取 CN / HK / MO / TW 的所有 IPv4 区间并合并相邻段，
// 输出为紧凑的纯内存二进制表 server/geo-zh-ipv4.bin（每段 8 字节：startUint32LE + endUint32LE）。
// 用法：node server/build-geo-bin.mjs /path/to/base_simplify_v4.xdb

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DEFAULT_ZH_BIN } from './geo.mjs';

const ZH_ISO = new Set(['CN', 'HK', 'MO', 'TW']);

const xdbPath = process.argv[2];
if (!xdbPath) {
  console.error('Usage: node server/build-geo-bin.mjs <path-to-v4.xdb> [output-bin]');
  process.exit(1);
}
const outPath = resolve(process.argv[3] || DEFAULT_ZH_BIN);

const buf = readFileSync(xdbPath);
const startPtr = buf.readUInt32LE(8);
const endPtr = buf.readUInt32LE(12);

const ranges = [];
for (let ptr = startPtr; ptr <= endPtr; ptr += 14) {
  const sip = buf.readUInt32LE(ptr);
  const eip = buf.readUInt32LE(ptr + 4);
  const dLen = buf.readUInt16LE(ptr + 8);
  const dPtr = buf.readUInt32LE(ptr + 10);
  const region = buf.toString('utf8', dPtr, dPtr + dLen);
  const parts = region.split('|');
  const country = (parts[0] || '').trim();
  const iso = (parts[4] || '').trim().toUpperCase();
  if (ZH_ISO.has(iso) || country === '中国') {
    if (ranges.length && ranges[ranges.length - 1][1] + 1 === sip) {
      ranges[ranges.length - 1][1] = eip;
    } else {
      ranges.push([sip, eip]);
    }
  }
}

const out = Buffer.alloc(ranges.length * 8);
for (let i = 0; i < ranges.length; i++) {
  out.writeUInt32LE(ranges[i][0] >>> 0, i * 8);
  out.writeUInt32LE(ranges[i][1] >>> 0, i * 8 + 4);
}
mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, out);
console.log(`Generated ${outPath}: ${ranges.length} merged CN/HK/MO/TW IPv4 ranges (${(out.length / 1024).toFixed(1)} KB).`);
