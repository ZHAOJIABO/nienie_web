// 玩具目录：从 index.html 的 data-toy 里读出款式（保持与前端一致），外加 DIY。
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

export function readBaseToys(root) {
  const toys = ['diy'];
  try {
    const html = readFileSync(join(root, 'index.html'), 'utf8');
    for (const m of html.matchAll(/data-toy="([A-Za-z0-9_-]+)"/g)) {
      if (!toys.includes(m[1])) toys.push(m[1]);
    }
  } catch {
    // index.html 不存在时只有 diy，CLI 里仍可对任意 toyId 配规则
  }
  return toys;
}

// 按 mtime 缓存，改了 index.html 无需重启
export function createCatalog(root) {
  let cache = { mtimeMs: -1, toys: ['diy'] };
  return function baseToys() {
    let mtimeMs = -1;
    try {
      mtimeMs = statSync(join(root, 'index.html')).mtimeMs;
    } catch {}
    if (mtimeMs !== cache.mtimeMs) {
      cache = { mtimeMs, toys: readBaseToys(root) };
    }
    return cache.toys;
  };
}
