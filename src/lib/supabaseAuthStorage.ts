import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

type StorageLike = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
};

type SecureStoreModule = {
  getItemAsync: (key: string) => Promise<string | null>;
  setItemAsync: (key: string, value: string) => Promise<void>;
  deleteItemAsync: (key: string) => Promise<void>;
};

function loadSecureStore(): SecureStoreModule | null {
  if (Platform.OS === 'web') return null;
  try {
    // Optional dependency: install `expo-secure-store` to store Supabase sessions
    // in Keychain/Keystore instead of AsyncStorage.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    return require('expo-secure-store') as SecureStoreModule;
  } catch {
    return null;
  }
}

const secureStore = loadSecureStore();

export const supabaseAuthStorage: StorageLike = secureStore
  ? {
      async getItem(key: string) {
        const secureValue = await secureStore.getItemAsync(key);
        if (secureValue != null) return secureValue;

        const legacyValue = await AsyncStorage.getItem(key);
        if (legacyValue != null) {
          try {
            await secureStore.setItemAsync(key, legacyValue);
            await AsyncStorage.removeItem(key);
          } catch {
            // Keep legacy storage if SecureStore isn't available (e.g. simulator lock state).
          }
        }

        return legacyValue;
      },
      async setItem(key: string, value: string) {
        try {
          await secureStore.setItemAsync(key, value);
          await AsyncStorage.removeItem(key);
        } catch {
          await AsyncStorage.setItem(key, value);
        }
      },
      async removeItem(key: string) {
        await Promise.all([
          secureStore.deleteItemAsync(key).catch(() => undefined),
          AsyncStorage.removeItem(key).catch(() => undefined),
        ]);
      },
    }
  : AsyncStorage;

