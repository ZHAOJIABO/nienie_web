#!/usr/bin/env node
// 运营 CLI：按玩具配置授权。直接操作与 server.mjs 同一个 SQLite 库，服务端实时生效、无需重启。
// 用法：node server/cli.mjs <命令> [参数]   （根目录可用 npm run backend:cli -- <命令> ...）
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Store } from './db.mjs';
import { createCatalog } from './catalog.mjs';
import { isValidUsername, isValidToyId } from './auth.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..');
const dbPath = process.env.SQUISHY_DB || join(root, 'server', 'data', 'app.db');

const USAGE = `用量（先设置环境变量 SQUISHY_DB 可操作其他库，默认 server/data/app.db）:
  node server/cli.mjs list [username]            查看所有玩具的授权状态（可附指定用户查看覆盖情况）
  node server/cli.mjs allow <toyId>               全局开放该玩具（显式全局允许）
  node server/cli.mjs deny <toyId>                全局锁定该玩具（游客和未单独授权的用户都会被拒）
  node server/cli.mjs reset <toyId>               删除全局规则，恢复默认（开放）
  node server/cli.mjs grant <username> <toyId>    给指定用户单独解锁（覆盖全局锁定）
  node server/cli.mjs revoke <username> <toyId>   对指定用户单独关闭（覆盖全局开放）
  node server/cli.mjs unrule <username> <toyId>   删除该用户对该玩具的单独规则
  node server/cli.mjs clear-user <username>       删除该用户的全部单独规则
  node server/cli.mjs users                       列出已注册用户名

生效顺序：用户单独规则 > 全局规则 > 默认开放；无规则即开放（含 diy）。`;

function fail(msg) {
  console.error('错误：' + msg);
  process.exit(1);
}

function requireToy(v) {
  if (!isValidToyId(v)) fail(`toyId 不合法（需满足 ^[A-Za-z0-9_-]{1,64}$）：${v}`);
  return v;
}

function requireUser(store, v) {
  if (!isValidUsername(v)) fail(`用户名不合法（需满足 [A-Za-z0-9_]{3,32}）：${v}`);
  const user = store.findUserByUsername(v);
  if (!user) fail(`用户不存在：${v}`);
  return user;
}

const [cmd, ...args] = process.argv.slice(2);
if (!cmd || cmd === 'help' || cmd === '-h' || cmd === '--help') {
  console.log(USAGE);
  process.exit(cmd ? 0 : 1);
}

const store = new Store(dbPath);
const now = () => Date.now();
const catalog = createCatalog(root);

try {
  switch (cmd) {
    case 'list': {
      const username = args[0];
      let user = null;
      if (username !== undefined) user = requireUser(store, username);
      const rules = store.listRules();
      const global = new Map();
      const perUser = new Map();
      for (const r of rules) {
        if (r.scope === 'global') global.set(r.toyId, r.allowed);
        else if (user && r.subject === user.username.toLowerCase()) perUser.set(r.toyId, r.allowed);
      }
      const label = v => (v === undefined ? '默认开放' : v ? '开放' : '锁定');
      console.log(`数据库：${dbPath}`);
      if (user) console.log(`用户：${user.username}（单独规则优先于全局规则）`);
      console.log('玩具\t全局\t生效' + (user ? '\t用户单独' : ''));
      const toySet = [...new Set([...catalog(), ...rules.map(r => r.toyId)])];
      for (const toy of toySet) {
        const g = global.get(toy);
        const u = perUser.get(toy);
        let eff;
        if (user) eff = u !== undefined ? u : g !== undefined ? g : true;
        else eff = g !== undefined ? g : true;
        const row = [toy, label(g), eff ? '可访问' : '不可访问'];
        if (user) row.push(u === undefined ? '-' : label(u));
        console.log(row.join('\t'));
      }
      break;
    }

    case 'allow': {
      const toy = requireToy(args[0]);
      store.setRule('global', '', toy, true, now());
      console.log(`已全局开放：${toy}`);
      break;
    }

    case 'deny': {
      const toy = requireToy(args[0]);
      store.setRule('global', '', toy, false, now());
      console.log(`已全局锁定：${toy}（游客与未单独授权的用户将被拒绝）`);
      break;
    }

    case 'reset': {
      const toy = requireToy(args[0]);
      const n = store.deleteRule('global', '', toy);
      console.log(n ? `已删除全局规则，恢复默认开放：${toy}` : `没有全局规则：${toy}（默认开放）`);
      break;
    }

    case 'grant': {
      const user = requireUser(store, args[0]);
      const toy = requireToy(args[1]);
      store.setRule('user', user.username.toLowerCase(), toy, true, now());
      console.log(`已给 ${user.username} 单独解锁：${toy}`);
      break;
    }

    case 'revoke': {
      const user = requireUser(store, args[0]);
      const toy = requireToy(args[1]);
      store.setRule('user', user.username.toLowerCase(), toy, false, now());
      console.log(`已对 ${user.username} 单独关闭：${toy}`);
      break;
    }

    case 'unrule': {
      const user = requireUser(store, args[0]);
      const toy = requireToy(args[1]);
      const n = store.deleteRule('user', user.username.toLowerCase(), toy);
      console.log(n ? `已删除 ${user.username} 对 ${toy} 的单独规则` : `没有 ${user.username} 对 ${toy} 的单独规则`);
      break;
    }

    case 'clear-user': {
      const user = requireUser(store, args[0]);
      const n = store.deleteUserRules(user.username);
      console.log(`已删除 ${user.username} 的 ${n} 条单独规则`);
      break;
    }

    case 'users': {
      const list = store.listUsernames();
      console.log(list.length ? list.join('\n') : '（暂无注册用户）');
      break;
    }

    default:
      console.error(`未知命令：${cmd}\n\n${USAGE}`);
      process.exitCode = 1;
  }
} finally {
  store.close();
}
