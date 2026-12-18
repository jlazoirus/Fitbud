import { apiHeaders, readAppEnv, type EnvSources } from './env';

const base: EnvSources = {
  extra: { apiBaseUrl: 'https://evolvapp.club' },
  platform: 'ios',
  nativeVersion: '0.1.0',
  configVersion: '0.1.0',
  updateId: null,
};

describe('Entorno de la app (NAT-78)', () => {
  it('reúne URL, cliente, versión y actualización desde una sola fuente', () => {
    expect(
      readAppEnv({ ...base, platform: 'android', nativeVersion: '1.2.0', updateId: 'abc-123' }),
    ).toEqual({
      apiBaseUrl: 'https://evolvapp.club',
      client: 'android',
      appVersion: '1.2.0',
      updateId: 'abc-123',
    });
  });

  it('usa la versión de la configuración si la nativa no está disponible', () => {
    expect(readAppEnv({ ...base, nativeVersion: null }).appVersion).toBe('0.1.0');
  });

  it.each([
    undefined,
    {},
    { apiBaseUrl: '' },
    { apiBaseUrl: 'https://evolvapp.club/api' },
    { apiBaseUrl: 42 },
  ])('falla si extra.apiBaseUrl no es un origen (%p)', (extra) => {
    expect(() => readAppEnv({ ...base, extra })).toThrow('extra.apiBaseUrl');
  });

  it('identifica solo a iOS y Android ante la API', () => {
    expect(apiHeaders(readAppEnv(base))).toEqual({
      'X-Evolv-Client': 'ios',
      'X-Evolv-App-Version': '0.1.0',
    });
    const web = readAppEnv({ ...base, platform: 'web' });
    expect(web.client).toBeNull();
    expect(apiHeaders(web)).toEqual({});
  });
});
