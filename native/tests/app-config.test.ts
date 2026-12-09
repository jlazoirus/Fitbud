import type { ConfigContext } from 'expo/config';
import appConfig from '../app.config';
import eas from '../eas.json';

const context = {
  config: {},
  projectRoot: '.',
  staticConfigPath: null,
  packageJsonPath: '',
} as ConfigContext;

describe('Configuración de builds y actualizaciones', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.EAS_PROJECT_ID;
    delete process.env.EXPO_OWNER;
    delete process.env.EAS_BUILD;
    delete process.env.APP_ENV;
    delete process.env.EAS_BUILD_PROFILE;
    process.env.EXPO_PUBLIC_API_BASE_URL = 'https://staging.evolvapp.club';
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('vincula por defecto el mismo proyecto verificado en el panel de Expo', () => {
    const config = appConfig(context);
    expect(config.owner).toBe('jlazo');
    expect(config.slug).toBe('evolv');
    expect(config.updates?.enabled).toBe(true);
    expect(config.updates?.url).toBe('https://u.expo.dev/8ca822d7-81ed-4428-969d-bbcd1f586b0b');
    expect(config.extra?.eas.projectId).toBe('8ca822d7-81ed-4428-969d-bbcd1f586b0b');
  });

  it('permite generar en EAS con la vinculación pública del repositorio', () => {
    process.env.EAS_BUILD = 'true';
    expect(appConfig(context).extra?.eas.projectId).toBe('8ca822d7-81ed-4428-969d-bbcd1f586b0b');
  });

  it('vincula los OTA al proyecto y a la huella del runtime del binario', () => {
    process.env.EAS_PROJECT_ID = '11111111-1111-4111-8111-111111111111';
    process.env.EXPO_OWNER = 'evolv-qa';
    process.env.EAS_BUILD = 'true';
    const config = appConfig(context);
    expect(config.updates?.enabled).toBe(true);
    expect(config.updates?.url).toBe(`https://u.expo.dev/${process.env.EAS_PROJECT_ID}`);
    expect(config.extra?.eas.projectId).toBe(process.env.EAS_PROJECT_ID);
    expect(config.runtimeVersion).toEqual({ policy: 'fingerprint' });
    expect(config.owner).toBe('evolv-qa');
  });

  it('compila SQLCipher en ambas plataformas sin activar biometría ni textos de captura', () => {
    const config = appConfig(context);
    expect(config.plugins).toContainEqual(['expo-sqlite', { useSQLCipher: true }]);
    expect(config.plugins).toContainEqual(['expo-secure-store', { faceIDPermission: false }]);
    expect(config.plugins).toContainEqual([
      'expo-image-picker',
      { photosPermission: false, cameraPermission: false, microphonePermission: false },
    ]);
    expect(config.ios?.infoPlist).toBeUndefined();
    expect(config.android?.permissions).toBeUndefined();
  });

  it.each([
    'CAMERA',
    'RECORD_AUDIO',
    'READ_EXTERNAL_STORAGE',
    'WRITE_EXTERNAL_STORAGE',
    'READ_MEDIA_IMAGES',
    'READ_MEDIA_VIDEO',
    'READ_MEDIA_AUDIO',
    'POST_NOTIFICATIONS',
    'RECEIVE_BOOT_COMPLETED',
    'VIBRATE',
    'USE_BIOMETRIC',
    'USE_FINGERPRINT',
    // La plantilla de prebuild lo agrega por omisión; ninguna función lo usa.
    'SYSTEM_ALERT_WINDOW',
  ])('bloquea el permiso %s hasta la tarea que lo use', (permission) => {
    expect(appConfig(context).android?.blockedPermissions).toContain(
      `android.permission.${permission}`,
    );
  });

  it('elimina permisos transitivos de FCM, badges y atribución mientras no se usan', () => {
    expect(appConfig(context).android?.blockedPermissions).toEqual(
      expect.arrayContaining([
        'android.permission.READ_APP_BADGE',
        'android.permission.WAKE_LOCK',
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
      ]),
    );
  });

  it.each(['', ' ', 'not-a-project-id', 'https://expo.dev/accounts/jlazo'])(
    'rechaza un projectId inválido (%s) antes de generar un binario',
    (projectId) => {
      process.env.EAS_PROJECT_ID = projectId;
      expect(() => appConfig(context)).toThrow('EAS_PROJECT_ID');
    },
  );

  it('rechaza un owner vacío o con formato de URL', () => {
    process.env.EXPO_OWNER = '';
    expect(() => appConfig(context)).toThrow('EXPO_OWNER');
    process.env.EXPO_OWNER = 'https://expo.dev/accounts/jlazo';
    expect(() => appConfig(context)).toThrow('EXPO_OWNER');
  });
});

describe('URL de la API por perfil (NAT-78)', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.EXPO_PUBLIC_API_BASE_URL;
    delete process.env.APP_ENV;
    delete process.env.EAS_BUILD_PROFILE;
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it('falla sin la variable, también en EAS', () => {
    expect(() => appConfig(context)).toThrow('Falta EXPO_PUBLIC_API_BASE_URL');
    process.env.EAS_BUILD = 'true';
    process.env.EXPO_PUBLIC_API_BASE_URL = '  ';
    expect(() => appConfig(context)).toThrow('Falta EXPO_PUBLIC_API_BASE_URL');
  });

  it('publica el origen en extra.apiBaseUrl', () => {
    process.env.EXPO_PUBLIC_API_BASE_URL = 'https://staging.evolvapp.club';
    expect(appConfig(context).extra?.apiBaseUrl).toBe('https://staging.evolvapp.club');
  });

  it.each([
    'http://evolvapp.club',
    'https://evolvapp.club/',
    'https://evolvapp.club/api',
    'https://evolvapp.club?x=1',
    'evolvapp.club',
    'ftp://evolvapp.club',
    'http://192.168.1.10:3000',
    'https://user@evolvapp.club',
  ])('rechaza %s: solo un origen https', (url) => {
    process.env.EXPO_PUBLIC_API_BASE_URL = url;
    expect(() => appConfig(context)).toThrow('EXPO_PUBLIC_API_BASE_URL debe ser un origen https');
  });

  it.each(['http://localhost:3000', 'http://127.0.0.1:8787', 'http://10.0.2.2:3000'])(
    'acepta %s para desarrollo local',
    (url) => {
      process.env.EXPO_PUBLIC_API_BASE_URL = url;
      expect(appConfig(context).extra?.apiBaseUrl).toBe(url);
    },
  );

  it('el perfil production exige https://evolvapp.club', () => {
    process.env.APP_ENV = 'production';
    process.env.EXPO_PUBLIC_API_BASE_URL = 'https://evolvapp.club';
    expect(appConfig(context).extra?.apiBaseUrl).toBe('https://evolvapp.club');

    for (const url of ['https://staging.evolvapp.club', 'http://localhost:3000', '']) {
      process.env.EXPO_PUBLIC_API_BASE_URL = url;
      expect(() => appConfig(context)).toThrow('EXPO_PUBLIC_API_BASE_URL');
    }
  });

  it('reconoce el perfil production de EAS aunque falte APP_ENV', () => {
    process.env.EAS_BUILD_PROFILE = 'production';
    process.env.EXPO_PUBLIC_API_BASE_URL = 'https://staging.evolvapp.club';
    expect(() => appConfig(context)).toThrow('perfil production');
  });

  it('eas.json fija producción solo en production; los demás perfiles no traen URL del repo', () => {
    expect(eas.build.production.env).toEqual({
      APP_ENV: 'production',
      EXPO_PUBLIC_API_BASE_URL: 'https://evolvapp.club',
    });
    for (const name of ['development', 'development-simulator', 'preview'] as const) {
      expect(JSON.stringify(eas.build[name])).not.toContain('EXPO_PUBLIC_API_BASE_URL');
    }
  });
});
