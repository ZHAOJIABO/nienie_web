# 阿里云单机每日 SQLite 在线备份运维文档

适用环境：宿主机部署目录 `/opt/nienie_web`，运行中的容器名 `nienie-web`，容器内数据库路径 `/data/app.db`，通过 `deploy/sqlite.mjs` 使用 Node 24 原生 SQLite Online Backup API 导出一致性快照。

## 一、备份内容与策略

- **备份脚本**：`deploy/nienie-backup.py`（仅在宿主机以 `root` 运行）
- **备份目录**：`/opt/nienie-backups`（自动创建并校验 `0700` 权限，仅 root 可访问）
- **备份机制**：
  1. 对 `/opt/nienie-backups/.lock` 加非阻塞文件锁，避免并发重入；
  2. 在临时目录 `.pending-*` 中执行 `docker exec -i nienie-web node /app/deploy/sqlite.mjs backup` 导出完整一致性快照（包含 WAL 已提交数据）；
  3. 回传给 `docker exec -i nienie-web node /app/deploy/sqlite.mjs verify` 校验 `PRAGMA integrity_check`、`PRAGMA foreign_key_check` 以及核心业务表可读；
  4. 计算并落盘 `SHA256SUMS`，`fsync` 后原子重命名为 `nienie-YYYYMMDDTHHMMSSffffffZ`；
  5. 仅在本次备份验证成功后，保留最近 **14 个**完整快照，自动清理更旧目录。
- **定时调度**：`deploy/install-backup.sh` 安装 `nienie-backup.service` 与 `nienie-backup.timer`，每天北京时间 `03:15`（`Asia/Shanghai`）自动执行，`Persistent=true`（关机错过会在开机后补跑）。

## 二、首次启用与验证

在服务器以 `root` 执行：

```bash
cd /opt/nienie_web

# 1. 手动执行首次备份并核对输出
python3 deploy/nienie-backup.py

# 2. 检查生成的快照与校验和
ls -la /opt/nienie-backups
LATEST=$(ls -1d /opt/nienie-backups/nienie-* | sort | tail -n 1)
(cd "$LATEST" && sha256sum -c SHA256SUMS)

# 3. 安装并启用每日 03:15 定时任务
bash deploy/install-backup.sh

# 4. 查看下次触发时间与服务日志
systemctl list-timers nienie-backup.timer
journalctl -u nienie-backup.service -n 20 --no-pager
```

## 三、手动恢复演练（先停服务再恢复）

原地恢复会覆盖快照时间之后的写入，建议先在测试目录核验：

```bash
set -euo pipefail
SNAP="/opt/nienie-backups/nienie-YYYYMMDDTHHMMSSffffffZ/app.db"

# 1. 校验 SHA256 与 SQLite 完整性
(cd "$(dirname "$SNAP")" && sha256sum -c SHA256SUMS)
docker exec -i nienie-web node /app/deploy/sqlite.mjs verify < "$SNAP"

# 2. 如需正式恢复，先停止业务容器，防止写冲突
docker stop nienie-web
# 用与生产同镜像、挂同一数据卷的临时容器执行 restore --app-stopped：
# docker run --rm -i -v <你的数据卷>:/data -e SQUISHY_DB=/data/app.db <镜像名> \
#   node /app/deploy/sqlite.mjs restore --app-stopped < "$SNAP"
# 完成后再启动 nienie-web 并检查 /api/health
```

## 四、异机留存建议

本机备份用于防范误操作、升级异常与数据库损坏；建议定期用 `rsync` 或对象存储（阿里云 OSS / 异地机器）同步 `/opt/nienie-backups/`（备份含用户和会话数据，异机存储请加密并限制访问权限）。
