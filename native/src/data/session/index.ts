// NAT-23 — sesión única de la app, conectada a las piezas reales del teléfono.
import { randomUUID } from 'expo-crypto';
import { apiHeaders, getAppEnv } from '../../config/env';
import { loadRemoteConfig } from '../../config/remote-config';
import { DataController } from '../offline/controller';
import { isOnline, onWake } from '../offline/platform';
import { AUTH_STORAGE_KEY, createSupabase } from '../supabase';
import { SessionController } from './controller';
import { createSessionStore, createUserStore, markerStore } from './platform-storage';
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

/**
 * Datos de la cuenta abierta (NAT-24). Se crea junto a la sesión y no en las pantallas: su
 * borrado debe estar registrado antes de que `start()` termine un cierre a medias.
 */
export const data = new DataController({
  session,
  createStore: createUserStore,
  isOnline,
  onWake,
  now: Date.now,
  randomId: randomUUID,
});
userData.register(data);

export { SessionProvider, useSession } from './SessionProvider';
export type { PasswordReason, SessionNotice, SessionState, SessionUser } from './controller';
export type { UserDataOwner } from './user-data';
