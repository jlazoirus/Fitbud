// NAT-23 — piezas nativas del almacén de sesión (iOS y Android).
import * as SecureStore from 'expo-secure-store';
import * as SQLite from 'expo-sqlite';
import { randomKeyHex } from './crypto';
import { createEncryptedStore, type KeyValueStore, type SessionStore } from './encrypted-store';

const DATABASE = 'evolv-session.db';
const DATABASE_KEY = 'evolv.session.key';

// Legible tras el primer desbloqueo (renovar el token en segundo plano) y solo en este
// teléfono: no viaja en copias de seguridad.
const secureOptions: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

export function createSessionStore(): SessionStore {
  return createEncryptedStore({
    // Conexión propia: ni caché compartida ni registro en las herramientas de desarrollo.
    openDatabase: () => SQLite.openDatabaseAsync(DATABASE, { useNewConnection: true }),
    deleteDatabase: async () => {
      try {
        await SQLite.deleteDatabaseAsync(DATABASE);
      } catch (error) {
        if (!/not found/i.test(String((error as Error).message))) {
          throw error;
        }
      }
    },
    readKey: () => SecureStore.getItemAsync(DATABASE_KEY, secureOptions),
    writeKey: (key) => SecureStore.setItemAsync(DATABASE_KEY, key, secureOptions),
    deleteKey: () => SecureStore.deleteItemAsync(DATABASE_KEY, secureOptions),
    newKey: randomKeyHex,
  });
}

/** Marcas pequeñas que deben sobrevivir al borrado de la base (purga pendiente). */
export const markerStore: KeyValueStore = {
  getItem: (key) => SecureStore.getItemAsync(key, secureOptions),
  setItem: (key, value) => SecureStore.setItemAsync(key, value, secureOptions),
  removeItem: (key) => SecureStore.deleteItemAsync(key, secureOptions),
};
