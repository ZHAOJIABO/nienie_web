// 玩具目录：从 index.html 的 data-toy 里读出款式（保持与前端一致），外加 DIY。
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { readPacks } from './squishy-packs.mjs';

function builtins(root) {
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

export function readBaseToys(root) {
  return createCatalog(root)();
}

// HTML changes are picked up live; restart to publish a new pack snapshot.
export function createCatalog(root) {
  const packs = readPacks(root, builtins(root));
  let cache = { mtimeMs: -1, toys: ['diy'] };
  function baseToys() {
    let mtimeMs = -1;
    try {
      mtimeMs = statSync(join(root, 'index.html')).mtimeMs;
    } catch {}
    if (mtimeMs !== cache.mtimeMs) {
      cache = { mtimeMs, toys: [...new Set([...builtins(root), ...packs.map(p => p.id)])] };
    }
    return cache.toys;
  }
  baseToys.packs = packs;
  return baseToys;
}
