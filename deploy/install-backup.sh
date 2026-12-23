#!/usr/bin/env bash
# Install systemd timer for daily host-side SQLite backups of the Aliyun nienie-web container.
# Run on the host as root from the project directory (/opt/nienie_web).
set -euo pipefail

if [ "$(id -u)" -ne 0 ]; then
  echo "Run as root" >&2
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
BACKUP_SCRIPT="${SCRIPT_DIR}/nienie-backup.py"
if [ ! -f "$BACKUP_SCRIPT" ]; then
  echo "Missing ${BACKUP_SCRIPT}" >&2
  exit 1
fi

chmod 0700 "$BACKUP_SCRIPT"
mkdir -p /opt/nienie-backups
chmod 0700 /opt/nienie-backups

cat > /etc/systemd/system/nienie-backup.service <<EOF
[Unit]
Description=Daily verified SQLite online backup for nienie-web
After=docker.service
Requires=docker.service

[Service]
Type=oneshot
User=root
Group=root
UMask=0077
ExecStart=/usr/bin/python3 ${BACKUP_SCRIPT}
EOF

cat > /etc/systemd/system/nienie-backup.timer <<'EOF'
[Unit]
Description=Run nienie-web SQLite backup daily at 03:15 Asia/Shanghai

[Timer]
OnCalendar=*-*-* 03:15:00 Asia/Shanghai
Persistent=true
RandomizedDelaySec=120

[Install]
WantedBy=timers.target
EOF

systemctl daemon-reload
systemctl enable --now nienie-backup.timer
systemctl status --no-pager nienie-backup.timer
echo "Installed nienie-backup.timer (03:15 Asia/Shanghai). Run manual check: python3 ${BACKUP_SCRIPT}"
