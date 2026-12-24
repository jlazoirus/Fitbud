import { parseAuthLink, RECOVERY_REDIRECT } from './links';

const tokens = 'access_token=a&refresh_token=r';

describe('enlaces de correo', () => {
  it('acepta el código de recuperación en el esquema propio', () => {
    const link = { kind: 'code', mode: 'recovery', code: 'abc' };
    expect(parseAuthLink(`${RECOVERY_REDIRECT}?code=abc`)).toEqual(link);
    expect(parseAuthLink('evolv:///crear-contrasena/?code=abc')).toEqual(link);
  });

  it('nunca acepta tokens por el esquema propio', () => {
    expect(parseAuthLink(`${RECOVERY_REDIRECT}#${tokens}&type=recovery`)).toBeNull();
    expect(parseAuthLink(`${RECOVERY_REDIRECT}?${tokens}&type=invite`)).toBeNull();
  });

  it('acepta invitación y recuperación desde el dominio verificado', () => {
    expect(parseAuthLink(`https://evolvapp.club/app/?auth=invite#${tokens}&type=invite`)).toEqual({
      kind: 'session',
      mode: 'invite',
      accessToken: 'a',
      refreshToken: 'r',
    });
    expect(parseAuthLink(`https://evolvapp.club/#${tokens}&type=recovery`)).toMatchObject({
      mode: 'recovery',
    });
  });

  it('reconoce enlaces vencidos', () => {
    const error = 'error=access_denied&error_code=otp_expired';
    expect(parseAuthLink(`https://evolvapp.club/app/?auth=invite#${error}`)).toEqual({
      kind: 'error',
      mode: 'invite',
    });
    expect(parseAuthLink(`${RECOVERY_REDIRECT}?${error}#${error}`)).toEqual({
      kind: 'error',
      mode: 'recovery',
    });
  });

  it.each([
    'evolv://hoy?code=abc',
    'evolv://crear-contrasena',
    `http://evolvapp.club/?auth=invite#${tokens}`,
    `https://evolvapp.club.example.com/?auth=invite#${tokens}`,
    `https://example.com/?auth=invite#${tokens}`,
    `https://evolvapp.club/#${tokens}&type=magiclink`,
    'no es un enlace',
  ])('ignora %s', (url) => expect(parseAuthLink(url)).toBeNull());
});
