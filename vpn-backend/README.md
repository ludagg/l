# vpn-backend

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
| `GET /mobile/servers`, `GET /mobile/plans` | serveurs actifs, forfaits en vente |
| `POST /mobile/connect` `{serverId}` | identifiants de tunnel de l'appareil (forfait actif requis, sinon 402) |
| `POST /pay/checkout` `{planId,phone}` / `GET /pay/status?ref=` | paiement mobile money |
| `POST /mobile/vpn/traffic` | trafic déclaré (affichage seulement, n'écrit rien) |

## Intégration serveur VPN (`Authorization: Bearer $INTERNAL_KEY`)
- `GET /internal/singbox-users` : utilisateurs à autoriser dans sing-box (`name`, `uuid`, `password`).
- `POST /internal/usage` `{usage:[{name,bytes}]}` : consommation mesurée par sing-box (deltas). **C'est la seule source du quota.**
- `POST /pay/webhook` : confirmation de paiement, en-tête `x-signature` = HMAC-SHA256(`WEBHOOK_SECRET`, corps brut). Idempotent.

## Administration (`Authorization: Bearer $ADMIN_KEY`)
Console web : `/admin-ui`. API : `POST/GET /admin/tokens`, `POST /admin/tokens/revoke`, `GET /admin/devices`, `POST /admin/devices/block`, `GET/POST /admin/servers`, `DELETE /admin/servers/:id`, `GET/POST /admin/plans`, `POST /admin/resellers` (clé `rk_…` affichée une fois), `GET /admin/stats`.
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
- Paiement : fournisseur `ManualProvider` (aucun prélèvement). Écrire l'adaptateur de l'agrégateur choisi dans `src/payments.ts` et le faire appeler `POST /pay/webhook`.
- Derrière HTTPS (Caddy) avec `TRUST_PROXY=1`.
- **Limite connue** : à 0 Mo l'app ne peut joindre cette API qu'à travers le tunnel DNS ; le premier lancement doit donc embarquer une configuration de secours (voir `docs/ARCHITECTURE.md`).
