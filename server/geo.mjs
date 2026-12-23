// 纯内存 IPv4 归属地查表：基于用户提供的 base_simplify_v4.xdb 离线生成，
// 同时支持运行时直接加载完整 .xdb 文件（IP2REGION_XDB_PATH）或内置精简二进制表（server/data/zh-ipv4.bin，约 175KB）。
// 用于按访问者 IP 决定页面优先语言：CN / HK / MO / TW → 'zh'，其余 → 'en'。

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_ZH_BIN = join(HERE, 'geo-zh-ipv4.bin');
const ZH_COUNTRIES = new Set(['CN', 'HK', 'MO', 'TW']);

export function parseIpv4(raw) {
  if (typeof raw !== 'string') return null;
  let ip = raw.trim();
  if (!ip) return null;
  // IPv4-mapped IPv6, e.g. ::ffff:114.114.114.114
  if (ip.toLowerCase().startsWith('::ffff:')) ip = ip.slice(7);
  // Strip optional port on IPv4:port
  const colon = ip.indexOf(':');
  if (colon > 0 && ip.indexOf(':', colon + 1) === -1) ip = ip.slice(0, colon);
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let out = 0;
  for (let i = 0; i < 4; i++) {
    if (!/^\d{1,3}$/.test(parts[i])) return null;
    const n = Number(parts[i]);
    if (n < 0 || n > 255) return null;
    out = (out * 256) + n;
  }
  return out >>> 0;
}

export function isPrivateOrReservedIpv4(ipInt) {
  const a = (ipInt >>> 24) & 0xff;
  const b = (ipInt >>> 16) & 0xff;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a === 169 && b === 254) return true; // link-local
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a >= 224) return true; // multicast / reserved
  return false;
}

export function extractClientIp(req, trustProxy = process.env.TRUST_PROXY === '1') {
  if (trustProxy) {
    const xff = req.headers?.['x-forwarded-for'];
    if (typeof xff === 'string' && xff.trim()) {
      const list = xff.split(',').map(s => s.trim()).filter(Boolean);
      // 优先取最右侧公网 IP（防客户端伪造 X-Forwarded-For 左侧值）；若全为私网则取最右侧
      for (let i = list.length - 1; i >= 0; i--) {
        const parsed = parseIpv4(list[i]);
        if (parsed !== null && !isPrivateOrReservedIpv4(parsed)) return list[i];
      }
      if (list.length) return list[list.length - 1];
    }
    const realIp = req.headers?.['x-real-ip'];
    if (typeof realIp === 'string' && realIp.trim()) return realIp.trim();
  }
  return String(req.socket?.remoteAddress || '').trim();
}

function loadBinaryRanges(binPath) {
  if (!binPath || !existsSync(binPath)) return null;
  const buf = readFileSync(binPath);
  if (buf.length < 8 || buf.length % 8 !== 0) return null;
  const count = buf.length / 8;
  const starts = new Uint32Array(count);
  const ends = new Uint32Array(count);
  for (let i = 0; i < count; i++) {
    starts[i] = buf.readUInt32LE(i * 8);
    ends[i] = buf.readUInt32LE(i * 8 + 4);
  }
  return { count, starts, ends };
}

function loadXdbInMemory(xdbPath) {
  if (!xdbPath || !existsSync(xdbPath)) return null;
  const buf = readFileSync(xdbPath);
  if (buf.length < 256 + 256 * 256 * 8) return null;
  return {
    buf,
    search(ipInt) {
      const il0 = (ipInt >>> 24) & 0xff;
      const il1 = (ipInt >>> 16) & 0xff;
      const vIdxOff = 256 + (il0 * 256 + il1) * 8;
      const sPtr = buf.readUInt32LE(vIdxOff);
      const ePtr = buf.readUInt32LE(vIdxOff + 4);
      if (sPtr === 0 && ePtr === 0) return null;
      let l = 0;
      let h = Math.floor((ePtr - sPtr) / 14);
      while (l <= h) {
        const m = (l + h) >>> 1;
        const p = sPtr + m * 14;
        const sip = buf.readUInt32LE(p);
        if (ipInt < sip) {
          h = m - 1;
        } else {
          const eip = buf.readUInt32LE(p + 4);
          if (ipInt > eip) {
            l = m + 1;
          } else {
            const dLen = buf.readUInt16LE(p + 8);
            const dPtr = buf.readUInt32LE(p + 10);
            return buf.toString('utf8', dPtr, dPtr + dLen);
          }
        }
      }
      return null;
    },
  };
}

function isZhRegionString(region) {
  if (!region) return false;
  const parts = String(region).split('|');
  const country = (parts[0] || '').trim();
  const iso = (parts[4] || '').trim().toUpperCase();
  return ZH_COUNTRIES.has(iso) || country === '中国';
}

function parseAcceptLanguage(header) {
  if (typeof header !== 'string' || !header.trim()) return null;
  const first = header.split(',')[0]?.trim().toLowerCase() || '';
  if (first.startsWith('zh')) return 'zh';
  if (first.startsWith('en')) return 'en';
  return null;
}

export function createGeoLocale({
  xdbPath = process.env.IP2REGION_XDB_PATH || '',
  binPath = DEFAULT_ZH_BIN,
  trustProxy = process.env.TRUST_PROXY === '1',
} = {}) {
  const xdb = xdbPath ? loadXdbInMemory(xdbPath) : null;
  const ranges = xdb ? null : loadBinaryRanges(binPath);

  function isZhIpv4Int(ipInt) {
    if (xdb) return isZhRegionString(xdb.search(ipInt));
    if (!ranges) return null;
    const { starts, ends } = ranges;
    let l = 0;
    let h = ranges.count - 1;
    while (l <= h) {
      const m = (l + h) >>> 1;
      if (ipInt < starts[m]) h = m - 1;
      else if (ipInt > ends[m]) l = m + 1;
      else return true;
    }
    return false;
  }

  function resolveIpLocale(ipRaw) {
    const ipInt = parseIpv4(ipRaw);
    if (ipInt === null || isPrivateOrReservedIpv4(ipInt)) return null;
    const hit = isZhIpv4Int(ipInt);
    if (hit === null) return null;
    return hit ? 'zh' : 'en';
  }

  function resolveRequestLocale(req) {
    // 1. 若前方存在 CDN / 反代注入的权威国家码请求头，优先采信
    if (trustProxy) {
      const headerCountry = String(
        req.headers?.['cf-ipcountry'] ||
          req.headers?.['x-vercel-ip-country'] ||
          req.headers?.['x-country-code'] ||
          ''
      )
        .trim()
        .toUpperCase();
      if (/^[A-Z]{2}$/.test(headerCountry) && headerCountry !== 'XX' && headerCountry !== 'T1') {
        return ZH_COUNTRIES.has(headerCountry) ? 'zh' : 'en';
      }
    }

    // 2. 纯内存 IPv4 离线库精确判断（CN / HK / MO / TW → 'zh'，其余公网 IP → 'en'）
    const clientIp = extractClientIp(req, trustProxy);
    const ipLocale = resolveIpLocale(clientIp);
    if (ipLocale) return ipLocale;

    // 3. 本地 / 私网 / IPv6 未命中时的温和兜底：默认英文（不破坏英文默认体验），或尊重明确 Accept-Language
    return parseAcceptLanguage(req.headers?.['accept-language']) || 'en';
  }

  return {
    source: xdb ? 'xdb' : ranges ? 'zh-bin' : 'fallback',
    rangeCount: ranges ? ranges.count : 0,
    resolveIpLocale,
    resolveRequestLocale,
  };
}
