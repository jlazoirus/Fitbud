// NAT-23 — almacén clave/valor cifrado para la sesión (contrato en ADR-001, NAT-73).
// Base SQLCipher propia, con clave aleatoria guardada en SecureStore. Nunca hay un
// camino en claro: sin SQLCipher o sin clave, la operación falla.

export interface StoreDatabase {
  execAsync(sql: string): Promise<void>;
  getFirstAsync<T>(sql: string, ...params: string[]): Promise<T | null>;
  runAsync(sql: string, ...params: string[]): Promise<unknown>;
  closeAsync(): Promise<void>;
}

export interface EncryptedStoreDeps {
  openDatabase(): Promise<StoreDatabase>;
  /** Borra el archivo de la base; no falla si no existe. */
  deleteDatabase(): Promise<void>;
  readKey(): Promise<string | null>;
  writeKey(key: string): Promise<void>;
  deleteKey(): Promise<void>;
  newKey(): Promise<string>;
}

export interface KeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export interface SessionStore extends KeyValueStore {
  /** Cierra la base y borra clave y archivo. El siguiente uso empieza vacío. */
  destroy(): Promise<void>;
}

const KEY_FORMAT = /^[0-9a-f]{64}$/;
// SQLite 26 (NOTADB): clave equivocada; 11 (CORRUPT): archivo dañado.
const UNREADABLE = /not a database|malformed/i;

export class EncryptionUnavailableError extends Error {
  constructor() {
    super('El binario no incluye SQLCipher: no se guarda nada sin cifrar.');
  }
}

export function createEncryptedStore(deps: EncryptedStoreDeps): SessionStore {
  let database: StoreDatabase | null = null;
  let queue: Promise<unknown> = Promise.resolve();

  // Una operación a la vez: borrar nunca se cruza con una escritura a medias.
  function exclusive<T>(task: () => Promise<T>): Promise<T> {
    const next = queue.then(task, task);
    queue = next.catch(() => undefined);
    return next;
  }

  async function openWithKey(key: string): Promise<StoreDatabase> {
    const db = await deps.openDatabase();
    try {
      // La clave va antes que cualquier otra consulta.
      await db.execAsync(`PRAGMA key = "x'${key}'"`);
      const cipher = await db.getFirstAsync<{ cipher_version?: string }>('PRAGMA cipher_version');
      if (!cipher?.cipher_version) throw new EncryptionUnavailableError();
      await db.execAsync(
        'CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL)',
      );
      return db;
    } catch (error) {
      await db.closeAsync().catch(() => undefined);
      throw error;
    }
  }

  async function createFresh(): Promise<StoreDatabase> {
    await deps.deleteDatabase();
    const key = await deps.newKey();
    if (!KEY_FORMAT.test(key)) throw new Error('Clave de cifrado inválida.');
    await deps.writeKey(key);
    return openWithKey(key);
  }

  async function open(): Promise<StoreDatabase> {
    if (database) return database;
    // Si SecureStore falla (p. ej. teléfono bloqueado) el error sube: no se borra nada.
    const key = await deps.readKey();
    if (!key || !KEY_FORMAT.test(key)) {
      // Copia restaurada en otro teléfono o clave perdida: lo guardado es ilegible.
      database = await createFresh();
      return database;
    }
    try {
      database = await openWithKey(key);
    } catch (error) {
      if (!UNREADABLE.test(String((error as Error | null)?.message))) throw error;
      database = await createFresh();
    }
    return database;
  }

  return {
    getItem: (key) =>
      exclusive(async () => {
        const db = await open();
        const row = await db.getFirstAsync<{ value: string }>(
          'SELECT value FROM kv WHERE key = ?',
          key,
        );
        return row?.value ?? null;
      }),
    setItem: (key, value) =>
      exclusive(async () => {
        const db = await open();
        await db.runAsync('INSERT OR REPLACE INTO kv (key, value) VALUES (?, ?)', key, value);
      }),
    removeItem: (key) =>
      exclusive(async () => {
        const db = await open();
        await db.runAsync('DELETE FROM kv WHERE key = ?', key);
      }),
    destroy: () =>
      exclusive(async () => {
        const db = database;
        database = null;
        await db?.closeAsync().catch(() => undefined);
        // Primero la clave: sin ella el archivo ya es ilegible aunque no se pueda borrar.
        await deps.deleteKey();
        await deps.deleteDatabase();
      }),
  };
}

export interface StoreHandle extends KeyValueStore {
  /** Desde aquí, lecturas vacías y escrituras descartadas. */
  seal(): void;
}

/**
 * Vista del almacén para un cliente de Supabase. Al cerrar sesión se sella: una
 * renovación de token que llegue tarde no puede volver a escribir la sesión borrada.
 */
export function createStoreHandle(store: KeyValueStore): StoreHandle {
  let sealed = false;
  return {
    getItem: async (key) => (sealed ? null : store.getItem(key)),
    setItem: async (key, value) => {
      if (!sealed) await store.setItem(key, value);
    },
    removeItem: async (key) => {
      if (!sealed) await store.removeItem(key);
    },
    seal: () => {
      sealed = true;
    },
  };
}
