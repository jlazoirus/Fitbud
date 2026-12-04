// NAT-78 — configuración remota: lee `GET {apiBaseUrl}/api/config` y conserva la
// última respuesta válida. Así la llave pública de Supabase puede rotar sin
// publicar un binario, y la app arranca sin red con la copia guardada.
// Red, almacenamiento y reloj inyectados.

export interface RemoteConfig {
  supabase: { url: string; publishableKey: string };
}

export interface RemoteConfigStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}

export type FetchLike = (
  url: string,
  init?: { headers?: Record<string, string>; signal?: AbortSignal },
) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export interface LoadRemoteConfigOptions {
  apiBaseUrl: string;
  fetch: FetchLike;
  storage: RemoteConfigStorage;
  now: () => number;
  headers?: Record<string, string>;
  timeoutMs?: number;
}

export interface LoadedRemoteConfig {
  config: RemoteConfig;
  source: 'network' | 'cache';
  /** Momento (ms) en que se obtuvo de la red esta configuración. */
  fetchedAt: number;
}

export const REMOTE_CONFIG_STORAGE_KEY = 'evolv.remote-config.v1';

const SUPABASE_URL = /^https:\/\/[^/?#\s]+$/;

/** Devuelve solo los campos que usa la app, o `null` si la forma no es válida. */
export function parseRemoteConfig(value: unknown): RemoteConfig | null {
  const supabase = (value as { supabase?: { url?: unknown; publishableKey?: unknown } } | null)
    ?.supabase;
  const url = typeof supabase?.url === 'string' ? supabase.url.trim().replace(/\/+$/, '') : '';
  const publishableKey =
    typeof supabase?.publishableKey === 'string' ? supabase.publishableKey.trim() : '';
  if (!SUPABASE_URL.test(url) || !publishableKey) return null;
  return { supabase: { url, publishableKey } };
}

async function readCached(storage: RemoteConfigStorage): Promise<LoadedRemoteConfig | null> {
  try {
    const raw = await storage.getItem(REMOTE_CONFIG_STORAGE_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as { config?: unknown; fetchedAt?: unknown };
    const config = parseRemoteConfig(saved.config);
    if (!config || typeof saved.fetchedAt !== 'number') return null;
    return { config, source: 'cache', fetchedAt: saved.fetchedAt };
  } catch {
    return null;
  }
}

export class RemoteConfigUnavailableError extends Error {
  readonly code = 'remote_config_unavailable';
  constructor(readonly reason: string) {
    super(`Configuración remota no disponible: ${reason}`);
  }
}

export async function loadRemoteConfig(
  options: LoadRemoteConfigOptions,
): Promise<LoadedRemoteConfig> {
  const { apiBaseUrl, fetch: send, storage, now, headers, timeoutMs = 8000 } = options;
  let reason: string;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await send(`${apiBaseUrl.replace(/\/+$/, '')}/api/config`, {
      headers: { Accept: 'application/json', ...headers },
      signal: controller.signal,
    });
    if (!response.ok) {
      reason = `HTTP ${response.status}`;
    } else {
      const config = parseRemoteConfig(await response.json());
      if (config) {
        const loaded: LoadedRemoteConfig = { config, source: 'network', fetchedAt: now() };
        try {
          await storage.setItem(
            REMOTE_CONFIG_STORAGE_KEY,
            JSON.stringify({ config, fetchedAt: loaded.fetchedAt }),
          );
        } catch {
          // Sin copia guardada la app sigue funcionando con la respuesta en memoria.
        }
        return loaded;
      }
      reason = 'respuesta mal formada';
    }
  } catch {
    reason = controller.signal.aborted ? 'tiempo de espera agotado' : 'sin conexión';
  } finally {
    clearTimeout(timer);
  }
  const cached = await readCached(storage);
  if (cached) return cached;
  throw new RemoteConfigUnavailableError(reason);
}
