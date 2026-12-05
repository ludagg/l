import { locale } from '../i18n';

const UNITS = { fr: ['o', 'Ko', 'Mo', 'Go', 'To'], en: ['B', 'KB', 'MB', 'GB', 'TB'] } as const;
/** Taille lisible, formatée selon la langue (virgule en français). */
export const fmtBytes = (n: number) => {
  const u = UNITS[locale === 'fr' ? 'fr' : 'en']; let i = 0;
  while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; }
  return `${n.toLocaleString(locale, { minimumFractionDigits: i ? 1 : 0, maximumFractionDigits: i ? 1 : 0 })} ${u[i]}`;
};
