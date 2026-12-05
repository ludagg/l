import Constants from 'expo-constants';

/** URL de l'API : variable de build EXPO_PUBLIC_API_URL, sinon app.json > extra.apiUrl. */
export const API_URL: string =
  process.env.EXPO_PUBLIC_API_URL ?? ((Constants.expoConfig?.extra as { apiUrl?: string } | undefined)?.apiUrl ?? 'http://localhost:8080');
export const APP_VERSION: string = Constants.expoConfig?.version ?? '0.0.0';
/** Nom de marque : provisoire, à changer ici uniquement (les icônes/splash se régénèrent avec scripts/make-assets.js). */
export const BRAND = 'Nuru';
export const SUPPORT = { whatsapp: '', telegram: '', email: '' }; // à renseigner
