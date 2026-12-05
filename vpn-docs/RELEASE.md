# Publication de Krypton VPN

## Build
1. `cd vpn-app && npm i -g eas-cli && eas login` ; renseigner `EXPO_PUBLIC_API_URL` dans `eas.json`.
2. Moteur natif : `ANDROID_HOME=… bash vpn-app/modules/vpn-bridge/scripts/build-libbox.sh` produit `android/libs/libbox.aar` (non versionné, 40 Mo). EAS ne le fabrique pas : construire l'APK en local (`eas build --local`) après ce script, ou ajouter l'étape au profil EAS (image avec Go et NDK).
   APK de développement : `eas build -p android --profile development --local`.
3. APK de test : `--profile preview`. Bundle Play Store : `--profile production`.
4. Incrémenter `version` et `android.versionCode` dans `app.json`, puis mettre `LATEST_VERSION` (et `MIN_VERSION` pour forcer) dans l'API avec `DOWNLOAD_URL`.

## Distribution APK directe (priorité)
- Héberger l'APK signé sur une page simple (HTTPS), partager le lien par WhatsApp/Telegram.
- Publier l'empreinte SHA-256 de l'APK à côté du lien ; documenter l'activation « sources inconnues ».
- Le mécanisme `/mobile/version` affiche la bannière de mise à jour.

## Play Store (ensuite)
- Compte développeur, fiche (description FR/EN, captures 390×844 de l'app), politique de confidentialité en ligne (`PRIVACY.md` validée).
- Déclaration du service VPN (`BIND_VPN_SERVICE`) : Google exige une justification et la politique de données.
- Piste de test fermée avant la production.

## Avant chaque version
`vpn-backend`: `npm test` · `vpn-app`: `npm run typecheck && npm test` · parcours manuel : essai → connexion → coupure → activation d'un jeton.
