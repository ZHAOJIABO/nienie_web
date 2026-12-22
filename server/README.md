# 脆皮捏捏 Pro · 后端说明

零第三方依赖的 Node 后端：同源静态站点（白名单）+ JSON API + SQLite 持久化 + 授权操作 CLI。
所有数据都落在本机一个 SQLite 文件里，重启不丢。

## 1. 运行环境与启动

- **Node 版本**：需要支持内置 `node:sqlite` 的 Node（**≥ 22.5，推荐 24**）。
  本机默认 PATH 上的 `node` 是 v20（没有内置 SQLite），但 `~/.nvm/versions/node/v24.13.0/bin/node` 可用。
  `server/run-node.sh` 会自动在 `NODE` 环境变量、PATH、`~/.nvm/versions/node/v2[2-4]*` 里挑一个带 `node:sqlite` 的 node 来执行，你不需要手动切换版本。
  也可以显式指定：`NODE=/path/to/node24 npm run backend`。

- **启动**（在仓库根目录）：

  ```bash
  npm run backend
  # 等价于：sh server/run-node.sh server/server.mjs
  ```

  启动后输出：

  ```
  [server] 已启动：http://127.0.0.1:8787/
  [server] 数据库：<仓库根目录>/server/data/app.db
  ```

  浏览器打开 `http://127.0.0.1:8787/` 即可访问前端，API 与页面**同源同端口**（`/api/...`）。

- **环境变量**：

  | 变量 | 默认值 | 说明 |
  |---|---|---|
  | `PORT` | `8787` | 监听端口 |
  | `HOST` | `127.0.0.1` | 监听地址；同机手机/平板测试用 `HOST=0.0.0.0` |
  | `SQUISHY_DB` | `server/data/app.db` | SQLite 数据库文件路径（目录会自动创建） |
  | `NODE` | 自动探测 | 指定带 `node:sqlite` 的 node 可执行文件 |

- **停止**：前台 `Ctrl+C`（SIGINT/SIGTERM 会优雅关闭并关闭数据库）。

- **数据库文件**：`server/data/app.db`（以及 WAL 模式产生的 `app.db-wal`、`app.db-shm`），整个 `server/data/` 已在 `.gitignore` 中忽略。备份时在服务停止后拷贝整个目录即可。

## 2. 目录与文件

| 文件 | 作用 |
|---|---|
| `server/server.mjs` | HTTP 服务：静态白名单、API 路由、会话、同源校验 |
| `server/db.mjs` | SQLite 表结构与数据访问（用户、会话、游玩记录、授权规则） |
| `server/auth.mjs` | 用户名/密码/toyId/UUID 校验，scrypt 密码哈希与校验 |
| `server/catalog.mjs` | 从 `index.html` 的 `data-toy` 读取玩具目录（外加 `diy`） |
| `server/cli.mjs` | 授权运维 CLI（全局锁定/开放、单用户解锁/关闭等） |
| `server/run-node.sh` | 自动挑选可用 Node 并启动指定脚本 |
| `server/test/api.test.mjs` | 集成测试（`node --test`，覆盖 API、白名单、授权、迁移、持久化） |
| `server/README.md` | 本文档 |

## 3. 静态站点白名单（同源安全）

只有以下内容可以经 HTTP 读取，其余一律返回 `404 {"error":"not_found"}`：

- 精确文件：`index.html`（`/` 等价于 `/index.html`）、`sounds.js`
- 目录：`css/`、`js/`、`sounds/`、`docs/`（且只允许白名单扩展名：`.html .css .js .json .mp3 .png .jpg .jpeg .webp .gif .svg .ico .txt`）

拒绝：路径穿越（`..`，包括 `%2e%2e` / `%2f` 编码）、隐藏文件（以 `.` 开头，如 `.gitignore`）、空字节、反斜杠、目录本身、符号链接逃出仓库根目录，以及所有后端文件（`server/**`）、`package.json`、`README.md`、`wxapp/**` 等。
静态响应带 `X-Content-Type-Options: nosniff`、`Referrer-Policy: same-origin`、`X-Frame-Options: SAMEORIGIN`；`index.html` 为 `no-cache`，其余资源为 `public, max-age=300`。只接受 `GET` / `HEAD`。

## 4. 会话

- Cookie 名 `sq_session`，值为 32 字节随机 token（base64url）；服务端只存它的 SHA-256 哈希。
- 属性：`HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000`（普通会话 30 天，管理员 8 小时）；当请求经 HTTPS（受信代理 `TRUST_PROXY=1` 且 `x-forwarded-proto: https` 或 TLS socket）时追加 `Secure`。
- **游客会话**：任何没有有效 Cookie 的请求访问 `GET /api/me`（以及 `POST /api/play`）时自动创建一个游客会话并 `Set-Cookie`，无需注册即可玩、可累计历史。
- **登录/注册**：签发新会话（防会话固定），作废旧会话；**如果旧会话是游客，会把游客的游玩记录迁移合并到账号**（`playId` 冲突时保留账号已有记录，游客那份丢弃）。
- **退出登录**：删除当前会话并签发一个全新的游客会话，返回 `{username:null, allowed:[...], history:[]}`。
- 会话过期或被删除后，请求会被当作新游客处理（Cookie 会被替换）。
- 时间判断一律用服务端时间。

## 5. API

所有接口与站点同源：`http://<host>:<port>/api/...`。
`POST` 请求体必须是 JSON 对象，`Content-Type: application/json`（建议显式带上）；响应均为 JSON，`Cache-Control: no-store`。
错误统一为 `{"error":"<code>"}`。

### 5.1 接口一览

| 方法 | 路径 | 请求体 | 成功响应 |
|---|---|---|---|
| GET | `/api/me` | — | `{username, allowed, history}` |
| POST | `/api/register` | `{username, password}` | 与 `/api/me` 同结构（已登录） |
| POST | `/api/login` | `{username, password}` | 与 `/api/me` 同结构（已登录） |
| POST | `/api/logout` | `{}` | 与 `/api/me` 同结构（新游客：`username:null, history:[]`） |
| POST | `/api/play` | `{toyId, playId}` | `{username, allowed, history, recorded}` |
| POST | `/api/access` | `{toyId}` | `{allowed:true, toyId}`；无权 → `403 {"error":"forbidden"}` |

- `username`：`string | null`，游客为 `null`，登录用户为注册时的原大小写用户名。
- `allowed`：当前身份**可访问**的 `toyId` 字符串数组（来自 catalog：`diy` + `index.html` 中所有 `data-toy`，再加上规则里出现过的 toyId），按授权规则实时计算并过滤。
- `history`：`[{toyId, count, lastPlayedAt}]`，`lastPlayedAt` 为 UTC ISO 8601（如 `2026-12-22T10:34:26.868Z`）；按 `lastPlayedAt` 倒序（相同则按 `toyId` 升序）。
- `recorded`（仅 `/api/play`）：本次是否真正新增了一条记录。重复提交同一 `playId` 时为 `false`（幂等，不重复计数）。

### 5.2 字段约束

| 字段 | 约束 | 不符时 |
|---|---|---|
| `username` | 3–32 位，`^[A-Za-z0-9_]{3,32}$`；唯一性**不区分大小写**（注册保留原大小写，登录不区分大小写） | 注册：`400 invalid_username`；登录：`401 invalid_credentials` |
| `password` | 8–128 个字符（不 trim，任意字符，按字符数计） | 注册：`400 invalid_password` |
| `toyId` | `^[A-Za-z0-9_-]{1,64}$` | `400 invalid_toy` |
| `playId` | 标准 UUID（`8-4-4-4-12` 十六进制，大小写均可，内部统一小写） | `400 invalid_play_id` |

`username`/`password` 缺失或不是字符串 → `400 invalid_request`。
密码用 scrypt（N=16384, r=8, p=1，16 字节随机盐，64 字节摘要）存储为 `scrypt$N$r$p$salt$hash`。

### 5.3 `/api/play` 的幂等语义

- 幂等键是「身份 + playId」：同一身份重复提交同一 `playId` → `200`，`recorded:false`，计数不变。
- 同一身份用同一 `playId` 提交**不同** `toyId` → `409 play_id_conflict`，不记录。
- 不同身份（不同游客会话 / 不同账号）可以使用相同 `playId`，互不影响。
- 玩具无权访问 → `403 forbidden`，不记录。
- 只有客户端确认「一次成功交互」后才应该调用 `/api/play`；前端用 `crypto.randomUUID()` 生成 `playId`，网络重试时复用同一个 `playId`。
- 游客身份下产生的记录在登录/注册时随迁移并入账号（迁移后账号里同 `playId` 的再次提交仍然是幂等的）。

### 5.4 `/api/access` 的语义

只校验不记录；当前身份（按 Cookie 解析，未登录/无 Cookie 视为游客）对 `toyId` 无权时返回 `403 {"error":"forbidden"}`。
玩具是否「已知」不影响校验：**无任何规则时默认全部开放**，只有显式规则会关闭。

### 5.5 错误码表

| HTTP | `error` | 触发场景 |
|---|---|---|
| 400 | `invalid_json` | 请求体不是合法 JSON、不是 JSON 对象（含空体、数组、`null`） |
| 400 | `invalid_request` | 字段缺失或类型错误（`username`/`password`）；请求体读取出错 |
| 400 | `invalid_username` | 注册时用户名不满足格式 |
| 400 | `invalid_password` | 注册时密码不满足长度 |
| 400 | `invalid_toy` | `toyId` 缺失/非字符串/不满足格式（`/api/access`、`/api/play`） |
| 400 | `invalid_play_id` | `playId` 不是 UUID |
| 401 | `invalid_credentials` | 登录时用户不存在或密码错误（不区分，避免枚举） |
| 403 | `forbidden` | 该玩具对当前身份未开放 |
| 403 | `cross_origin` | POST 的 `Origin` 与 `Host` 不同源，或 `Sec-Fetch-Site` 为 `cross-site` 等 |
| 404 | `not_found` | 未知 API 路径 / 不在静态白名单的路径 |
| 405 | `method_not_allowed` | 方法不对（如 GET `/api/login`、POST `/api/me`、POST 静态文件） |
| 409 | `username_taken` | 用户名已被占用（不区分大小写） |
| 409 | `play_id_conflict` | 同一身份用同一 `playId` 提交了不同 `toyId` |
| 413 | `payload_too_large` | 请求体超过 16 KB |
| 500 | `internal_error` | 未预期的服务端错误（会打印到服务日志） |

### 5.6 curl 示例

```bash
BASE=http://127.0.0.1:8787

# 1) 游客：拿 Cookie
curl -s -i -c jar.txt $BASE/api/me
# {"username":null,"allowed":["diy",...],"history":[]}

# 2) 记录一次成功交互（UUID 换一个新的；重试时复用同一个）
curl -s -b jar.txt -H 'Content-Type: application/json' \
  -d '{"toyId":"cake","playId":"123e4567-e89b-42d3-a456-426614174000"}' \
  $BASE/api/play

# 3) 注册（游客历史和 Cookie 会自动迁移、切换为账号）
curl -s -b jar.txt -c jar.txt -H 'Content-Type: application/json' \
  -d '{"username":"alice_1","password":"password123"}' $BASE/api/register

# 4) 退出 → 新游客
curl -s -b jar.txt -c jar.txt -H 'Content-Type: application/json' -d '{}' $BASE/api/logout

# 5) 登录
curl -s -b jar.txt -c jar.txt -H 'Content-Type: application/json' \
  -d '{"username":"alice_1","password":"password123"}' $BASE/api/login

# 6) 校验某个玩具是否可访问
curl -s -b jar.txt -H 'Content-Type: application/json' -d '{"toyId":"diy"}' $BASE/api/access
```

> 用 curl/脚本测试时不要带跨站 `Origin` 头；浏览器同源请求会带同源 `Origin` 和 `Sec-Fetch-Site: same-origin`，正常通过。`Sec-Fetch-Site: none`（用户直接打开、非浏览器工具）也允许。

## 6. 按玩具授权（含付费预留）

授权规则存放在 `toy_rules` 表，三层优先级：

```
该用户的单独规则  >  全局规则  >  默认开放
```

- **默认**：没有任何规则 = 全部开放（包括 `diy` 和所有玩具）。
- **全局规则**（对所有人生效，**包括游客**）：CLI `deny <toyId>` 锁定 / `allow <toyId>` 显式开放 / `reset <toyId>` 删除规则。
- **单用户规则**（只对该账号生效，优先于全局规则）：CLI `grant <username> <toyId>` 单独解锁（**即使全局已锁定**，可用于后续购买解锁）、`revoke <username> <toyId>` 单独关闭、`unrule <username> <toyId>` 删除单独规则、`clear-user <username>` 清空该用户所有单独规则。
- 规则每次请求实时读取，**CLI 修改后无需重启服务**。
- 锁定效果：`/api/access` 与 `/api/play` 返回 `403 {"error":"forbidden"}`，`/api/me` 的 `allowed` 不再包含该玩具。前端应在进入玩具前检查 `allowed`（或调用 `/api/access`），被拒时展示提示/付费界面。
- 用户名大小写不敏感：`grant CAROL cake` 与用户 `Carol` 匹配。
- 玩具目录 = `index.html` 里所有 `data-toy` 的值 + `diy` + 规则表里出现过的 toyId。改了 `index.html` 的款式列表服务端会自动感知（按 mtime 缓存刷新）。
- CLI 操作 `grant/revoke/unrule/clear-user` 时要求用户已存在；`deny/allow/reset` 接受合法 toyId（不要求它在当前目录中，便于提前配置）。

### 6.1 CLI 用法

在仓库根目录执行（与服务器共用同一个 `SQUISHY_DB` 库文件；若服务器用了自定义 `SQUISHY_DB`，CLI 也要带上同样的环境变量）：

```bash
# 推荐形式
npm run backend:cli -- deny cake          # 全局锁定 cake（游客与未单独授权的用户都不可玩）
npm run backend:cli -- allow cake         # 全局显式开放
npm run backend:cli -- reset cake         # 删除全局规则，恢复默认开放
npm run backend:cli -- grant alice_1 cake # 给 alice_1 单独解锁 cake（覆盖全局锁定）
npm run backend:cli -- revoke alice_1 cake    # 对 alice_1 单独关闭 cake
npm run backend:cli -- unrule alice_1 cake    # 删除 alice_1 对 cake 的单独规则
npm run backend:cli -- clear-user alice_1     # 删除 alice_1 的全部单独规则
npm run backend:cli -- users              # 列出已注册用户名
npm run backend:cli -- list [username]    # 查看所有玩具的全局/生效/单用户授权状态

# 等价形式（不经过 npm）
sh server/run-node.sh server/cli.mjs <命令> [参数...]
```

示例输出（`list`）：

```
数据库：.../server/data/app.db
用户：alice_1（单独规则优先于全局规则）
玩具    全局      生效      用户单独
diy     默认开放  可访问    -
cake    锁定      可访问    开放
...
```

退出码：成功 0；参数/用户不存在等错误 1（错误信息打到 stderr）。

### 6.2 购买解锁的后续接法

当前没有支付接口，预留方式：

1. 上线前用 `deny <toyId>` 把要收费的款式全局锁定（或按你的定价策略保持开放）。
2. 用户付款成功后（由支付回调或运营人工）调用 `grant <username> <toyId>` 解锁；用户端下次 `GET /api/me` 或 `POST /api/access` 即可看到。
3. 需要定时/自动批量授权时，直接 import `server/db.mjs` 的 `Store` 调 `setRule('user', username.toLowerCase(), toyId, true, now)`，或者给 CLI 增加命令封装到支付 webhook 中即可。

## 7. 数据表

| 表 | 说明 |
|---|---|
| `users(id, username UNIQUE COLLATE NOCASE, pass_hash, created_at)` | 注册用户 |
| `sessions(id, token_hash UNIQUE, kind 'guest'\|'user', user_id, created_at, expires_at)` | 会话；`user_id` 仅 `user` 会话有 |
| `plays(owner_key, play_id, toy_id, created_at, PRIMARY KEY(owner_key, play_id))` | 游玩记录；`owner_key` 为 `user:<id>` 或 `guest:<sessionId>`；按 `player+toyId` 聚合即 history |
| `toy_rules(scope 'global'\|'user', subject, toy_id, allowed 0/1, updated_at, PRIMARY KEY(scope, subject, toy_id))` | 授权规则；`scope='global'` 时 `subject` 为空字符串，`scope='user'` 时 `subject` 为小写用户名 |

迁移说明：游客记录迁移 = 事务内把 `plays` 里的 `owner_key` 从 `guest:<sid>` 搬成 `user:<uid>`（`INSERT OR IGNORE` 去重，再删旧行）。

### 运营管理接口

- `/admin/` 页面及其 JS/CSS 为公开静态资源。所有 `/api/admin/` 接口要求有效管理员会话，未登录 401、普通账号 403。`npm run admin -- grant|revoke 用户名` 仅在受信终端执行。
- `GET /api/admin/overview`：累计、近七日、玩具与最近 50 条网页修改记录；`GET /api/admin/users?q=前缀&page=1`：每页 20；`GET /api/admin/user?username=...`：个人授权和玩具记录。
- `POST /api/admin/rule`：JSON `{username, toyId, allowed}`。username 必填，null 表示全局。allowed 为 true、false 或 null（移除规则）。审计与修改同一事务。仅接受目录中的玩具 ID，游玩和准入接口同样校验目录。
- `GET /api/health` 检查数据库读取，不创建会话。

## 8. 安全说明

- **CSRF**：Token 在 HttpOnly Cookie 里，且所有 POST 校验同源（`Origin` 的 host 必须等于 `Host`；`Sec-Fetch-Site` 只能是 `same-origin` 或 `none`），跨站返回 `403 cross_origin`。登录/注册/退出都会换新 Cookie。
- **XSS**：不返回用户可控的 HTML；所有响应是 JSON 或白名单静态文件的原始流。前端展示用户名时应使用 `textContent`。
- **密码**：scrypt 加盐哈希 + 常量时间比较；登录失败不区分用户不存在/密码错。
- **会话 token**：只存 SHA-256 哈希，库里泄漏 token 无法直接冒用。
- **静态白名单**：见第 3 节，默认拒绝一切未列出的路径（fail-closed）。
- **面向公网前建议**：用 HTTPS 反向代理（Nginx/Caddy）转发到本服务，确保 `x-forwarded-proto: https` 让 Cookie 带 `Secure`；不要把 `server/data/` 放进取反代暴露的根目录；仅在信任且隔离的反代后设置 `TRUST_PROXY=1`。每 IP 每分钟 API 最多 600 次，其中登录和注册合计最多 30 次；同时在途认证最多 16 个，超限返回 429。限流仅进程内有效。不要用 `HOST=0.0.0.0` 直接暴露在不可信网络上。

## 9. 测试

```bash
npm run backend:test
# 等价于：sh server/run-node.sh --test server/test/api.test.mjs
```

测试用独立的临时数据库和随机端口，不碰 `server/data/app.db`，覆盖：

- 静态白名单（允许资源、拒绝后端/隐藏/路径穿越/编码穿越）
- 游客自动会话、Cookie 属性、无效 Cookie 换发
- 注册/登录/退出的字段校验、错误码、大小写不敏感用户名、边界长度
- `/api/play` 幂等、聚合 history、ISO 时间、非法 toyId/playId、`play_id_conflict`
- 游客历史迁移（注册时、登录时）
- 按玩具授权：默认开放、全局锁定对游客与用户生效、单用户 grant/revoke 覆盖、CLI 实时生效、CLI 错误退出
- 同源校验（跨站 Origin / Sec-Fetch-Site）
- 重启后的持久化（用户、历史、规则、旧会话仍有效）

## 10. 前端对接要点

1. 页面与 API 同源（本服务直接托管前端），前端用相对路径 `fetch('/api/...', { credentials: 'same-origin' })` 即可，Cookie 自动带上。
2. 启动时 `GET /api/me` 拿 `allowed` 与 `history`；进入玩具前检查 `allowed.includes(toyId)`，不在其中或 `POST /api/access` 返回 403 时展示拦截/购买提示，不要开始游戏。
3. 一次成功交互（如一次完整的捏/破壳流程完成）后调用 `POST /api/play`，`playId` 用 `crypto.randomUUID()` 生成一次并保存，重试时复用同一个值；成功后用返回的新 `history` 刷新界面（返回的 `history` 已是最新）。
4. 做 DIY 定制时 `toyId` 用 `'diy'`。
5. `POST` 必须带 `Content-Type: application/json`，请求体是 JSON 字符串。
6. 游客不需要登录就能玩；在需要保存/购买/跨设备时提示注册或登录，登录/注册会自动把当前游客历史并入账号。
7. 前端收到 `403 forbidden` 时读 `/api/me` 的 `allowed` 刷新可玩列表；收到 `401 invalid_credentials` 时提示账号或密码错误。

## 11. 已知限制

- 需要 Node ≥ 22.5（推荐 24）运行（默认 PATH 的 v20 不支持 `node:sqlite`，`run-node.sh` 已自动规避）。
- 单进程、单 SQLite 文件，适合小流量与本地/单机部署；多实例水平扩展需要换数据库或共享存储。
- 未实现验证码、找回密码、邮箱验证、多因素认证或分布式限流。
- 未实现支付接口（已预留 `grant/revoke` 和 `toy_rules` 表，见 6.2）。
- 静态资源不支持 Range 请求（当前前端音频内嵌在 `sounds.js` 的 base64 中，不影响使用）。
