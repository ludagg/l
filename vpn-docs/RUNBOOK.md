# Exploitation

- **Sauvegarde** : copier `vpn-server/data/api/vpn.db` (SQLite en mode WAL : utiliser `sqlite3 vpn.db ".backup 'copie.db'"`) chaque nuit, hors du VPS, chiffrée.
- **Rotation des secrets** : `ADMIN_KEY`, `INTERNAL_KEY` (à répercuter dans `vpn-server/.env`), `WEBHOOK_SECRET` (à changer chez l'agrégateur).
- **Un utilisateur se plaint** : `/admin-ui` > Appareils (quota, expiration, blocage) ; vérifier `docker compose logs sing-box` et le journal de l'app (Réglages > Partager le journal).
- **Serveur bloqué par l'opérateur** : nouveau VPS (`bootstrap_new_vps.sh`), mettre à jour l'hôte via `POST /admin/servers` (même `id`) ; l'app récupère la liste au prochain démarrage.
- **Surveillance minimale** : `GET /health` toutes les minutes depuis un service externe ; alerte si `vpn-sync_users.timer` ou `vpn-collect_usage.timer` n'a pas tourné depuis 5 min.
- **Abus** : bloquer l'appareil (`POST /admin/devices/block`), révoquer les jetons non utilisés d'un revendeur indélicat.
