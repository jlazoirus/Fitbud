// Usa el cliente real de Supabase sobre una red simulada: lo que se prueba es lo que queda
// guardado y lo que ve la persona, no llamadas a un doble del cliente.
import { AUTH_STORAGE_KEY, createSupabase } from '../supabase';
import { SessionController, type SessionDeps } from './controller';
import type { SessionStore } from './encrypted-store';
import { createMemoryStore } from './memory-store';
import { createUserDataRegistry } from './user-data';

const ANA = { id: 'ana', email: 'ana@example.com' };

type Reply = { status: number; body?: unknown } | 'offline';
type Server = (path: string, body: Record<string, unknown>) => Reply | undefined;

const jwt = (sub: string, exp: number) =>
  [{ alg: 'HS256', typ: 'JWT' }, { sub, exp }, 'firma']
    .map((part) => Buffer.from(JSON.stringify(part)).toString('base64url'))
    .join('.');

function sessionFor(user: { id: string; email: string }, metadata = {}, lifetime = 3600) {
  const expires = Math.floor(Date.now() / 1000) + lifetime;
  return {
    access_token: jwt(user.id, expires),
    refresh_token: `refresh-${user.id}`,
    token_type: 'bearer',
    expires_in: lifetime,
    expires_at: expires,
    user: { ...user, aud: 'authenticated', user_metadata: metadata, app_metadata: {} },
  };
}

const originalFetch = globalThis.fetch;
const controllers: SessionController[] = [];

function setup(server: Server = () => undefined, options: Partial<SessionDeps> = {}) {
  const calls: { path: string; body: Record<string, unknown> }[] = [];
  const phone = {
    store: createMemoryStore() as SessionStore,
    markers: createMemoryStore(),
    server,
  };
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
    const path = url.pathname + url.search;
    const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {};
    calls.push({ path, body });
    const reply = phone.server(path, body) ?? defaults(path, body);
    if (reply === 'offline') throw new TypeError('Network request failed');
    return new Response(reply.body === undefined ? null : JSON.stringify(reply.body), {
      status: reply.status,
      headers: { 'Content-Type': 'application/json', 'X-Supabase-Api-Version': '2024-01-01' },
    });
  }) as typeof fetch;

  const purge = jest.fn(async (_id: string) => undefined);
  const flush = jest.fn(async (_id: string) => undefined);
  /** Cada `launch` es la app abierta de nuevo sobre el mismo teléfono. */
  const launch = () => {
    const userData = createUserDataRegistry(phone.markers);
    userData.register({ purge, flush });
    const controller = new SessionController({
      store: phone.store,
      userData,
      authStorageKey: AUTH_STORAGE_KEY,
      createClient: async (storage) =>
        createSupabase(
          { supabase: { url: 'https://pruebas.supabase.co', publishableKey: 'publica' } },
          storage,
        ),
      flushTimeoutMs: 50,
      revokeTimeoutMs: 50,
      ...options,
    });
    controllers.push(controller);
    return controller;
  };
  return { phone, calls, purge, flush, launch };
}

function defaults(path: string, body: Record<string, unknown>): Reply {
  if (path.startsWith('/auth/v1/token?grant_type=password')) {
    return body.password === 'correcta'
      ? { status: 200, body: sessionFor(ANA) }
      : {
          status: 400,
          body: { code: 'invalid_credentials', message: 'Invalid login credentials' },
        };
  }
  if (path.startsWith('/auth/v1/token?grant_type=pkce')) {
    return { status: 200, body: sessionFor(ANA) };
  }
  if (path.startsWith('/auth/v1/user')) return { status: 200, body: sessionFor(ANA).user };
  if (path.startsWith('/auth/v1/logout')) return { status: 204 };
  if (path.startsWith('/rest/v1/profiles')) return { status: 200, body: [{ active: true }] };
  return { status: 200, body: {} };
}

const settled = () => new Promise((resolve) => setTimeout(resolve, 20));

afterEach(async () => {
  for (const controller of controllers.splice(0)) await controller.setForeground(false);
  globalThis.fetch = originalFetch;
});

describe('inicio de sesión y persistencia', () => {
  it('entra, y al abrir la app de nuevo sigue dentro aunque no haya red', async () => {
    const { phone, launch } = setup();
    const first = launch();
    await first.start();
    expect(first.getState()).toEqual({ status: 'signed_out' });
    await first.signIn(ANA.email, 'correcta');
    expect(first.getState()).toEqual({ status: 'signed_in', user: ANA });
    await first.setForeground(false);

    phone.server = () => 'offline';
    const second = launch();
    await second.start();
    expect(second.getState()).toEqual({ status: 'signed_in', user: ANA });
  });

  it('con el token vencido y sin red no expulsa a la persona', async () => {
    const { phone, launch } = setup(() => 'offline');
    await phone.store.setItem(AUTH_STORAGE_KEY, JSON.stringify(sessionFor(ANA, {}, -60)));
    const app = launch();
    await app.start();
    await settled();
    expect(app.getState()).toEqual({ status: 'signed_in', user: ANA });
    expect(await phone.store.getItem(AUTH_STORAGE_KEY)).not.toBeNull();
  });

  it('con credenciales incorrectas lanza el error y no guarda nada', async () => {
    const { phone, launch } = setup();
    const app = launch();
    await expect(app.signIn(ANA.email, 'otra')).rejects.toMatchObject({
      code: 'invalid_credentials',
    });
    expect(app.getState()).toEqual({ status: 'signed_out' });
    expect(await phone.store.getItem(AUTH_STORAGE_KEY)).toBeNull();
  });

  it('si el almacén seguro falla, avisa y permite reintentar sin perder la sesión', async () => {
    const { phone, launch } = setup();
    await phone.store.setItem(AUTH_STORAGE_KEY, JSON.stringify(sessionFor(ANA)));
    const read = phone.store.getItem;
    phone.store.getItem = async () => {
      throw new Error('teléfono bloqueado');
    };
    const app = launch();
    await app.start();
    expect(app.getState()).toEqual({ status: 'unavailable' });
    phone.store.getItem = read;
    await app.start();
    expect(app.getState()).toEqual({ status: 'signed_in', user: ANA });
  });
});

describe('cierre de sesión (REQ-156)', () => {
  it.each([
    ['con red', false],
    ['sin red', true],
  ])('%s deja el teléfono sin datos de la cuenta', async (_name, offline) => {
    const { phone, calls, purge, flush, launch } = setup();
    const app = launch();
    await app.signIn(ANA.email, 'correcta');
    if (offline) phone.server = () => 'offline';
    await app.signOut();
    expect(app.getState()).toEqual({ status: 'signed_out' });
    expect(flush).toHaveBeenCalledWith('ana');
    expect(purge).toHaveBeenCalledWith('ana');
    expect(calls.some(({ path }) => path.startsWith('/auth/v1/logout'))).toBe(true);
    expect(await phone.store.getItem(AUTH_STORAGE_KEY)).toBeNull();

    const again = launch();
    await again.start();
    expect(again.getState()).toEqual({ status: 'signed_out' });
  });

  it('un servidor que no responde no bloquea el cierre', async () => {
    const { phone, launch } = setup();
    const app = launch();
    await app.signIn(ANA.email, 'correcta');
    const reply = globalThis.fetch;
    globalThis.fetch = (() => new Promise(() => undefined)) as typeof fetch;
    await app.signOut();
    globalThis.fetch = reply;
    expect(app.getState()).toEqual({ status: 'signed_out' });
    expect(await phone.store.getItem(AUTH_STORAGE_KEY)).toBeNull();
  });

  it('si la app muere durante el borrado, lo termina al volver a abrirse', async () => {
    const { phone, purge, launch } = setup();
    const app = launch();
    await app.signIn(ANA.email, 'correcta');
    await app.setForeground(false);
    await createUserDataRegistry(phone.markers).markPending('ana');

    const again = launch();
    await again.start();
    expect(again.getState()).toEqual({ status: 'signed_out' });
    expect(purge).toHaveBeenCalledWith('ana');
    expect(await phone.store.getItem(AUTH_STORAGE_KEY)).toBeNull();
    expect(await createUserDataRegistry(phone.markers).pending()).toEqual([]);
  });

  it('no deja entrar a otra cuenta mientras quede algo de la anterior', async () => {
    const { purge, launch } = setup();
    const app = launch();
    await app.signIn(ANA.email, 'correcta');
    purge.mockRejectedValue(new Error('disco'));
    await app.signOut();
    expect(app.getState()).toEqual({ status: 'signed_out' });
    await expect(app.signIn('otra@example.com', 'correcta')).rejects.toThrow('disco');
    purge.mockResolvedValue(undefined);
    await app.signIn(ANA.email, 'correcta');
    expect(app.getState().status).toBe('signed_in');
  });

  it('una sesión revocada por el servidor también purga y lo explica', async () => {
    const { phone, purge, launch } = setup((path) =>
      path.includes('grant_type=refresh_token')
        ? { status: 400, body: { code: 'refresh_token_not_found', message: 'Not Found' } }
        : undefined,
    );
    await phone.store.setItem(AUTH_STORAGE_KEY, JSON.stringify(sessionFor(ANA, {}, -60)));
    const app = launch();
    await app.start();
    await settled();
    await settled();
    expect(app.getState()).toEqual({ status: 'signed_out', notice: 'session_ended' });
    expect(purge).toHaveBeenCalledWith('ana');
  });
});

describe('cuenta desactivada', () => {
  it('no entra, y se recupera cuando la reactivan', async () => {
    let active = false;
    const { launch } = setup((path) =>
      path.startsWith('/rest/v1/profiles') ? { status: 200, body: [{ active }] } : undefined,
    );
    const app = launch();
    const seen: string[] = [];
    app.subscribe(() => seen.push(app.getState().status));
    await app.signIn(ANA.email, 'correcta');
    expect(app.getState()).toEqual({ status: 'disabled', user: ANA });
    expect(seen).not.toContain('signed_in');
    active = true;
    await app.refreshAccount();
    expect(app.getState()).toEqual({ status: 'signed_in', user: ANA });
  });
});

describe('contraseña desde el correo', () => {
  const invite =
    'https://evolvapp.club/app/?auth=invite#' +
    `access_token=${jwt('ana', Math.floor(Date.now() / 1000) + 3600)}&refresh_token=r&type=invite`;

  it('recuperación: pide el correo con PKCE S256, canjea el código y vuelve a iniciar sesión', async () => {
    const { calls, launch, phone } = setup();
    const app = launch();
    await app.requestPasswordReset(ANA.email);
    const request = calls.find(({ path }) => path.startsWith('/auth/v1/recover'))!;
    expect(decodeURIComponent(request.path)).toContain('redirect_to=evolv://crear-contrasena');
    expect(request.body).toMatchObject({ code_challenge_method: 's256' });

    // La app pudo cerrarse mientras la persona leía el correo.
    await app.setForeground(false);
    const reopened = launch();
    await reopened.handleLink('evolv://crear-contrasena?code=abc');
    expect(reopened.getState()).toEqual({ status: 'password', reason: 'recovery', user: ANA });
    await reopened.setPassword('nueva-clave');
    expect(reopened.getState()).toEqual({ status: 'signed_out', notice: 'password_updated' });
    expect(await phone.store.getItem(AUTH_STORAGE_KEY)).toBeNull();
  });

  it('un código sin el verificador de este teléfono no abre sesión', async () => {
    const { launch } = setup();
    const app = launch();
    await app.handleLink('evolv://crear-contrasena?code=ajeno');
    expect(app.getState()).toEqual({ status: 'signed_out', notice: 'recovery_link_invalid' });
  });

  it('invitación: crear la contraseña deja a la persona dentro', async () => {
    const { calls, launch } = setup();
    const app = launch();
    await app.handleLink(invite);
    expect(app.getState()).toEqual({ status: 'password', reason: 'invite', user: ANA });
    await app.setPassword('mi-clave-1');
    expect(app.getState()).toEqual({ status: 'signed_in', user: ANA });
    expect(calls.some(({ body }) => body.password === 'mi-clave-1')).toBe(true);
    expect(await app.handleLink(invite)).toBe(false);
  });

  it('si la app se cierra antes de crearla, al volver la sigue pidiendo', async () => {
    const { launch } = setup();
    const app = launch();
    await app.handleLink(invite);
    await app.setForeground(false);
    const again = launch();
    await again.start();
    expect(again.getState()).toEqual({ status: 'password', reason: 'invite', user: ANA });
  });

  it('sin red el enlace no se gasta y se puede reintentar', async () => {
    const { phone, launch } = setup(() => 'offline');
    const app = launch();
    await app.handleLink(invite);
    expect(app.getState()).toEqual({ status: 'signed_out', notice: 'link_offline' });
    phone.server = () => undefined;
    await app.retryLink();
    expect(app.getState().status).toBe('password');
  });

  it('un enlace no reemplaza una sesión abierta', async () => {
    const { launch } = setup();
    const app = launch();
    await app.signIn(ANA.email, 'correcta');
    expect(await app.handleLink(invite)).toBe(false);
    expect(app.getState()).toEqual({ status: 'signed_in', user: ANA });
  });

  it('contraseña temporal: la cambia y limpia la marca (REQ-176)', async () => {
    const { calls, launch } = setup((path, body) =>
      path.includes('grant_type=password')
        ? { status: 200, body: sessionFor(ANA, { must_change_password: true }) }
        : path.startsWith('/auth/v1/user') && body.password
          ? { status: 200, body: sessionFor(ANA, { must_change_password: false }).user }
          : undefined,
    );
    const app = launch();
    await app.signIn(ANA.email, 'correcta');
    expect(app.getState()).toMatchObject({ status: 'password', reason: 'first_login' });
    await app.setPassword('mi-clave-1');
    expect(app.getState()).toEqual({ status: 'signed_in', user: ANA });
    expect(calls.find(({ body }) => body.password === 'mi-clave-1')!.body.data).toEqual({
      must_change_password: false,
    });
  });
});
