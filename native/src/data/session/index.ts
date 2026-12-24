// NAT-23 — sesión única de la app, conectada a las piezas reales del teléfono.
import { apiHeaders, getAppEnv } from '../../config/env';
import { loadRemoteConfig } from '../../config/remote-config';
import { AUTH_STORAGE_KEY, createSupabase } from '../supabase';
import { SessionController } from './controller';
import { createSessionStore, markerStore } from './platform-storage';
import { createUserDataRegistry } from './user-data';

/** Los repositorios por usuario se registran aquí para que cerrar sesión los borre. */
export const userData = createUserDataRegistry(markerStore);

export const session = new SessionController({
  store: createSessionStore(),
  userData,
  authStorageKey: AUTH_STORAGE_KEY,
  createClient: async (storage) => {
    const env = getAppEnv();
    const { config } = await loadRemoteConfig({
      apiBaseUrl: env.apiBaseUrl,
      headers: apiHeaders(env),
      storage,
      fetch: (url, init) => fetch(url, init),
      now: Date.now,
    });
    return createSupabase(config, storage);
  },
});

export { SessionProvider, useSession } from './SessionProvider';
export type { PasswordReason, SessionNotice, SessionState, SessionUser } from './controller';
export type { UserDataOwner } from './user-data';
