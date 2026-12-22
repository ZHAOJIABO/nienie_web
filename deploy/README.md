# 单机 Web 部署

在项目根目录使用 Linux Docker Engine、BuildKit 和 Docker Compose v2+。下列命令由运维人员执行。需要支持独立网络命名空间的 `net.ipv4.ip_unprivileged_port_start`；Caddy 不需要 root 或额外 capability。前后端共用一个域名，Caddy 直连公网；只向公网开放 TCP 80/443，UDP 443 可选。不要映射 8787，不要将其他不可信容器加入 backend 网络。`TRUST_PROXY=1` 仅适用于这一层可信代理；若增加 CDN/LB，先配置可信地址和真实客户端 IP 链路。应用在内部网络，无外网出口；日后接入第三方支付等再规划受控出口。

## 上线

1. 将域名 A 记录指向服务器，仅在 IPv6 可达时配置 AAAA。确保防火墙和 NAT 允许 ACME 验证与访问。`DOMAIN` 只填受信任的主机名，不带协议、端口、路径或空格。以下每个 shell 都要重新导出变量，保持同一项目名和卷。
2. 确认源码包含 `admin/`、`server/admin-cli.mjs`，服务端支持 `TRUST_PROXY=1`、匿名 `GET /api/health`（SQLite 可用时返回 2xx，失败返回 503，不创建游客、不暴露敏感信息）。`admin/` 静态文件不是权限边界，所有管理 API 必须由服务器逐请求鉴权。使用已更新且经测试的镜像，生产可按 digest 固定版本。
3. 首次部署先只启动 app，在开放公网前完成管理员初始化。下面的命令分阶段执行：

```sh
export DOMAIN=play.example.com
docker compose config -q
docker compose build --pull
docker compose up -d --wait app
```

**管理员授权**：选择本人控制、已注册的账号。若尚未注册，可在 Caddy 未开启时通过可信本机操作或私有注册流程创建，切勿预先公开管理员用户名让人抢注。核验该账号的实际归属（本人在全新会话用密码登录成功、比对可信注册记录和用户 ID），不能仅凭用户名、大小写或显示名认定身份；同名已占用或归属不清时停止授权，另用不可猜测的新账号。不要把密码写进命令行或日志。将下方 `verified_username` 换成实际确认的用户名：

```sh
docker compose exec -T app node server/admin-cli.mjs grant verified_username
docker compose up -d --wait
docker compose ps
curl -fsS "https://$DOMAIN/api/health"
docker compose logs --tail=100 caddy app
```

Caddy 自动签发续期证书，首次申请需要时间。验证匿名和普通用户不能访问管理 API、管理员能访问，检查登录 Cookie 的 Secure/HttpOnly 与限流。健康检查继承自 Dockerfile；`depends_on` 只处理启动顺序，运行时 unhealthy 不自动重启，另设外部监控。配置打包进镜像，变更后重建。持久卷 sqlite、caddy_data、caddy_config 由 Compose 创建，空卷继承镜像目录权限；已有卷需核对 UID/GID 分别为 1000:1000、10001:10001、10001:10001。不要 `down -v` 或清理这些卷。

## SQLite 在线备份

应用保持运行。使用 Node 24 SQLite Online Backup API 生成一致性快照，包含 WAL 已提交内容；不要直接复制活动的 app.db 或拆分复制 WAL/SHM。确保卷至少有一份额外完整数据库及 WAL 增长空间，宿主机备份目录在仓库外。使用 Bash、非 TTY 和二进制重定向，错误输出不得并入备份。仅当下列整段成功、校验文件生成后才视为可恢复：

```bash
set -euo pipefail
umask 077
mkdir -p "$HOME/squishy-backups"
snap=$(mktemp "$HOME/squishy-backups/$(date -u +%Y%m%dT%H%M%SZ)-XXXXXX")
docker compose exec -T app node deploy/sqlite.mjs backup > "$snap"
docker compose exec -T app node deploy/sqlite.mjs verify < "$snap"
sha256sum "$snap" > "$snap.sha256"
printf 'Verified: %s\n' "$snap"
```

建议按 RPO 每小时或每天自动备份、限制并发、失败告警，异机加密存储，保留 7 日/4 周/6 月，定期在隔离卷演练恢复。备份含用户与会话信息；摘要用于检测传输损坏，不能代替可信签名。证书卷及部署配置另行安全备份。

## 停机恢复

优先在新主机或隔离卷试恢复。原地回滚会覆盖快照后的所有变更：先停入口和 app，禁止其他进程访问卷，另存当前库作回退。先验证来源和完整性，再由 SQLite 备份 API 反向写回并校验，避免手工清除 WAL。以下命令针对现有可读数据库；全新空卷跳过旧库回退备份步骤。旧库损坏时先做完整卷快照，使用新空卷恢复。失败时保持停机排查，不强制启动。

```bash
set -euo pipefail
umask 077
snap=/absolute/path/to/verified-snapshot
test "$(awk 'NR==1 {print $1}' "$snap.sha256")" = "$(sha256sum "$snap" | awk '{print $1}')"
docker compose run --rm -T --no-deps app node deploy/sqlite.mjs verify < "$snap"
docker compose stop caddy app
rollback=$(mktemp "$HOME/squishy-backups/pre-restore-XXXXXX")
docker compose run --rm -T --no-deps app node deploy/sqlite.mjs backup > "$rollback"
sha256sum "$rollback" > "$rollback.sha256"
docker compose run --rm -T --no-deps app node deploy/sqlite.mjs restore --app-stopped < "$snap"
docker compose up -d --wait app
# 先核对用户、管理员权限、授权、历史；必要时吊销回滚后可能复活的会话，再放行入口。
docker compose up -d --wait caddy
curl -fsS "https://$DOMAIN/api/health"
```

摘要记录原绝对路径，异机恢复时应比对可信摘要与实际目标文件的 SHA-256。上线升级前备份并记录镜像版本，数据库迁移需有回滚脚本或匹配的旧镜像和快照。

## 扩容

只运行一个 app，使用本机 SSD 持久卷，禁止多副本共享 SQLite 或 NFS。监控磁盘、WAL 大小、锁等待、请求延迟、登录限流和备份时长。先升配 CPU/内存/SSD、将公共静态资源分流 CDN（不缓存账号、管理和 API），再考虑迁移 PostgreSQL、共享会话与限流、幂等写入，完成迁移校验后才增加应用副本。单机不提供高可用。
