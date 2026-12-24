import {
  createEncryptedStore,
  createStoreHandle,
  EncryptionUnavailableError,
  type StoreDatabase,
} from './encrypted-store';

/** Disco simulado con el comportamiento de SQLCipher: la clave equivocada no abre el archivo. */
function fakeDevice({ cipher = '4.9.0 community' as string | null } = {}) {
  const device = {
    key: null as string | null,
    file: null as { key: string; rows: Map<string, string> } | null,
    sql: [] as string[],
    open: 0,
    keyError: null as Error | null,
  };
  let nextKey = 0;
  const store = createEncryptedStore({
    readKey: async () => {
      if (device.keyError) throw device.keyError;
      return device.key;
    },
    writeKey: async (key) => void (device.key = key),
    deleteKey: async () => void (device.key = null),
    newKey: async () => String((nextKey += 1)).padStart(64, 'a'),
    deleteDatabase: async () => {
      if (device.open) throw new Error('database is currently open');
      device.file = null;
    },
    openDatabase: async (): Promise<StoreDatabase> => {
      device.open += 1;
      let key = '';
      return {
        execAsync: async (sql) => {
          device.sql.push(sql);
          const match = /PRAGMA key = "x'([0-9a-z]+)'"/.exec(sql);
          if (match) {
            key = match[1]!;
            return;
          }
          if (device.file && device.file.key !== key) throw new Error('file is not a database');
          device.file ??= { key, rows: new Map() };
        },
        getFirstAsync: async <T>(sql: string, ...params: string[]) => {
          device.sql.push(sql);
          if (sql.startsWith('PRAGMA cipher_version')) {
            return (cipher ? { cipher_version: cipher } : null) as T | null;
          }
          const value = device.file!.rows.get(params[0]!);
          return (value === undefined ? null : { value }) as T | null;
        },
        runAsync: async (sql, ...params) => {
          if (sql.startsWith('DELETE')) device.file!.rows.delete(params[0]!);
          else device.file!.rows.set(params[0]!, params[1]!);
        },
        closeAsync: async () => void (device.open -= 1),
      };
    },
  });
  return { device, store };
}

describe('almacén cifrado de la sesión', () => {
  it('aplica la clave y comprueba SQLCipher antes de tocar datos', async () => {
    const { device, store } = fakeDevice();
    await store.setItem('a', '1');
    expect(await store.getItem('a')).toBe('1');
    expect(device.sql[0]).toBe(`PRAGMA key = "x'${device.key}'"`);
    expect(device.sql[1]).toBe('PRAGMA cipher_version');
    expect(device.open).toBe(1);
  });

  it('sin SQLCipher no guarda nada', async () => {
    const { device, store } = fakeDevice({ cipher: null });
    await expect(store.setItem('a', '1')).rejects.toBeInstanceOf(EncryptionUnavailableError);
    expect(device.file).toBeNull();
    expect(device.open).toBe(0);
  });

  it('si SecureStore falla no borra la sesión; se recupera al reintentar', async () => {
    const { device, store } = fakeDevice();
    device.keyError = new Error('interaction not allowed');
    await expect(store.getItem('a')).rejects.toThrow('interaction not allowed');
    device.keyError = null;
    await store.setItem('a', '1');
    expect(await store.getItem('a')).toBe('1');
  });

  it('una base ilegible (copia restaurada en otro teléfono) empieza vacía con otra clave', async () => {
    const { device, store } = fakeDevice();
    device.file = { key: 'b'.repeat(64), rows: new Map([['a', 'ajeno']]) };
    device.key = 'c'.repeat(64);
    expect(await store.getItem('a')).toBeNull();
    expect(device.key).not.toBe('c'.repeat(64));
  });

  it('destroy borra clave y archivo, y el almacén vuelve a servir', async () => {
    const { device, store } = fakeDevice();
    await store.setItem('a', '1');
    const first = device.key;
    await store.destroy();
    expect(device).toMatchObject({ key: null, file: null, open: 0 });
    expect(await store.getItem('a')).toBeNull();
    expect(device.key).not.toBe(first);
  });

  it('una vista sellada ignora escrituras tardías', async () => {
    const { store } = fakeDevice();
    const handle = createStoreHandle(store);
    await handle.setItem('a', '1');
    handle.seal();
    await handle.setItem('a', '2');
    await handle.removeItem('a');
    expect(await handle.getItem('a')).toBeNull();
    expect(await store.getItem('a')).toBe('1');
  });
});
