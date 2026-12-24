// NAT-23 — enlaces de correo que abren la app.
//
// - `evolv://crear-contrasena?code=…`: recuperación pedida desde este teléfono (PKCE).
//   El código solo sirve con el verificador guardado aquí.
// - `https://evolvapp.club/…?auth=invite|recovery#access_token=…`: correos de compra,
//   invitación o recuperación pedida en la web, cuando NAT-12 active los Universal Links.
//
// Un esquema propio lo puede abrir cualquier app o página. Por eso `evolv://` nunca acepta
// tokens: meterían a la persona en una cuenta ajena.

export type PasswordMode = 'recovery' | 'invite';

export type AuthLink =
  | { kind: 'code'; mode: 'recovery'; code: string }
  | { kind: 'session'; mode: PasswordMode; accessToken: string; refreshToken: string }
  | { kind: 'error'; mode: PasswordMode };

export const RECOVERY_REDIRECT = 'evolv://crear-contrasena';

const WEB_HOSTS = new Set(['evolvapp.club', 'www.evolvapp.club']);
const LINK = /^([a-z][a-z0-9+.-]*):\/\/([^/?#]*)([^?#]*)(?:\?([^#]*))?(?:#(.*))?$/i;

export function parseAuthLink(raw: string): AuthLink | null {
  const match = LINK.exec(raw);
  if (!match) return null;
  const [, scheme = '', host = '', path = '', query = '', hash = ''] = match;
  const search = new URLSearchParams(query);
  const fragment = new URLSearchParams(hash);
  const read = (name: string) => search.get(name) ?? fragment.get(name);

  const own = scheme.toLowerCase() === 'evolv';
  if (own) {
    // `evolv://crear-contrasena` y `evolv:///crear-contrasena` son la misma ruta.
    if (`${host}${path}`.replace(/^\/+|\/+$/g, '') !== 'crear-contrasena') return null;
    if (read('error') || read('error_code')) return { kind: 'error', mode: 'recovery' };
    const code = search.get('code');
    return code ? { kind: 'code', mode: 'recovery', code } : null;
  }

  if (scheme.toLowerCase() !== 'https' || !WEB_HOSTS.has(host.toLowerCase())) return null;
  const declared = search.get('auth') ?? read('type');
  if (declared !== 'invite' && declared !== 'recovery') return null;
  if (read('error') || read('error_code')) return { kind: 'error', mode: declared };
  const accessToken = fragment.get('access_token');
  const refreshToken = fragment.get('refresh_token');
  return accessToken && refreshToken
    ? { kind: 'session', mode: declared, accessToken, refreshToken }
    : null;
}
