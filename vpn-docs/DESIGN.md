# Design system : Krypton VPN

Direction visuelle « Aurore » : nuit violette, verre dépoli, lumière cyan. Tout vient de `vpn-app/src/theme.ts`.

- **Couleurs** : fond `#0a0919`, accent violet `#6d4aff` → cyan `#2bd0e0`, états ok/avertissement/erreur ; texte `#f4f3ff`, secondaire `#b4b1e0`.
- **Typographie** : Plus Jakarta Sans, échelle `display 32 / title 24 / heading 17 / body 15 / caption 13 / label 12 / micro 11` (`T v="…"`). Pas de taille en dur dans les écrans.
- **Espacements** `4 · 8 · 12 · 16 · 20 · 24 · 32` ; **rayons** `12 · 16 · 22 · pilule`.
- **Composants** (`src/components/`) : `Btn` (primary/secondary/ghost/danger, état pressé, chargement, haptique), `Card`, `Chip`, `Row`, `Empty`, `Toast`, `Icon` (jeu SVG unique), `QuotaRing`, `Sparkline`, `PowerButton` (anneaux animés), `Screen` (défilement, tirer pour actualiser, clavier).
- **Règles** : zones tactiles ≥ 44 px (vérifié par script sur la version web), texte mis à l'échelle jusqu'à 130 %, rôles et libellés d'accessibilité sur chaque contrôle, messages d'erreur en toast et sous le champ concerné, écrans vides explicites.
- **Nom et logo** : `BRAND` = « Krypton » dans `src/core/config.ts` (le symbole est une arche : le tunnel, avec un point de lumière). Icônes et splash : `node scripts/make-assets.js`.
