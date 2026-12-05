# Modèle de menace (résumé)

| Menace | Mesure actuelle | Reste à faire |
|---|---|---|
| Usurpation d'un appareil (deviceId connu) | secret d'appareil + HMAC, horodatage ±5 min | rotation du secret, détection d'horloge faussée |
| Force brute des jetons | 59 bits, hash en base, 5 échecs/10 min (IP et appareil), 429 | limite globale par IP (reverse proxy) |
| Fraude au quota | décompte uniquement côté serveur VPN | surveiller les écarts, plafonds de débit par utilisateur |
| Farm d'essais gratuits | 1/appareil, 3/IP/jour, 20 inscriptions/IP/h | vérification par SMS/numéro si abus |
| Fuite de la base | jetons hachés ; identifiants de tunnel en clair (nécessaires à sing-box) | chiffrer les sauvegardes, accès restreint |
| Clés d'admin/interne | ≥16 caractères, comparaison à temps constant, journaux expurgés | rotation, coffre de secrets |
| Compte `bootstrap` public | routé vers l'unique domaine de l'API, reste rejeté | limiter son débit |
| Faux justificatif de paiement (vente WhatsApp) | crédit uniquement par l'admin après vérification du paiement reçu ; chaque crédit est tracé | procédure de vérification (SMS opérateur, ID de transaction) |
| Blocage du serveur par l'opérateur | mode Secours DNS, plusieurs serveurs | rotation d'IP/domaines |
| Journalisation | aucun contenu ni site ; seulement octets par appareil | politique documentée dans PRIVACY.md |
