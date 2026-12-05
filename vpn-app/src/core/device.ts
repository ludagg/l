import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';

const KEY = 'device_id';
/** Identifiant d'appareil persistant (Keystore/Keychain ; localStorage sur web). */
export async function getDeviceId(): Promise<string> {
  if (Platform.OS === 'web') {
    let id = localStorage.getItem(KEY);
    if (!id) { id = Crypto.randomUUID(); localStorage.setItem(KEY, id); }
    return id;
  }
  let id = await SecureStore.getItemAsync(KEY);
  if (!id) { id = Crypto.randomUUID(); await SecureStore.setItemAsync(KEY, id); }
  return id;
}
