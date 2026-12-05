# vpn-server : infrastructure de Krypton VPN (VPS)

> **Non testé de bout en bout** : ces scripts ont été écrits sans accès à un VPS. Lisez-les avant de les lancer en root,
> et validez chaque étape sur un VPS jetable. Les points à vérifier sont marqués « VÉRIFIER ».

## Vue d'ensemble
```
Téléphone ──443/TCP (VLESS Reality)──► sing-box ──► Internet            (mode Rapide)
Téléphone ──443/TCP (WebSocket TLS)──► CloudFront ──8443──► Caddy ──► sing-box :10000 ──► Internet   (mode Discret)
Téléphone ──53/UDP (DNS) ──► dnstt-server ──► sing-box SOCKS 127.0.0.1:1080 ──► Internet   (mode Secours)
Téléphone ──HTTPS──► Caddy ──► API (vpn-backend)
sync_users.py  : API → /internal/singbox-users → config sing-box → rechargement (chaque minute)
collect_usage.py : sing-box (stats par utilisateur) → API /internal/usage (chaque minute)
```
Chaque appareil a son propre identifiant (`name`, `uuid`, `password`) : sing-box authentifie **et compte** par utilisateur.
Quand le forfait est épuisé, l'API retire l'utilisateur de la liste et le prochain `sync_users.py` le coupe.

## Prérequis
- VPS Ubuntu 24.04, accès root par clé SSH. Ports ouverts : TCP 22 (ou votre port SSH), 80, 443 ; **UDP 53**.
- Deux noms de domaine :
  - `api.exemple.com` (A → IP du VPS) pour l'API ;
  - un domaine de tunnel `t.exemple.com` dont l'enregistrement **NS** pointe vers `ns.exemple.com`, lui-même un enregistrement **A** vers l'IP du VPS (DNSTT).

## Installation
```bash
git clone <ce dépôt> && cd vpn-server
cp .env.example .env && $EDITOR .env      # domaines + secrets
sudo ./scripts/bootstrap_new_vps.sh       # durcissement, Docker, pare-feu, port 53, dnstt
docker compose up -d --build              # API + Caddy + sing-box
sudo ./scripts/install_timers.sh          # sync_users + collect_usage chaque minute
```
Puis, sur l'API, déclarer les serveurs avec les valeurs affichées par le bootstrap
(`public_key` Reality, `short_id`, `sni` ; `domain` et `public_key` DNSTT) : voir `vpn-backend/README.md`.

## Mode Discret : CloudFront devant le VPS
Le trafic ressemble à du HTTPS vers Amazon. Le VPS n'est jamais contacté directement par le téléphone.
1. DNS : `origin.exemple.com` (A → IP du VPS), **nuage gris** si le DNS est chez Cloudflare. Renseigner `ORIGIN_DOMAIN` dans `.env`.
2. Caddy obtient le certificat de l'origine et relaie `/ws` vers sing-box (port 10000, fermé à Internet, ouvert seulement à Docker).
3. AWS CloudFront → *Create distribution* :
   - Origin domain `origin.exemple.com`, protocole **HTTPS only**, **HTTPS port 8443** ;
   - Viewer protocol policy **HTTP and HTTPS** ; méthodes autorisées : toutes ;
   - Cache policy **CachingDisabled**, Origin request policy **AllViewer** ; pas de WAF.
4. Test du handshake : `curl -i -N -H "Connection: Upgrade" -H "Upgrade: websocket" -H "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==" -H "Sec-WebSocket-Version: 13" https://dxxxx.cloudfront.net/ws` doit répondre `101` (ou `400` de sing-box faute de vrai client : l'important est de ne pas avoir 301/403/502).
5. Déclarer le serveur dans l'API : `protocol: "vless-ws"`, `host: "dxxxx.cloudfront.net"`, `port: 443`, `params: {"path": "/ws"}`.
Limites : derrière CloudFront, le serveur ne voit plus l'IP réelle des clients. Et l'app qui appelle l'API *à travers* le tunnel (tous modes) sort avec l'IP du VPS. Renseignez `TUNNEL_IPS` (IP publique du VPS) : l'API remplace alors les limites par IP par des limites par appareil (voir `vpn-backend/README.md`).

## Accès à 0 Mo : l'utilisateur « bootstrap »
À 0 Mo, l'app ne peut pas joindre l'API (inscription, jetons) sans tunnel, et le tunnel exige des identifiants obtenus auprès de l'API.
Le gabarit sing-box contient donc un utilisateur SOCKS `bootstrap` (mot de passe public, embarqué dans l'app) dont la
**seule destination autorisée est l'API** (règle de routage ; tout le reste est rejeté). L'app s'inscrit par ce canal puis
récupère ses identifiants personnels. Ce compte ne donne aucun accès à Internet.

## Points à vérifier
- **VÉRIFIER** : les binaires officiels de sing-box ne sont pas forcément compilés avec `with_v2ray_api` (statistiques par utilisateur).
  Le `Dockerfile` de `sing-box/` le compile depuis les sources avec cette option.
- **VÉRIFIER** : le débit DNSTT est très faible (quelques dizaines de Ko/s) ; c'est un secours, pas un mode principal.
- **VÉRIFIER** : choix du SNI Reality (`REALITY_SNI`). Il doit être un site TLS 1.3 joignable ; l'opérateur peut contrôler la cohérence SNI/IP.
