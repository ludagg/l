#!/usr/bin/env bash
# TEST du mode « Discret » sur un serveur DÉJÀ utilisé par autre chose : n'installe que sing-box (≈30 Mo), sur le port 8443.
# Ne touche ni à Docker, ni au pare-feu existant, ni aux ports 80/443, ni au système (aucune mise à jour).
# Retrait complet :  systemctl disable --now krypton-test; rm -rf /opt/krypton-test /etc/systemd/system/krypton-test.service
set -euo pipefail
HOST="${1:-cdn.ourtalents.app}"; PORT=8443; VER=1.14.7; DIR=/opt/krypton-test
[ "$(id -u)" = 0 ] || { echo "Lancez en root."; exit 1; }
case "$(uname -m)" in x86_64) ARCH=amd64;; aarch64) ARCH=arm64;; *) echo "architecture non gérée"; exit 1;; esac
if [ ! -f "$DIR/config.json" ] && ss -tln | awk '{print $4}' | grep -qE "[:.]$PORT$"; then echo "Le port $PORT est déjà utilisé : arrêt (rien n'a été modifié)."; exit 1; fi
command -v openssl >/dev/null && command -v curl >/dev/null || { echo "Il faut openssl et curl (apt-get install -y openssl curl)."; exit 1; }
mkdir -p "$DIR"; cd "$DIR"
if [ ! -x sing-box ]; then
  echo "== Téléchargement de sing-box $VER"
  curl -fsSL -o sb.tgz "https://github.com/SagerNet/sing-box/releases/download/v$VER/sing-box-$VER-linux-$ARCH.tar.gz"
  tar -xzf sb.tgz --strip-components=1 "sing-box-$VER-linux-$ARCH/sing-box" && rm -f sb.tgz
fi
[ -f key.pem ] || openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -days 3650 -subj "/CN=$HOST" -keyout key.pem -out cert.pem 2>/dev/null
[ -f uuid ] || cat /proc/sys/kernel/random/uuid > uuid
UUID=$(cat uuid)
cat > config.json <<JSON
{ "log": { "level": "warn" },
  "inbounds": [ { "type": "vless", "tag": "ws-in", "listen": "::", "listen_port": $PORT, "users": [ { "uuid": "$UUID" } ],
    "tls": { "enabled": true, "server_name": "$HOST", "certificate_path": "$DIR/cert.pem", "key_path": "$DIR/key.pem" },
    "transport": { "type": "ws", "path": "/ws" } } ],
  "outbounds": [ { "type": "direct", "tag": "direct" } ] }
JSON
chmod 600 key.pem uuid config.json
./sing-box check -c config.json
cat > /etc/systemd/system/krypton-test.service <<UNIT
[Unit]
Description=Krypton test Discret
After=network-online.target
[Service]
ExecStart=$DIR/sing-box run -c $DIR/config.json
Restart=on-failure
MemoryMax=300M
NoNewPrivileges=true
[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload && systemctl enable --now krypton-test
sleep 2; systemctl is-active krypton-test
if command -v ufw >/dev/null && ufw status | grep -q "Status: active"; then ufw allow $PORT/tcp; fi
echo; echo "== Test local (doit afficher 400 ou 426 : le serveur répond)"
curl -sk -m 8 -o /dev/null -w "%{http_code}\n" "https://127.0.0.1:$PORT/ws" -H "Host: $HOST" || echo "pas de réponse"
echo; echo "== Liens à importer dans l'application de test (v2rayNG, NekoBox, Hiddify…)"
echo "1) normal  : vless://$UUID@$HOST:$PORT?type=ws&security=tls&sni=$HOST&host=$HOST&path=%2Fws&allowInsecure=0#krypton-normal"
echo "2) camouflé: vless://$UUID@$HOST:$PORT?type=ws&security=tls&sni=BUG_HOST&host=$HOST&path=%2Fws#krypton-camoufle   (remplacez BUG_HOST)"
