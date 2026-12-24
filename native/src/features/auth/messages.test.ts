import { noAccountCopy } from './copy';
import { authErrorMessage, emailError, newPasswordErrors } from './messages';

const { noAccountCopy: androidCopy } =
  jest.requireActual<typeof import('./copy.android')>('./copy.android');

describe('textos de acceso', () => {
  it('nunca muestra el mensaje original del servidor (REQ-167)', () => {
    const raw = { name: 'AuthSessionMissingError', message: 'Auth session missing!' };
    expect(authErrorMessage(raw)).toBe('No pudimos completar la acción. Intenta de nuevo.');
    expect(authErrorMessage({ code: 'constructor' })).toBe(authErrorMessage(null));
    expect(authErrorMessage({ code: 'invalid_credentials', message: 'Invalid' })).toMatch(
      /no coinciden/,
    );
  });

  it('distingue la falta de conexión', () => {
    const offline = authErrorMessage({ code: 'remote_config_unavailable' });
    expect(offline).toMatch(/internet/);
    expect(authErrorMessage({ name: 'AuthRetryableFetchError' })).toBe(offline);
  });

  it('valida correo y contraseña como la web', () => {
    expect(emailError('')).toBe('Escribe tu correo');
    expect(emailError('ana@')).toBe('Revisa el formato del correo');
    expect(emailError('ana@example.com')).toBeUndefined();
    expect(newPasswordErrors('corta', 'corta')).toEqual({ password: 'Usa al menos 8 caracteres.' });
    expect(newPasswordErrors('suficiente', 'otra')).toEqual({
      confirmation: 'Las contraseñas no coinciden.',
    });
  });

  it('D-1: iOS no dice dónde crear la cuenta; Android lo informa sin enlace', () => {
    expect(noAccountCopy.lines.join(' ')).not.toMatch(/evolvapp|https?:|crea tu cuenta/i);
    expect(androidCopy.lines).toContain('Crea tu cuenta en evolvapp.club.');
    for (const copy of [noAccountCopy, androidCopy]) {
      expect([copy.title, ...copy.lines].join(' ')).not.toMatch(
        /precio|plan|compra|paga|suscri|gratis|https?:/i,
      );
    }
  });
});
