import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';

async function get(key: string) { return Platform.OS === 'web' ? localStorage.getItem(key) : SecureStore.getItemAsync(key); }
async function set(key: string, v: string) { if (Platform.OS === 'web') localStorage.setItem(key, v); else await SecureStore.setItemAsync(key, v); }

/** Identifiant d'appareil persistant (Keystore/Keychain ; localStorage sur web). */
export async function getDeviceId(): Promise<string> {
  let id = await get('device_id');
  if (!id) { id = Crypto.randomUUID(); await set('device_id', id); }
  return id;
}
export const getSecret = () => get('device_secret');
export const saveSecret = (s: string) => set('device_secret', s);

/** Petit stockage JSON sécurisé (identifiants de tunnel en cache pour fonctionner hors ligne). */
export async function secureGetJson<T>(key: string): Promise<T | null> {
  try { const v = await get(key); return v ? (JSON.parse(v) as T) : null; } catch { return null; }
}
export const secureSetJson = (key: string, v: unknown) => set(key, JSON.stringify(v));
