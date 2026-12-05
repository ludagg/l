# Exploitation de Krypton VPN

- **Sauvegarde** : copier `vpn-server/data/api/vpn.db` (SQLite en mode WAL : utiliser `sqlite3 vpn.db ".backup 'copie.db'"`) chaque nuit, hors du VPS, chiffrée.
- **Rotation des secrets** : `ADMIN_KEY`, `INTERNAL_KEY` (à répercuter dans `vpn-server/.env`).
- **Vente par WhatsApp** : le client touche un forfait, WhatsApp s'ouvre avec « forfait + ID: … ». Vérifiez le paiement mobile money reçu (ID de transaction), puis dans `/admin-ui` > « Vente WhatsApp » collez l'ID et le forfait > *Créditer* (le quota apparaît dans l'app au prochain rafraîchissement). Prolonger, remettre le quota à zéro ou bloquer : `/admin-ui` > Listes > Appareils. Sauvegarde JSON : Listes > Données (à faire avant toute opération risquée). Pour un revendeur ou un client sans l'app ouverte : générez un jeton et envoyez-le par WhatsApp. Notez la transaction dans le champ note (API `devices/credit`).
- **Un utilisateur se plaint** : `/admin-ui` > Appareils (quota, expiration, blocage) ; vérifier `docker compose logs sing-box` et le journal de l'app (Réglages > Partager le journal).
- **Serveur bloqué par l'opérateur** : nouveau VPS (`bootstrap_new_vps.sh`), mettre à jour l'hôte via `POST /admin/servers` (même `id`) ; l'app récupère la liste au prochain démarrage.
- **Surveillance minimale** : `GET /health` toutes les minutes depuis un service externe ; alerte si `vpn-sync_users.timer` ou `vpn-collect_usage.timer` n'a pas tourné depuis 5 min.
- **Abus** : bloquer l'appareil (`POST /admin/devices/block`), révoquer les jetons non utilisés d'un revendeur indélicat.
