// NAT-78 — única fuente de la URL de la API, el cliente, la versión de la app y
// la actualización OTA activa. app.config.ts valida la URL al generar el build;
// aquí se lee de `extra` y se vuelve a comprobar que sea un origen.
import * as Application from 'expo-application';
import Constants from 'expo-constants';
import * as Updates from 'expo-updates';
import { Platform } from 'react-native';

export type NativeClient = 'ios' | 'android';

export interface AppEnv {
  /** Origen de la API, sin barra final. */
  apiBaseUrl: string;
  /** `null` en la vista web de desarrollo: no se identifica como app. */
  client: NativeClient | null;
  appVersion: string;
  /** Id de la actualización OTA en uso; `null` con el JavaScript embebido. */
  updateId: string | null;
}

export interface EnvSources {
  extra: unknown;
  platform: string;
  nativeVersion: string | null | undefined;
  configVersion: string | null | undefined;
  updateId: string | null | undefined;
}

const ORIGIN = /^https?:\/\/[^/?#\s]+$/;

export function readAppEnv(sources: EnvSources): AppEnv {
  const extra = (sources.extra ?? {}) as { apiBaseUrl?: unknown };
  const apiBaseUrl = typeof extra.apiBaseUrl === 'string' ? extra.apiBaseUrl.trim() : '';
  if (!ORIGIN.test(apiBaseUrl)) {
    throw new Error('Configuración inválida: falta extra.apiBaseUrl (EXPO_PUBLIC_API_BASE_URL).');
  }
  const client =
    sources.platform === 'ios' || sources.platform === 'android' ? sources.platform : null;
  return {
    apiBaseUrl,
    client,
    appVersion: sources.nativeVersion || sources.configVersion || '0.0.0',
    updateId: sources.updateId || null,
  };
}

let current: AppEnv | null = null;

export function getAppEnv(): AppEnv {
  current ??= readAppEnv({
    extra: Constants.expoConfig?.extra,
    platform: Platform.OS,
    nativeVersion: Application.nativeApplicationVersion,
    configVersion: Constants.expoConfig?.version,
    updateId: Updates.updateId,
  });
  return current;
}

/** Cabeceras con las que la app se identifica ante `/api/*` (NAT-10). */
export function apiHeaders(env: AppEnv): Record<string, string> {
  if (!env.client) return {};
  return { 'X-Evolv-Client': env.client, 'X-Evolv-App-Version': env.appVersion };
}
