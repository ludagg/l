/** Jetons de design : direction « Aurore » (nuit violette, verre, lumière cyan). Tout style passe par ici. */
export const c = {
  bg: '#0a0919', bgElev: '#12112a',
  text: '#f4f3ff', dim: '#b4b1e0', faint: '#8782b8',
  glass: 'rgba(255,255,255,0.06)', glassStrong: 'rgba(255,255,255,0.11)', glassBorder: 'rgba(255,255,255,0.14)', hairline: 'rgba(255,255,255,0.08)',
  violet: '#6d4aff', violetLight: '#9a89ff', cyan: '#2bd0e0', cyanSoft: '#8aeaf5',
  ok: '#3be0a8', warn: '#ffb86b', err: '#ff7a8a',
  accent: '#9a89ff',
  onAccent: '#ffffff',
};
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, huge: 32 } as const;
export const radius = { sm: 12, md: 16, lg: 22, pill: 999 } as const;
export const font = { regular: 'PlusJakartaSans_400Regular', semi: 'PlusJakartaSans_600SemiBold', bold: 'PlusJakartaSans_800ExtraBold' };

/** Échelle typographique (taille / interligne). */
export const type = {
  display: { fontSize: 32, lineHeight: 38, fontFamily: font.bold, letterSpacing: -0.4 },
  title: { fontSize: 24, lineHeight: 30, fontFamily: font.bold, letterSpacing: -0.2 },
  heading: { fontSize: 17, lineHeight: 24, fontFamily: font.semi },
  body: { fontSize: 15, lineHeight: 22, fontFamily: font.regular },
  bodyStrong: { fontSize: 15, lineHeight: 22, fontFamily: font.semi },
  caption: { fontSize: 13, lineHeight: 18, fontFamily: font.regular },
  label: { fontSize: 12, lineHeight: 16, fontFamily: font.semi, letterSpacing: 0.6 },
  micro: { fontSize: 11, lineHeight: 14, fontFamily: font.semi },
} as const;
export type TypeKey = keyof typeof type;
export const HIT = 48; // taille minimale d'une zone tactile
