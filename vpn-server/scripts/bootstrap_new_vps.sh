#!/usr/bin/env bash
# Prépare un VPS Ubuntu 24.04 neuf (root) : mises à jour, pare-feu, Docker, port 53 libéré, dnstt, clés Reality.
# NON TESTÉ : lisez-le avant de l'exécuter.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
[ -f "$ROOT/.env" ] || { echo "Créez $ROOT/.env (voir .env.example)"; exit 1; }
set -a; . "$ROOT/.env"; set +a
mkdir -p "$ROOT/data"

echo "== Mises à jour et paquets"
export DEBIAN_FRONTEND=noninteractive
apt-get update -y && apt-get upgrade -y
apt-get install -y ufw curl ca-certificates docker.io docker-compose-v2 golang-go python3 unattended-upgrades fail2ban openssl

echo "== Pare-feu (ne coupez pas votre propre SSH : adaptez le port si besoin)"
SSH_PORT=$(ss -tlnp | awk '/sshd/ {split($4,a,":"); print a[length(a)]; exit}'); SSH_PORT=${SSH_PORT:-22}
ufw default deny incoming; ufw default allow outgoing
ufw allow "$SSH_PORT"/tcp; ufw allow 80/tcp; ufw allow 443/tcp; ufw allow 8443/tcp; ufw allow 53/udp
ufw allow from 172.16.0.0/12 to any port 10000 proto tcp   # Caddy (Docker) -> sing-box WebSocket ; 10000 reste fermé à Internet
ufw --force enable

echo "== Libération du port 53 (systemd-resolved)"
mkdir -p /etc/systemd/resolved.conf.d
printf '[Resolve]\nDNSStubListener=no\n' > /etc/systemd/resolved.conf.d/no-stub.conf
systemctl restart systemd-resolved
ln -sf /run/systemd/resolve/resolv.conf /etc/resolv.conf

echo "== Réglages réseau (BBR)"
printf 'net.core.default_qdisc=fq\nnet.ipv4.tcp_congestion_control=bbr\n' > /etc/sysctl.d/99-bbr.conf && sysctl --system >/dev/null

echo "== Clés Reality (sing-box)"
if [ ! -f "$ROOT/data/reality.json" ]; then
  docker build -q -t vpn-singbox-tmp "$ROOT/sing-box" >/dev/null
  KEYS=$(docker run --rm vpn-singbox-tmp generate reality-keypair)
  PRIV=$(echo "$KEYS" | awk '/PrivateKey/ {print $2}'); PUB=$(echo "$KEYS" | awk '/PublicKey/ {print $2}'); SID=$(openssl rand -hex 8)
  printf '{"private_key":"%s","public_key":"%s","short_id":"%s"}\n' "$PRIV" "$PUB" "$SID" > "$ROOT/data/reality.json"; chmod 600 "$ROOT/data/reality.json"
fi

echo "== dnstt-server"
export GOBIN=/usr/local/bin; go install www.bamsoftware.com/git/dnstt.git/dnstt-server@v1.20260501.0
if [ ! -f "$ROOT/data/dnstt.key" ]; then dnstt-server -gen-key -privkey-file "$ROOT/data/dnstt.key" -pubkey-file "$ROOT/data/dnstt.pub"; chmod 600 "$ROOT/data/dnstt.key"; fi
cat > /etc/systemd/system/dnstt.service <<EOF
[Unit]
Description=dnstt server
After=network-online.target
[Service]
ExecStart=/usr/local/bin/dnstt-server -udp :53 -privkey-file $ROOT/data/dnstt.key $TUNNEL_DOMAIN 127.0.0.1:1080
Restart=always
[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload && systemctl enable --now dnstt

echo
echo "================ À déclarer dans l'API (POST /admin/servers) ================"
echo "Reality : public_key=$(python3 -c "import json;print(json.load(open('$ROOT/data/reality.json'))['public_key'])")  short_id=$(python3 -c "import json;print(json.load(open('$ROOT/data/reality.json'))['short_id'])")  sni=$REALITY_SNI"
echo "DNSTT   : domain=$TUNNEL_DOMAIN  public_key=$(cat "$ROOT/data/dnstt.pub")"
echo "DNS     : A  ns.<votre-domaine> -> IP de ce VPS ;  NS  $TUNNEL_DOMAIN -> ns.<votre-domaine>"
