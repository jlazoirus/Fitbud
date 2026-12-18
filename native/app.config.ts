import type { ConfigContext, ExpoConfig } from 'expo/config';

// NAT-78 — origen de la API por perfil. Solo el origen (sin ruta ni barra final);
// https salvo loopback en desarrollo, y exactamente producción en `production`.
const PRODUCTION_API_BASE_URL = 'https://evolvapp.club';
// Servidor o API simulada en la misma máquina, el simulador de iOS o el emulador de Android.
const LOOPBACK_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)(:\d{1,5})?$/;
const HTTPS_ORIGIN =
  /^https:\/\/[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*(:\d{1,5})?$/;

export function apiBaseUrlFor(env: Record<string, string | undefined>): string {
  const value = (env.EXPO_PUBLIC_API_BASE_URL ?? '').trim();
  const production = env.APP_ENV === 'production' || env.EAS_BUILD_PROFILE === 'production';
  if (!value) {
    throw new Error(
      'Falta EXPO_PUBLIC_API_BASE_URL: define el origen de la API de este perfil (ver native/.env.example).',
    );
  }
  if (production && value !== PRODUCTION_API_BASE_URL) {
    throw new Error(
      `EXPO_PUBLIC_API_BASE_URL del perfil production debe ser ${PRODUCTION_API_BASE_URL}.`,
    );
  }
  if (!HTTPS_ORIGIN.test(value) && !LOOPBACK_ORIGIN.test(value)) {
    throw new Error(
      'EXPO_PUBLIC_API_BASE_URL debe ser un origen https sin ruta (p. ej. https://evolvapp.club), o http://localhost en desarrollo.',
    );
  }
  return value;
}

export default function appConfig({ config }: ConfigContext): ExpoConfig {
  // Identificadores públicos del proyecto creado y verificado en Expo (NAT-29).
  const projectId = (process.env.EAS_PROJECT_ID ?? '8ca822d7-81ed-4428-969d-bbcd1f586b0b').trim();
  const owner = (process.env.EXPO_OWNER ?? 'jlazo').trim();

  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(projectId)) {
    throw new Error('EAS_PROJECT_ID debe ser el UUID público del proyecto de Expo.');
  }
  if (!/^[a-z0-9][a-z0-9_-]*$/i.test(owner)) {
    throw new Error('EXPO_OWNER debe ser el nombre de la cuenta o equipo de Expo.');
  }
  // NAT-78: cada perfil declara su servidor; sin valor no se genera nada.
  const apiBaseUrl = apiBaseUrlFor(process.env);

  return {
    ...config,
    name: 'Evolv',
    slug: 'evolv',
    owner,
    version: '0.1.0',
    scheme: 'evolv',
    orientation: 'portrait',
    userInterfaceStyle: 'dark',
    backgroundColor: '#101010',
    icon: './assets/evolv.png',
    platforms: ['ios', 'android', 'web'],
    ios: {
      bundleIdentifier: process.env.IOS_BUNDLE_IDENTIFIER || 'club.evolvapp.app',
      supportsTablet: true,
      buildNumber: '1',
    },
    android: {
      package: process.env.ANDROID_PACKAGE_NAME || 'club.evolvapp.app',
      versionCode: 1,
      // NAT-73: instaladas pero aún sin uso. Cada feature habilita solo lo que necesita.
      blockedPermissions: [
        'android.permission.CAMERA',
        'android.permission.RECORD_AUDIO',
        'android.permission.READ_EXTERNAL_STORAGE',
        'android.permission.WRITE_EXTERNAL_STORAGE',
        'android.permission.READ_MEDIA_IMAGES',
        'android.permission.READ_MEDIA_VIDEO',
        'android.permission.READ_MEDIA_AUDIO',
        'android.permission.POST_NOTIFICATIONS',
        'android.permission.RECEIVE_BOOT_COMPLETED',
        'android.permission.VIBRATE',
        'android.permission.USE_BIOMETRIC',
        'android.permission.USE_FINGERPRINT',
        'android.permission.READ_APP_BADGE',
        'android.permission.WAKE_LOCK',
        // Lo agrega la plantilla de prebuild; mostrar sobre otras apps no se usa.
        'android.permission.SYSTEM_ALERT_WINDOW',
        'com.anddoes.launcher.permission.UPDATE_COUNT',
        'com.android.launcher.permission.INSTALL_SHORTCUT',
        'com.android.launcher.permission.READ_SETTINGS',
        'com.android.launcher.permission.UNINSTALL_SHORTCUT',
        'com.android.launcher.permission.WRITE_SETTINGS',
        'com.google.android.c2dm.permission.RECEIVE',
        'com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE',
        'com.htc.launcher.permission.READ_SETTINGS',
        'com.htc.launcher.permission.UPDATE_SHORTCUT',
        'com.huawei.android.launcher.permission.CHANGE_BADGE',
        'com.huawei.android.launcher.permission.READ_SETTINGS',
        'com.huawei.android.launcher.permission.WRITE_SETTINGS',
        'com.majeur.launcher.permission.UPDATE_BADGE',
        'com.oppo.launcher.permission.READ_SETTINGS',
        'com.oppo.launcher.permission.WRITE_SETTINGS',
        'com.sec.android.provider.badge.permission.READ',
        'com.sec.android.provider.badge.permission.WRITE',
        'com.sonyericsson.home.permission.BROADCAST_BADGE',
        'com.sonymobile.home.permission.PROVIDER_INSERT_BADGE',
        'me.everything.badger.permission.BADGE_COUNT_READ',
        'me.everything.badger.permission.BADGE_COUNT_WRITE',
      ],
    },
    web: { bundler: 'metro', output: 'single', favicon: './assets/evolv.png' },
    plugins: [
      'expo-router',
      ['expo-sqlite', { useSQLCipher: true }],
      ['expo-secure-store', { faceIDPermission: false }],
      'expo-image',
      'expo-sharing',
      'expo-web-browser',
      'expo-localization',
      [
        'expo-image-picker',
        { photosPermission: false, cameraPermission: false, microphonePermission: false },
      ],
      [
        'expo-splash-screen',
        { backgroundColor: '#101010', image: './assets/evolv.png', imageWidth: 120 },
      ],
    ],
    runtimeVersion: { policy: 'fingerprint' },
    updates: {
      enabled: true,
      url: `https://u.expo.dev/${projectId}`,
    },
    extra: {
      eas: { projectId },
      apiBaseUrl,
    },
  };
}
