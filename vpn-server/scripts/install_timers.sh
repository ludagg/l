#!/usr/bin/env bash
# Installe deux timers systemd (chaque minute) : sync_users et collect_usage. À lancer en root.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
apt-get install -y python3 >/dev/null
command -v grpcurl >/dev/null || { echo "Installez grpcurl (https://github.com/fullstorydev/grpcurl/releases) puis relancez."; exit 1; }
for job in sync_users collect_usage; do
cat > /etc/systemd/system/vpn-$job.service <<EOF
[Unit]
Description=VPN $job
[Service]
Type=oneshot
ExecStart=/usr/bin/python3 $ROOT/scripts/$job.py
EOF
cat > /etc/systemd/system/vpn-$job.timer <<EOF
[Unit]
Description=VPN $job (chaque minute)
[Timer]
OnBootSec=30s
OnUnitActiveSec=60s
[Install]
WantedBy=timers.target
EOF
done
systemctl daemon-reload && systemctl enable --now vpn-sync_users.timer vpn-collect_usage.timer
