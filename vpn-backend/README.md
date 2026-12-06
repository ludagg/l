# vpn-backend : API de Krypton VPN

API des forfaits et des jetons (Fastify + SQLite natif de Node 22, aucune dépendance native).

## Lancer
```bash
npm install
cp .env.example .env   # renseigner ADMIN_KEY (openssl rand -hex 32)
export $(grep -v '^#' .env | xargs) && npm start
npm test
```

## API mobile (requêtes signées, sauf `register` et `version`)
Chaque requête porte `x-device`, `x-ts` (ms) et `x-sig` = HMAC-SHA256(secret, `ts\nMETHOD\nurl\ncorps`). Le secret est émis une seule fois par `POST /mobile/register`.

| Route | Rôle |
|---|---|
| `POST /mobile/register` `{deviceId}` | enregistre l'appareil, renvoie `{secret}` |
| `GET /mobile/version?v=` | `{latest,min,forceUpdate,updateAvailable,downloadUrl}` |
| `GET /mobile/access-state` | `{active,totalBytes,usedBytes,expiresAt}` |
| `POST /provision/activatePlan` `{token}` | active un jeton (cumule quota et durée) |
| `POST /mobile/trial` | essai gratuit (1 par appareil, 3 par IP et par jour) |
| `GET /mobile/servers` | serveurs actifs |
| `GET /mobile/plans` | forfaits en vente + `whatsapp` (numéro de vente) |
| `POST /mobile/connect` `{serverId}` | identifiants de tunnel de l'appareil (forfait actif requis, sinon 402) |
| `POST /mobile/vpn/traffic` | trafic déclaré (affichage seulement, n'écrit rien) |

## Intégration serveur VPN (`Authorization: Bearer $INTERNAL_KEY`)
- `GET /internal/singbox-users` : utilisateurs à autoriser dans sing-box (`name`, `uuid`, `password`).
- `POST /internal/usage` `{usage:[{name,bytes}]}` : consommation mesurée par sing-box (deltas). **C'est la seule source du quota.**

## Administration (`Authorization: Bearer $ADMIN_KEY`)
Variable `WHATSAPP_NUMBER` : numéro de vente (format international sans +). Console web : `/admin-ui`. API : `POST/GET /admin/tokens`, `POST /admin/tokens/revoke`, `GET /admin/devices`, `POST /admin/devices/block`, `POST /admin/devices/credit` (vente WhatsApp : crédite un appareil), `GET/POST /admin/servers`, `DELETE /admin/servers/:id`, `GET/POST /admin/plans`, `POST /admin/resellers` (clé `rk_…` affichée une fois), `GET /admin/stats`.
Revendeurs (`Bearer rk_…`) : `GET /reseller/plans`, `POST /reseller/tokens {count,planId}`, `GET /reseller/tokens`.

```bash
curl -X POST localhost:8080/admin/plans -H "Authorization: Bearer $ADMIN_KEY" -H 'content-type: application/json' \
  -d '{"id":"p50","name":"Pass 50 Go","gb":50,"days":30,"price":2000}'
curl -X POST localhost:8080/admin/servers -H "Authorization: Bearer $ADMIN_KEY" -H 'content-type: application/json' \
  -d '{"id":"main","name":"Principal","protocol":"vless-reality","host":"vpn.example.com","port":443,"params":{"sni":"www.example.com","public_key":"...","short_id":"..."}}'
```

## Choix de conception
- Jetons `XXXX-XXXX-XXXX` (~59 bits), seul le hash SHA-256 est stocké ; activation atomique ; 5 échecs/10 min puis 429.
- Un forfait encore actif **cumule** quota restant et durée.
- Le quota ne dépend plus du client : l'appli ne peut pas l'augmenter ni le diminuer.
- **Paiement manuel par WhatsApp** (pas d'agrégateur pour l'instant) : l'app ouvre WhatsApp avec le forfait et l'ID de l'appareil ; vous encaissez (mobile money), puis soit vous **créditez l'appareil** (`/admin-ui` > « Vente WhatsApp », ou `POST /admin/devices/credit`), soit vous envoyez un **jeton** par WhatsApp. Chaque crédit est tracé (table `payments`, note libre) et compté dans `revenue`. Un agrégateur pourra être ajouté plus tard sans changer l'app.
- Derrière HTTPS (Caddy) avec `TRUST_PROXY=1`.
- **Limite connue** : à 0 Mo l'app ne peut joindre cette API qu'à travers le tunnel DNS ; le premier lancement doit donc embarquer une configuration de secours (voir `docs/ARCHITECTURE.md`).

## Limites d'abus
| Situation | Inscription | Essai gratuit | Jetons faux | Requêtes |
|---|---|---|---|---|
| Direct (IP du client visible) | 20 / h / IP | 3 / jour / IP | 5 échecs / 10 min / IP **et** / appareil | 120 / min / appareil |
| Via le tunnel (IP source ∈ `TUNNEL_IPS`) | 120 / h au total | 60 / jour au total | 5 échecs / 10 min / appareil ; 60 échecs / 10 min au total | 120 / min / appareil |

Pourquoi : le trafic de l'app qui passe par le tunnel (Rapide, Discret via CloudFront, Secours, compte bootstrap) ressort avec l'IP de nos serveurs.
Une limite par IP bloquerait tous les utilisateurs du tunnel dès le 4e essai gratuit. Un appareil ne peut obtenir qu'un seul essai quoi qu'il arrive (règle par appareil).
Les requêtes signées permettent de limiter par appareil de façon fiable ; l'inscription (non signée) n'a qu'un plafond global, d'où des valeurs plus larges.

## Limite d'appareils par forfait
Un forfait peut servir plusieurs appareils : `devices` sur un forfait (`POST /admin/plans`), sur un lot de jetons (`POST /admin/tokens`) ou via l'offre pour les revendeurs. Défaut : **1**. Maximum : 10. En cumulant des jetons, la limite retenue est la plus haute.
- L'appareil qui active le forfait en est le **propriétaire** et porte le quota, l'expiration et le blocage.
- Il crée un **code d'appairage** (`POST /mobile/devices/link-code`, 8 caractères, 15 min, un usage, un seul code en attente). L'autre appareil le saisit (`POST /mobile/devices/join`) : il hérite du forfait. Un appareil qui a déjà un forfait actif ne peut pas rejoindre.
- Chaque appareil garde ses **propres identifiants de tunnel** ; sing-box les compte séparément mais l'API additionne tout sur le propriétaire (`applyUsage`). Si le forfait expire ou s'épuise, tous les appareils sont coupés à la prochaine synchro.
- Limite atteinte : plus de code (409). Le propriétaire retire un appareil (`/mobile/devices/remove`, par `ref` opaque) ; un membre peut quitter (`/mobile/devices/leave`). Le propriétaire ne peut pas quitter son forfait.
- Les essais restent à 1 appareil. Un revendeur obtient la limite du forfait du catalogue.
Limite connue : le quota est partagé, mais sing-box ne limite pas les connexions simultanées d'un même appareil ; la limite porte sur le nombre d'**appareils rattachés** (identifiants distincts), pas sur la copie des identifiants d'un appareil vers un autre.

## Tableau de bord d'administration (`/admin-ui`)
Page mobile, actualisée toutes les 15 s (`GET /admin/dashboard`) : appareils actifs / total et « en ligne » (trafic vu dans les 3 dernières minutes), forfaits à leur maximum d'appareils, trafic total envoi/réception et 7 derniers jours, ventes (jour, 30 jours), jetons non utilisés, forfaits qui expirent sous 3 jours (relances), serveurs et état de la collecte.
La collecte (`vpn-server/scripts/collect_usage.py`) envoie le détail envoi/réception et un battement à chaque minute : sans battement depuis 5 minutes, le tableau de bord signale « Collecte en panne » (les quotas ne sont alors plus mis à jour).

### Gestion depuis la console (bouton « Listes »)
- **Appareils** : filtres (en ligne, actif, expiré, épuisé, bloqué, essai, sans forfait) avec compteurs, recherche par ID, et par appareil : prolonger (`POST /admin/devices/extend`, durées 1/3/7/15/30/90/180/365 j), remettre la consommation à zéro (`/admin/devices/reset-quota`), créditer, bloquer. `GET /admin/devices?filter=&q=&limit=&offset=`.
- **Journal** (`GET /admin/audit`) : qui a fait quoi (jetons, crédits, blocages, forfaits, serveurs, revendeurs, sauvegardes). Les secrets n'y figurent jamais.
- **État du VPS** : `collect_usage.py` envoie charge, mémoire, swap, disque et uptime avec chaque collecte ; affiché dans le tableau de bord (jauges orange > 75 %, rouge > 90 %).
- **Forfaits et revendeurs** : créer / modifier / masquer un forfait (`GET/POST /admin/plans`), créer, désactiver ou réactiver un revendeur (`GET /admin/resellers`, `POST /admin/resellers/active`).
- **Sauvegarde** : `GET /admin/backup` (JSON complet, contient les secrets d'appareils : à garder comme un mot de passe) et `POST /admin/restore` (`{confirm:"RESTAURER", data}`, remplace tout, transaction tout-ou-rien). Pensez à une copie hors du VPS.

### Réseau (onglet « Réseau »)
- **Serveur Discret** : adresse de la distribution CloudFront, domaine d'origine (en-tête Host WebSocket), SNI par défaut, chemin WebSocket. `GET/POST /admin/network` (le serveur `vless-ws` est créé ou mis à jour, jamais dupliqué).
- **Bug hosts (0 Mo)** : un nom et un bug host par opérateur (10 max), plus la **distribution CloudFront** (champ `frontHost`). Envoyés aux apps avec `GET /mobile/servers` (champ `network`). L'utilisateur choisit son opérateur dans Réglages (« Auto » = pas de bug host) ; seul le mode Discret est concerné.
  - Avec une distribution : l'app se connecte **au bug host** (port 443, SNI = bug host, certificat valide), en-tête Host = la distribution. Fonctionne quand le bug host est lui-même sur CloudFront (ex. `m.batch.com`, adresses AWS) : l'opérateur ne facture pas, CloudFront route d'après le Host vers notre distribution, dont l'origine est le domaine Discret (`cdn.ourtalents.app`, port 8443, chemin `/ws`).
  - Sans distribution : notre domaine avec le SNI du bug host (vérification du certificat désactivée). Cloudflare refuse en général un SNI qui n'est pas à lui : solution de dépannage seulement.
  - Avec un opérateur choisi, l'app se connecte avec les identifiants déjà reçus, sans attendre l'API (facturée, donc injoignable à 0 Mo).
- **Discret en premier** : liste des serveurs et ordre de repli réordonnés pour tous les appareils.
- Tout est appliqué à la synchronisation suivante, sans nouvelle version de l'app, et inclus dans la sauvegarde JSON.
- Les domaines de camouflage dépendent de la gratuité accordée par l'opérateur : à tester sur place (carte SIM, solde à 0) et à ajuster ici quand ils cessent de passer.
