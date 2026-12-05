# Module natif `vpn-bridge` (Android)

Ouvre le vrai tunnel : `VpnService` + **libbox** (sing-box 1.14.7) + **client dnstt** (mode Secours), dans un seul `.aar`.

```
JS (NativeEngine) ──► VpnBridgeModule ──► KryptonVpnService ──► libbox (TUN, VLESS Reality | SOCKS)
                                                          └──► dnsttlib (127.0.0.1:7000, DNS UDP) ── mode Secours
```

| Dossier | Rôle |
|---|---|
| `android/` | module Expo (Kotlin) : `VpnBridgeModule`, `KryptonVpnService`, `BoxPlatform` (TUN, protection des sockets, suivi réseau) |
| `dnstt/` | bibliothèque Go dérivée de dnstt-client (CC0) : `Start/Stop` + `Protector` (sockets exclus du VPN) ; test de bout en bout |
| `native/` | module Go de build (versions épinglées de sing-box et gomobile) |
| `scripts/build-libbox.sh` | produit `android/libs/libbox.aar` (non versionné) |

## Construire
```bash
export ANDROID_HOME=…            # SDK + NDK 26/27, JDK 17+
bash modules/vpn-bridge/scripts/build-libbox.sh      # ~10 min, ABIS=android/arm64,android/arm par défaut
npx expo prebuild --platform android && cd android && ./gradlew assembleDebug
```

## Ce qui a été vérifié (sur Linux, pas sur téléphone)
- Le module Kotlin **compile** contre le vrai libbox (`:vpn-bridge:compileDebugKotlin`).
- La config générée par `singboxConfig.ts` est **acceptée** par `sing-box check` (1.14.7), modes Rapide et Secours.
- Tunnel **VLESS Reality** de bout en bout (serveur gabarit `vpn-server/sing-box/config.template.json` + client), compte `bootstrap` bloqué hors domaine API.
- Tunnel **Discret** (VLESS WebSocket) de bout en bout, config client et serveur validées par `sing-box check` ; la couche TLS/CloudFront n'a pas pu être testée ici.
- Tunnel **DNS** de bout en bout : sing-box → SOCKS → dnsttlib → DNS UDP → dnstt-server → SOCKS serveur (`go test` dans `dnstt/`).

## Ce qui n'est PAS vérifié
- Exécution sur Android : permission VPN, création du TUN, `protect()` des sockets, bascule Wi-Fi/4G, kill switch (`strict_route`), reconnexion.
- Débits affichés : lus via `CommandClient` (statut sing-box) ; port d'écoute de commande à 0, **à confirmer sur appareil**.
- APK complet : `assembleDebug` n'a pas pu aller au bout dans l'environnement de développement (échec prefab/CMake d'`expo-modules-core`, sans lien avec ce module) ; à valider en CI ou en local.
- Mode Secours : résolveur = DNS de l'opérateur (lu avant l'ouverture du TUN) ; DoH/DoT non exposés pour l'instant (UDP seulement).
- Inscription à 0 Mo via le compte `bootstrap` : côté app, non branchée.
