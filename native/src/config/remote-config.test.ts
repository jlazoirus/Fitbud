import {
  loadRemoteConfig,
  parseRemoteConfig,
  REMOTE_CONFIG_STORAGE_KEY,
  RemoteConfigUnavailableError,
  type FetchLike,
  type RemoteConfigStorage,
} from './remote-config';

const valid = {
  supabase: { url: 'https://abc.supabase.co', publishableKey: 'sb_publishable_123' },
  anthropic: { model: 'interno' },
  culqi: { publicKey: 'pk_test' },
};

function memoryStorage(initial: Record<string, string> = {}) {
  const data = { ...initial };
  const storage: RemoteConfigStorage = {
    getItem: jest.fn(async (key: string) => data[key] ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      data[key] = value;
    }),
  };
  return { storage, data };
}

function respond(body: unknown, status = 200): FetchLike {
  return jest.fn(async () => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  }));
}

const offline: FetchLike = jest.fn(async () => {
  throw new TypeError('Network request failed');
});

const saved = (fetchedAt = 1000) =>
  JSON.stringify({
    config: { supabase: { url: 'https://old.supabase.co', publishableKey: 'sb_publishable_old' } },
    fetchedAt,
  });

describe('Configuración remota (NAT-78)', () => {
  it('lee /api/config con las cabeceras de la app y guarda solo lo que usa', async () => {
    const { storage, data } = memoryStorage();
    const fetch = respond(valid);
    const loaded = await loadRemoteConfig({
      apiBaseUrl: 'https://evolvapp.club',
      fetch,
      storage,
      now: () => 5000,
      headers: { 'X-Evolv-Client': 'ios', 'X-Evolv-App-Version': '0.1.0' },
    });

    expect(fetch).toHaveBeenCalledWith(
      'https://evolvapp.club/api/config',
      expect.objectContaining({
        headers: {
          Accept: 'application/json',
          'X-Evolv-Client': 'ios',
          'X-Evolv-App-Version': '0.1.0',
        },
      }),
    );
    expect(loaded).toEqual({
      config: { supabase: valid.supabase },
      source: 'network',
      fetchedAt: 5000,
    });
    expect(JSON.parse(data[REMOTE_CONFIG_STORAGE_KEY])).toEqual({
      config: { supabase: valid.supabase },
      fetchedAt: 5000,
    });
  });

  it('sin red usa la última configuración válida guardada', async () => {
    const { storage } = memoryStorage({ [REMOTE_CONFIG_STORAGE_KEY]: saved(1000) });
    const loaded = await loadRemoteConfig({
      apiBaseUrl: 'https://evolvapp.club',
      fetch: offline,
      storage,
      now: () => 9000,
    });
    expect(loaded.source).toBe('cache');
    expect(loaded.fetchedAt).toBe(1000);
    expect(loaded.config.supabase.url).toBe('https://old.supabase.co');
  });

  it.each([
    ['sin supabase', { culqi: {} }],
    ['sin llave', { supabase: { url: 'https://abc.supabase.co', publishableKey: '' } }],
    ['url http', { supabase: { url: 'http://abc.supabase.co', publishableKey: 'k' } }],
    ['url con ruta', { supabase: { url: 'https://abc.supabase.co/rest', publishableKey: 'k' } }],
    ['no es objeto', 'ok'],
  ])('una respuesta mal formada (%s) no reemplaza la guardada', async (_name, body) => {
    const { storage, data } = memoryStorage({ [REMOTE_CONFIG_STORAGE_KEY]: saved(1000) });
    const loaded = await loadRemoteConfig({
      apiBaseUrl: 'https://evolvapp.club',
      fetch: respond(body),
      storage,
      now: () => 9000,
    });
    expect(loaded.source).toBe('cache');
    expect(data[REMOTE_CONFIG_STORAGE_KEY]).toBe(saved(1000));
  });

  it('un error del servidor también recurre a la copia guardada', async () => {
    const { storage } = memoryStorage({ [REMOTE_CONFIG_STORAGE_KEY]: saved() });
    const loaded = await loadRemoteConfig({
      apiBaseUrl: 'https://evolvapp.club',
      fetch: respond({}, 503),
      storage,
      now: () => 0,
    });
    expect(loaded.source).toBe('cache');
  });

  it('sin red ni copia válida falla con un error identificable', async () => {
    const { storage } = memoryStorage({ [REMOTE_CONFIG_STORAGE_KEY]: '{"config":' });
    await expect(
      loadRemoteConfig({
        apiBaseUrl: 'https://evolvapp.club',
        fetch: offline,
        storage,
        now: () => 0,
      }),
    ).rejects.toMatchObject({ code: 'remote_config_unavailable', reason: 'sin conexión' });
    await expect(
      loadRemoteConfig({
        apiBaseUrl: 'https://evolvapp.club',
        fetch: respond({ nada: true }),
        storage: memoryStorage().storage,
        now: () => 0,
      }),
    ).rejects.toBeInstanceOf(RemoteConfigUnavailableError);
  });

  it('corta la petición al agotar el tiempo de espera', async () => {
    jest.useFakeTimers();
    try {
      const hanging: FetchLike = jest.fn(
        (_url, init) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
          }),
      );
      const { storage } = memoryStorage({ [REMOTE_CONFIG_STORAGE_KEY]: saved() });
      const pending = loadRemoteConfig({
        apiBaseUrl: 'https://evolvapp.club',
        fetch: hanging,
        storage,
        now: () => 0,
        timeoutMs: 50,
      });
      jest.advanceTimersByTime(50);
      await expect(pending).resolves.toMatchObject({ source: 'cache' });
    } finally {
      jest.useRealTimers();
    }
  });

  it('si no puede guardar, igual devuelve la configuración recibida', async () => {
    const storage: RemoteConfigStorage = {
      getItem: async () => null,
      setItem: async () => {
        throw new Error('disco lleno');
      },
    };
    const loaded = await loadRemoteConfig({
      apiBaseUrl: 'https://evolvapp.club',
      fetch: respond(valid),
      storage,
      now: () => 1,
    });
    expect(loaded.source).toBe('network');
  });

  it('normaliza la URL de Supabase sin barra final', () => {
    expect(
      parseRemoteConfig({ supabase: { url: 'https://abc.supabase.co/', publishableKey: ' k ' } }),
    ).toEqual({ supabase: { url: 'https://abc.supabase.co', publishableKey: 'k' } });
  });
});
