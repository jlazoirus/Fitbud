// NAT-23 — cliente Supabase de la app. La URL y la llave pública llegan de la
// configuración remota (NAT-78); la sesión se guarda en el almacén cifrado.
import 'react-native-url-polyfill/auto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { RemoteConfig } from '../config/remote-config';
import { installCrypto } from './session/crypto';
import type { KeyValueStore } from './session/encrypted-store';

export const AUTH_STORAGE_KEY = 'evolv.auth';

export function createSupabase(config: RemoteConfig, storage: KeyValueStore): SupabaseClient {
  installCrypto();
  return createClient(config.supabase.url, config.supabase.publishableKey, {
    auth: {
      storage,
      storageKey: AUTH_STORAGE_KEY,
      persistSession: true,
      autoRefreshToken: true,
      // Los enlaces los procesa la app (`session/links.ts`), no el cliente.
      detectSessionInUrl: false,
      flowType: 'pkce',
    },
  });
}
