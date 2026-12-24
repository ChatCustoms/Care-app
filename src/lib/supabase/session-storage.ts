import * as SecureStore from 'expo-secure-store';

// Persists the Supabase session token using the iOS Keychain and Android
// Keystore. The session survives app restarts and cannot be read by other
// apps on the device. Web resolves session-storage.web.ts instead —
// expo-secure-store has no web implementation.
export const sessionStorage = {
  getItem: (key: string) => SecureStore.getItemAsync(key),
  setItem: (key: string, value: string) => SecureStore.setItemAsync(key, value),
  removeItem: (key: string) => SecureStore.deleteItemAsync(key),
};
