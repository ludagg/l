#!/usr/bin/env bash
# Installe la pile Krypton SANS Docker, pour un serveur partagé ou un petit VPS : API + panneau d'administration + Caddy + sing-box
# (mode Discret derrière Cloudflare). Tout vit dans /opt/krypton ; services systemd préfixés « krypton- ». Ne touche pas aux ports
# 80/443, ni à Docker, ni au pare-feu existant, ni aux paquets du système (seuls python3/curl sont requis).
# Usage (depuis le dépôt cloné) :  bash vpn-server/scripts/install_native.sh cdn.exemple.com
# Retrait :  bash vpn-server/scripts/install_native.sh --remove
set -euo pipefail
BASE=/opt/krypton; PORT=8443; API_PORT=18080; WS_PORT=10000
NODE_MAJOR=22; SB_VER=1.14.7; CADDY_VER=2.10.0
REPO="$(cd "$(dirname "$0")/../.." && pwd)"; SRV="$REPO/vpn-server"
say() { printf '\n== %s\n' "$*"; }
[ "$(id -u)" = 0 ] || { echo "Lancez en root."; exit 1; }

if [ "${1:-}" = "--remove" ]; then
  systemctl disable --now krypton-sync.timer krypton-sync.service krypton-singbox krypton-caddy krypton-api 2>/dev/null || true
  rm -f /etc/systemd/system/krypton-*.service /etc/systemd/system/krypton-*.timer; systemctl daemon-reload
  echo "Services retirés. Les données restent dans $BASE (supprimez-le à la main : rm -rf $BASE ; userdel krypton)."; exit 0
fi

DOMAIN="${1:?Usage : install_native.sh <domaine>   (ex. cdn.exemple.com)}"
[[ "$DOMAIN" =~ ^[a-z0-9.-]+$ ]] || { echo "Domaine invalide."; exit 1; }
case "$(uname -m)" in x86_64) ARCH=amd64; NARCH=x64;; aarch64) ARCH=arm64; NARCH=arm64;; *) echo "Architecture non gérée."; exit 1;; esac
for c in curl python3 tar; do command -v $c >/dev/null || { echo "Il manque : $c (apt-get install -y $c)"; exit 1; }; done

say "Vérifications (rien n'est modifié si l'une échoue)"
busy() { (ss -tln 2>/dev/null || netstat -tln) | awk '{print $4}' | grep -qE "[:.]$1$"; }
if ! systemctl is-active -q krypton-caddy; then busy $PORT && { echo "Le port $PORT est déjà utilisé."; exit 1; }; fi
if ! systemctl is-active -q krypton-api; then for p in $API_PORT $WS_PORT; do busy $p && { echo "Le port local $p est déjà utilisé."; exit 1; }; done; fi
FREE_MB=$(df -Pm /opt 2>/dev/null | awk 'NR==2{print $4}' || echo 0); [ "${FREE_MB:-0}" -ge 1500 ] || { echo "Espace disque insuffisant (${FREE_MB} Mo libres, 1500 nécessaires)."; exit 1; }
echo "ports libres, ${FREE_MB} Mo disponibles"

say "Utilisateur et dossiers"
id krypton >/dev/null 2>&1 || useradd -r -s /usr/sbin/nologin -d $BASE krypton
mkdir -p $BASE/{bin,data,caddy} && chown -R krypton:krypton $BASE/data $BASE/caddy
chown -R krypton:krypton "$SRV/data" 2>/dev/null || true
runuser -u krypton -- test -r "$REPO/vpn-backend/src/index.ts" || { echo "Le dépôt doit être lisible par l'utilisateur krypton : clonez-le dans /opt/krypton/repo (pas dans /root)."; exit 1; }

say "Node.js $NODE_MAJOR (copie privée, le système n'est pas touché)"
if [ ! -x $BASE/node/bin/node ]; then
  V=$(curl -fsSL https://nodejs.org/dist/index.json | python3 -c "import sys,json;print(next(x['version'] for x in json.load(sys.stdin) if x['version'].startswith('v$NODE_MAJOR.')))")
  curl -fsSL -o /tmp/node.tgz "https://nodejs.org/dist/$V/node-$V-linux-$NARCH.tar.gz"
  mkdir -p $BASE/node && tar -xzf /tmp/node.tgz -C $BASE/node --strip-components=1 && rm -f /tmp/node.tgz
fi
export PATH="$BASE/node/bin:$PATH"; node -v

say "Dépendances de l'API"
(cd "$REPO/vpn-backend" && npm ci --no-audit --no-fund --loglevel=error)

say "Caddy $CADDY_VER et sing-box $SB_VER"
if [ ! -x $BASE/bin/caddy ]; then
  curl -fsSL -o /tmp/caddy.tgz "https://github.com/caddyserver/caddy/releases/download/v$CADDY_VER/caddy_${CADDY_VER}_linux_$ARCH.tar.gz"
  tar -xzf /tmp/caddy.tgz -C $BASE/bin caddy && rm -f /tmp/caddy.tgz
fi
if [ ! -x $BASE/bin/sing-box ]; then
  curl -fsSL -o /tmp/sb.tgz "https://github.com/SagerNet/sing-box/releases/download/v$SB_VER/sing-box-$SB_VER-linux-$ARCH.tar.gz"
  tar -xzf /tmp/sb.tgz -C $BASE/bin --strip-components=1 "sing-box-$SB_VER-linux-$ARCH/sing-box" && rm -f /tmp/sb.tgz
fi
$BASE/bin/caddy version | head -1; $BASE/bin/sing-box version | head -1

say "Secrets et configuration"
if [ ! -f $BASE/secrets.env ]; then
  { echo "ADMIN_KEY=$(head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 32)"; echo "INTERNAL_KEY=$(head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 32)"
    echo "BOOTSTRAP_PASSWORD=$(head -c 24 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 24)"; } > $BASE/secrets.env
  chmod 600 $BASE/secrets.env
fi
set -a; . $BASE/secrets.env; set +a
PUBIP=$(curl -4 -fsS -m 8 https://ifconfig.co 2>/dev/null || true)
cat > $BASE/api.env <<ENV
ADMIN_KEY=$ADMIN_KEY
INTERNAL_KEY=$INTERNAL_KEY
DB_PATH=$BASE/data/vpn.db
PORT=$API_PORT
HOST=127.0.0.1
TRUST_PROXY=1
TUNNEL_IPS=$PUBIP
TRIAL_GB=1
TRIAL_HOURS=24
ENV
chmod 640 $BASE/api.env; chown root:krypton $BASE/api.env
cat > "$SRV/.env" <<ENV
API_DOMAIN=$DOMAIN
INTERNAL_KEY=$INTERNAL_KEY
BOOTSTRAP_PASSWORD=$BOOTSTRAP_PASSWORD
INTERNAL_URL=http://127.0.0.1:$API_PORT
CDN_ONLY=1
NO_STATS=1
WS_LISTEN=127.0.0.1
RELOAD_CMD=systemctl reload krypton-singbox
ENV
chmod 600 "$SRV/.env"
mkdir -p "$SRV/sing-box" "$SRV/data"; chown -R krypton:krypton "$SRV/data"

say "Plages d'adresses Cloudflare (pour connaître la vraie IP des clients)"
CF=$( (curl -fsS -m 15 https://www.cloudflare.com/ips-v4; echo; curl -fsS -m 15 https://www.cloudflare.com/ips-v6) | grep -E '^[0-9a-fA-F:.]+/[0-9]+$' | tr '\n' ' ')
[ -n "$CF" ] || { echo "Impossible de lire les plages Cloudflare."; exit 1; }
cat > $BASE/Caddyfile <<CADDY
{
	auto_https disable_redirects
	admin off
	https_port $PORT
	servers {
		trusted_proxies static $CF
		client_ip_headers CF-Connecting-IP
	}
}
https://$DOMAIN:$PORT {
	tls internal
	encode zstd gzip
	@ws path /ws
	reverse_proxy @ws 127.0.0.1:$WS_PORT
	reverse_proxy 127.0.0.1:$API_PORT {
		header_up X-Forwarded-For {client_ip}
	}
}
CADDY
$BASE/bin/caddy validate --config $BASE/Caddyfile --adapter caddyfile >/dev/null 2>&1 && echo "Caddyfile valide"

say "Services systemd"
cat > /etc/systemd/system/krypton-api.service <<UNIT
[Unit]
Description=Krypton API
After=network-online.target
[Service]
User=krypton
WorkingDirectory=$REPO/vpn-backend
EnvironmentFile=$BASE/api.env
Environment=PATH=$BASE/node/bin:/usr/bin:/bin
ExecStart=$BASE/node/bin/node node_modules/tsx/dist/cli.mjs src/index.ts
Restart=always
MemoryMax=350M
NoNewPrivileges=true
[Install]
WantedBy=multi-user.target
UNIT
cat > /etc/systemd/system/krypton-caddy.service <<UNIT
[Unit]
Description=Krypton Caddy (HTTPS :$PORT)
After=network-online.target
[Service]
User=krypton
Environment=XDG_DATA_HOME=$BASE/caddy XDG_CONFIG_HOME=$BASE/caddy
ExecStart=$BASE/bin/caddy run --config $BASE/Caddyfile --adapter caddyfile
Restart=always
MemoryMax=150M
NoNewPrivileges=true
[Install]
WantedBy=multi-user.target
UNIT
cat > /etc/systemd/system/krypton-singbox.service <<UNIT
[Unit]
Description=Krypton sing-box (WebSocket local)
After=network-online.target
[Service]
User=krypton
ExecStart=$BASE/bin/sing-box run -c $SRV/sing-box/config.json
ExecReload=/bin/kill -HUP \$MAINPID
Restart=always
MemoryMax=250M
NoNewPrivileges=true
[Install]
WantedBy=multi-user.target
UNIT
cat > /etc/systemd/system/krypton-sync.service <<UNIT
[Unit]
Description=Krypton : synchronise les utilisateurs sing-box
[Service]
Type=oneshot
ExecStart=/usr/bin/python3 $SRV/scripts/sync_users.py
UNIT
cat > /etc/systemd/system/krypton-sync.timer <<UNIT
[Unit]
Description=Krypton sync (toutes les 10 s)
[Timer]
OnBootSec=20s
OnUnitActiveSec=10s
AccuracySec=1s
[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload
systemctl enable --now krypton-api krypton-caddy

say "Attente de l'API"
for i in $(seq 1 30); do curl -fsS -m 2 http://127.0.0.1:$API_PORT/health >/dev/null 2>&1 && break; sleep 1; done
curl -fsS -m 3 http://127.0.0.1:$API_PORT/health >/dev/null || { echo "L'API ne répond pas : journalctl -u krypton-api -n 40"; exit 1; }

say "Configuration du mode Discret et des forfaits"
A=(-H "Authorization: Bearer $ADMIN_KEY" -H 'content-type: application/json')
curl -fsS "${A[@]}" -d "{\"cdnFirst\":true,\"operators\":[],\"discret\":{\"host\":\"$DOMAIN\",\"port\":$PORT,\"sni\":\"$DOMAIN\",\"ws_host\":\"$DOMAIN\",\"path\":\"/ws\"}}" http://127.0.0.1:$API_PORT/admin/network >/dev/null
curl -fsS "${A[@]}" -d '{"id":"p5","name":"5 Go","gb":5,"days":30,"price":1500}' http://127.0.0.1:$API_PORT/admin/plans >/dev/null
curl -fsS "${A[@]}" -d '{"id":"p20","name":"20 Go","gb":20,"days":30,"price":4500,"devices":2}' http://127.0.0.1:$API_PORT/admin/plans >/dev/null
python3 "$SRV/scripts/sync_users.py" || true
chown -R krypton:krypton "$SRV/sing-box" "$SRV/data"; chmod 644 "$SRV/sing-box/config.json"
systemctl enable --now krypton-singbox krypton-sync.timer; sleep 2

say "Contrôles"
ok() { printf '  %-34s %s\n' "$1" "$2"; }
for s in krypton-api krypton-caddy krypton-singbox; do ok "$s" "$(systemctl is-active $s)"; done
c() { curl --noproxy '*' -sk -m 6 --resolve "$DOMAIN:$PORT:127.0.0.1" "$@"; }
ok "API via Caddy (attendu 200)" "$(c -o /dev/null -w '%{http_code}' https://$DOMAIN:$PORT/health)"
ok "Panneau admin (attendu 200)" "$(c -o /dev/null -w '%{http_code}' https://$DOMAIN:$PORT/admin-ui)"
ok "WebSocket /ws (attendu 400)" "$(c -o /dev/null -w '%{http_code}' https://$DOMAIN:$PORT/ws)"
if command -v ufw >/dev/null && ufw status 2>/dev/null | grep -q "Status: active"; then ufw allow $PORT/tcp >/dev/null && echo "  ufw : port $PORT ouvert"; fi

cat <<DONE

================ TERMINÉ ================
Panneau d'administration : https://$DOMAIN:$PORT/admin-ui   (via Cloudflare)
Clé d'administration     : $ADMIN_KEY      (aussi dans $BASE/secrets.env, lisible par root seulement)
API de l'app             : https://$DOMAIN:$PORT
Journaux                 : journalctl -u krypton-api -u krypton-caddy -u krypton-singbox -f
Limite de ce montage     : sing-box officiel = pas de comptage de la consommation (NO_STATS) ; l'essai et les forfaits fonctionnent.
Retrait                  : bash $SRV/scripts/install_native.sh --remove
DONE
