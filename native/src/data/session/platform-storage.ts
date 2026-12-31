// NAT-23/24 — piezas nativas de los almacenes cifrados (iOS y Android): uno para la sesión
// y uno por cuenta, cada uno con su archivo y su clave.
import * as SecureStore from 'expo-secure-store';
import * as SQLite from 'expo-sqlite';
import { randomKeyHex } from './crypto';
import { createEncryptedStore, type KeyValueStore, type SessionStore } from './encrypted-store';

// Legible tras el primer desbloqueo (renovar el token en segundo plano) y solo en este
// teléfono: no viaja en copias de seguridad.
const secureOptions: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

function createStore(database: string, keyName: string): SessionStore {
  return createEncryptedStore({
    // Conexión propia: ni caché compartida ni registro en las herramientas de desarrollo.
    openDatabase: () => SQLite.openDatabaseAsync(database, { useNewConnection: true }),
    deleteDatabase: async () => {
      try {
        await SQLite.deleteDatabaseAsync(database);
      } catch (error) {
        if (!/not found/i.test(String((error as Error).message))) {
          throw error;
        }
      }
    },
    readKey: () => SecureStore.getItemAsync(keyName, secureOptions),
    writeKey: (key) => SecureStore.setItemAsync(keyName, key, secureOptions),
    deleteKey: () => SecureStore.deleteItemAsync(keyName, secureOptions),
    newKey: randomKeyHex,
  });
}

export const createSessionStore = () => createStore('evolv-session.db', 'evolv.session.key');

/** Datos de una cuenta (NAT-24). El id es el UUID de Supabase: válido como archivo y clave. */
export function createUserStore(userId: string): SessionStore {
  if (!/^[\w-]+$/.test(userId)) throw new Error('Cuenta sin identificador válido.');
  return createStore(`evolv-user-${userId}.db`, `evolv.user.${userId}.key`);
}

/** Marcas pequeñas que deben sobrevivir al borrado de la base (purga pendiente). */
export const markerStore: KeyValueStore = {
  getItem: (key) => SecureStore.getItemAsync(key, secureOptions),
  setItem: (key, value) => SecureStore.setItemAsync(key, value, secureOptions),
  removeItem: (key) => SecureStore.deleteItemAsync(key, secureOptions),
};
