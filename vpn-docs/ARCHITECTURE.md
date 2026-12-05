# Architecture : Krypton VPN

```
vpn-app (Expo / React Native, Android)      vpn-backend (Fastify + SQLite)         vpn-server (VPS)
 ├─ UI Krypton (4 écrans + onboarding)        ├─ appareils, secrets HMAC             ├─ sing-box : VLESS Reality :443
 ├─ Api signée HMAC ───────────────────────► ├─ jetons, forfaits, essai             ├─ dnstt-server :53 → SOCKS 127.0.0.1:1080
 ├─ VpnEngine (interface)                    ├─ serveurs + identifiants de tunnel   ├─ sync_users.py  (API → config sing-box)
 │   ├─ MockEngine (web / dev)               ├─ ventes manuelles, revendeurs        └─ collect_usage.py (stats → API)
 │   └─ NativeEngine → modules/vpn-bridge    ├─ /internal : utilisateurs, usage
 │        (VpnService + libbox + dnstt)      └─ /admin, /admin-ui, /reseller
```

## Flux principaux
1. **Premier lancement** : l'app génère un `deviceId`, appelle `POST /mobile/register`, reçoit un `secret` (stocké dans Keystore/SecureStore) puis signe chaque requête (HMAC-SHA256 sur `ts, méthode, url, corps`).
2. **Forfait** : jeton (`/provision/activatePlan`), essai gratuit (`/mobile/trial`) ou **achat manuel par WhatsApp** : l'app ouvre WhatsApp (forfait + ID appareil), vous encaissez puis créditez l'appareil depuis `/admin-ui` ou envoyez un jeton. Les forfaits actifs se **cumulent**.
3. **Trois modes** : Rapide (VLESS Reality direct), Discret (VLESS WebSocket TLS via CloudFront → Caddy → sing-box) et Secours (tunnel DNS). Bascule automatique dans cet ordre si le mode choisi échoue.
3. **Connexion** : `POST /mobile/connect` (forfait actif requis) renvoie `{server, credentials}` ; l'app construit la config sing-box (`singboxConfig.ts`) et la passe au module natif. Les identifiants sont mis en cache pour se reconnecter hors ligne.
4. **Comptage** : seul le serveur VPN fait foi. `collect_usage.py` lit les compteurs par utilisateur et les envoie à `/internal/usage` ; le forfait épuisé retire l'utilisateur de `/internal/singbox-users`, et `sync_users.py` recharge sing-box.
5. **Repli** : si le mode Rapide échoue et que « Secours DNS » est activé, l'app bascule sur le serveur DNSTT.

## Accès à 0 Mo (problème d'amorçage)
Sans tunnel, l'app ne joint pas l'API ; sans API, pas d'identifiants de tunnel. Solution prévue : compte SOCKS `bootstrap` sur le serveur, limité par règle de routage à l'unique domaine de l'API (voir `vpn-server/README.md`). Le module natif doit alors ouvrir un tunnel DNSTT avec ce compte pour l'inscription et l'activation d'un jeton. **Non implémenté côté app** : le module natif sait ouvrir le tunnel DNSTT, mais l'app n'appelle pas encore l'API à travers lui au premier lancement.

## État de l'implémentation
| Élément | État |
|---|---|
| Backend (API, HMAC, jetons, forfaits, ventes manuelles, revendeurs, admin) | écrit, **7 tests passent** |
| App : écrans, i18n FR/EN, onboarding, essai, achat, serveurs, repli, aide, mises à jour | écrite, parcours web vérifié avec le backend local |
| Générateur de config sing-box | écrit, **3 tests passent** |
| Module natif Android | **intégré et compilé** (libbox sing-box 1.14.7 + client dnstt, `ENGINE_AVAILABLE = true`) ; **jamais exécuté sur un téléphone** (voir `vpn-app/modules/vpn-bridge/README.md`) |
| Scripts VPS, sing-box, dnstt, Caddy, timers | écrits, **non testés sur un VPS** ; `sync_users.py` testé hors ligne |
| Paiement | **manuel par WhatsApp** (décision actuelle) ; agrégateur éventuel plus tard |
| Mesure de latence réelle, notifications, iOS | non faits |
