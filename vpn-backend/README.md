# vpn-backend

API des forfaits et des jetons (Fastify + SQLite natif de Node 22, aucune dépendance native).

## Lancer
```bash
npm install
cp .env.example .env   # renseigner ADMIN_KEY (openssl rand -hex 32)
export $(grep -v '^#' .env | xargs) && npm start
npm test
```

## API mobile (utilisée par `vpn-app`)
| Route | Rôle |
|---|---|
| `GET /mobile/access-state?deviceId=` | `{active,totalBytes,usedBytes,expiresAt}` |
| `POST /provision/activatePlan` `{deviceId,token}` | active un jeton (cumule quota et durée) |
| `POST /mobile/trial` `{deviceId}` | essai gratuit, une fois par appareil |
| `POST /mobile/vpn/traffic` `{deviceId,upBytes,downBytes}` | consommation déclarée |

## Administration (`Authorization: Bearer $ADMIN_KEY`)
```bash
# 20 jetons de 50 Go valables 30 jours (les codes ne sont affichés qu'une fois)
curl -X POST localhost:8080/admin/tokens -H "Authorization: Bearer $ADMIN_KEY" \
  -H 'content-type: application/json' -d '{"count":20,"gb":50,"days":30,"note":"revendeur A"}'
curl localhost:8080/admin/tokens?status=unused -H "Authorization: Bearer $ADMIN_KEY"
curl -X POST localhost:8080/admin/tokens/revoke -H "Authorization: Bearer $ADMIN_KEY" -H 'content-type: application/json' -d '{"code":"XXXX-XXXX-XXXX"}'
curl localhost:8080/admin/stats -H "Authorization: Bearer $ADMIN_KEY"
```

## Choix de conception
- Jetons `XXXX-XXXX-XXXX` (~59 bits) ; seul le hash SHA-256 est stocké.
- Activation atomique (un jeton ne sert qu'une fois) ; 5 échecs/10 min par IP et par appareil, puis 429.
- Un forfait encore actif **cumule** quota restant et durée ; sinon il repart de zéro.
- **Limite connue :** le trafic est déclaré par le client, donc contournable. Le décompte fiable doit venir du serveur VPN (à brancher plus tard) ; ne vous fiez à ce quota que comme garde-fou commercial.
- À mettre derrière HTTPS (reverse proxy) ; si proxy, activer `trustProxy` pour que la limite par IP soit juste.
- Pas encore : liste des serveurs, autorisation côté sing-box/dnstt, paiement mobile money.
