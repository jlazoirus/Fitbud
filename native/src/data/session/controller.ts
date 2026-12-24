// NAT-23 — ciclo de vida de la sesión: arranque sin red, inicio, contraseña desde el
// correo, cuenta desactivada y cierre con purga. Sin React; dependencias inyectadas.
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  createStoreHandle,
  type KeyValueStore,
  type SessionStore,
  type StoreHandle,
} from './encrypted-store';
import { parseAuthLink, RECOVERY_REDIRECT, type PasswordMode } from './links';
import type { UserDataRegistry } from './user-data';

export interface SessionUser {
  id: string;
  email: string;
}

/** `first_login`: contraseña temporal creada por el equipo (REQ-176). */
export type PasswordReason = PasswordMode | 'first_login';

export type SessionNotice =
  | 'recovery_link_invalid'
  | 'invite_link_invalid'
  | 'link_offline'
  | 'password_updated'
  | 'session_ended';

export type SessionState =
  | { status: 'loading' }
  /** El almacén seguro no responde; se puede reintentar con `start()`. */
  | { status: 'unavailable' }
  | { status: 'signed_out'; notice?: SessionNotice }
  | { status: 'opening_link' }
  | { status: 'password'; reason: PasswordReason; user: SessionUser }
  | { status: 'disabled'; user: SessionUser }
  | { status: 'signed_in'; user: SessionUser }
  | { status: 'signing_out' };

export type SessionClient = Pick<SupabaseClient, 'auth' | 'from'>;

export interface SessionDeps {
  store: SessionStore;
  userData: UserDataRegistry;
  /** Lee la configuración remota y crea el cliente sobre `storage`. */
  createClient(storage: KeyValueStore): Promise<SessionClient>;
  authStorageKey: string;
  flushTimeoutMs?: number;
  revokeTimeoutMs?: number;
}

const PASSWORD_KEY = 'evolv.password-mode';

interface AuthUser {
  id: string;
  email?: string;
  user_metadata?: Record<string, unknown>;
}

interface Connection {
  client: SessionClient;
  dispose(): void;
}

const toUser = (user: AuthUser): SessionUser => ({ id: user.id, email: user.email ?? '' });
const isTemporaryPassword = (user: AuthUser) => user.user_metadata?.must_change_password === true;

function within(ms: number, task: Promise<unknown>): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    const done = () => {
      clearTimeout(timer);
      resolve();
    };
    task.then(done, done);
  });
}

function parseStoredUser(raw: string | null): AuthUser | null {
  if (!raw) return null;
  try {
    const saved = JSON.parse(raw) as { refresh_token?: unknown; user?: AuthUser | null };
    return saved.refresh_token && typeof saved.user?.id === 'string' ? saved.user : null;
  } catch {
    return null;
  }
}

const isOffline = (error: unknown) =>
  (error as { name?: string } | null)?.name === 'AuthRetryableFetchError' ||
  (error as { code?: string } | null)?.code === 'remote_config_unavailable';

export class SessionController {
  private state: SessionState = { status: 'loading' };
  private readonly listeners = new Set<() => void>();
  private readonly handledLinks = new Set<string>();
  private connecting: Promise<Connection> | null = null;
  private storage: StoreHandle | null = null;
  private entering = false;
  private unopenedLink: string | null = null;
  private starting: Promise<void> | null = null;
  private closing: Promise<void> | null = null;
  private active = true;

  constructor(private readonly deps: SessionDeps) {}

  getState = (): SessionState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  private setState(next: SessionState) {
    this.state = next;
    for (const listener of [...this.listeners]) listener();
  }

  private currentUser(): SessionUser | null {
    return 'user' in this.state ? this.state.user : null;
  }

  /**
   * Restaura la sesión guardada sin esperar a la red. Repetible: solo hace algo la
   * primera vez o si el almacén seguro no respondió.
   */
  start(): Promise<void> {
    if (this.state.status !== 'loading' && this.state.status !== 'unavailable') {
      return Promise.resolve();
    }
    this.starting ??= this.restore().finally(() => {
      this.starting = null;
    });
    return this.starting;
  }

  private async restore(): Promise<void> {
    const { store, authStorageKey } = this.deps;
    this.setState({ status: 'loading' });
    try {
      await this.finishPendingPurge();
      const user = parseStoredUser(await store.getItem(authStorageKey));
      if (!user) {
        this.setState({ status: 'signed_out' });
        return;
      }
      const reason = (await store.getItem(PASSWORD_KEY)) as PasswordMode | null;
      this.enter(user, reason);
    } catch {
      this.setState({ status: 'unavailable' });
      return;
    }
    // En segundo plano: renueva el token y comprueba que la cuenta siga activa.
    void this.refreshAccount();
  }

  /** Un cierre anterior quedó a medias: se termina antes de mostrar o guardar nada. */
  private async finishPendingPurge(): Promise<void> {
    if (!(await this.deps.userData.pending()).length) return;
    await this.deps.store.destroy();
    await this.deps.userData.purgePending();
  }

  private enter(user: AuthUser, reason: PasswordReason | null) {
    const pending = reason ?? (isTemporaryPassword(user) ? 'first_login' : null);
    this.setState(
      pending
        ? { status: 'password', reason: pending, user: toUser(user) }
        : { status: 'signed_in', user: toUser(user) },
    );
  }

  /** Cliente autenticado para los repositorios. Lanza si aún no hay configuración ni red. */
  async getClient(): Promise<SessionClient> {
    return (await this.connect()).client;
  }

  private connect(): Promise<Connection> {
    if (this.connecting) return this.connecting;
    const storage = createStoreHandle(this.deps.store);
    this.storage = storage;
    const attempt: Promise<Connection> = this.deps.createClient(storage).then(
      (client) => {
        const { data } = client.auth.onAuthStateChange((event, session) => {
          // Sin `await` aquí: auth-js mantiene su cola ocupada durante el aviso.
          if (this.connecting !== attempt || this.closing) return;
          if (event === 'SIGNED_OUT') void this.close('session_ended', false);
          else if (session?.user) this.syncUser(session.user);
        });
        const connection: Connection = {
          client,
          dispose: () => {
            data.subscription.unsubscribe();
            void client.auth.stopAutoRefresh();
          },
        };
        if (this.connecting !== attempt) connection.dispose();
        else if (!this.active) void client.auth.stopAutoRefresh();
        return connection;
      },
      (error: unknown) => {
        // Sin configuración todavía: el próximo intento vuelve a pedirla.
        if (this.connecting === attempt) this.connecting = null;
        throw error;
      },
    );
    this.connecting = attempt;
    return attempt;
  }

  private syncUser(user: AuthUser) {
    const { state } = this;
    if (!('user' in state) || state.user.id !== user.id) return;
    const email = user.email ?? '';
    if (email !== state.user.email) this.setState({ ...state, user: { id: user.id, email } });
  }

  /** `null` si no se pudo saber: sin red se conserva el estado y RLS sigue mandando. */
  private async isActive(client: SessionClient, userId: string): Promise<boolean | null> {
    try {
      const { data, error } = await client
        .from('profiles')
        .select('active')
        .eq('id', userId)
        .maybeSingle();
      return error || !data ? null : data.active !== false;
    } catch {
      return null;
    }
  }

  /** Vuelve a comprobar la cuenta (al arrancar, al volver a primer plano, «Reintentar»). */
  async refreshAccount(): Promise<void> {
    const user = this.currentUser();
    if (!user) return;
    let active: boolean | null = null;
    try {
      active = await this.isActive(await this.getClient(), user.id);
    } catch {
      return;
    }
    const { state } = this;
    if (active == null || !('user' in state) || state.user.id !== user.id) return;
    if (!active) this.setState({ status: 'disabled', user: state.user });
    else if (state.status === 'disabled') await this.restoreEnabled();
  }

  private async restoreEnabled(): Promise<void> {
    const user = parseStoredUser(await this.deps.store.getItem(this.deps.authStorageKey));
    const reason = (await this.deps.store.getItem(PASSWORD_KEY)) as PasswordMode | null;
    if (user && this.state.status === 'disabled') this.enter(user, reason);
  }

  /** Renovación de tokens solo en primer plano. */
  async setForeground(active: boolean): Promise<void> {
    this.active = active;
    const connection = await this.connecting?.catch(() => null);
    if (connection && this.active === active) {
      await (active
        ? connection.client.auth.startAutoRefresh()
        : connection.client.auth.stopAutoRefresh());
    }
    if (active) await this.refreshAccount();
  }

  /** Entra tras autenticar; una cuenta desactivada nunca llega a verse por dentro. */
  private async admit(
    client: SessionClient,
    user: AuthUser,
    reason: PasswordMode | null,
  ): Promise<void> {
    const active = await this.isActive(client, user.id);
    if (active === false) this.setState({ status: 'disabled', user: toUser(user) });
    else this.enter(user, reason);
  }

  async signIn(email: string, password: string): Promise<void> {
    await this.start();
    if (this.state.status !== 'signed_out' || this.entering) return;
    this.entering = true;
    try {
      await this.finishPendingPurge();
      const client = await this.getClient();
      await this.deps.store.removeItem(PASSWORD_KEY);
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw error;
      await this.admit(client, data.user, null);
    } finally {
      this.entering = false;
    }
  }

  async requestPasswordReset(email: string): Promise<void> {
    await this.start();
    const client = await this.getClient();
    const { error } = await client.auth.resetPasswordForEmail(email, {
      redirectTo: RECOVERY_REDIRECT,
    });
    if (error) throw error;
  }

  /**
   * Procesa un enlace de correo. Con una sesión abierta se ignora: cambiar de cuenta exige
   * cerrar sesión antes. Devuelve si el enlace era para la sesión.
   */
  async handleLink(url: string): Promise<boolean> {
    const link = parseAuthLink(url);
    if (!link || this.handledLinks.has(url)) return false;
    this.handledLinks.add(url);
    await this.start();
    if (this.state.status !== 'signed_out' || this.entering) return false;

    const invalid: SessionNotice =
      link.mode === 'invite' ? 'invite_link_invalid' : 'recovery_link_invalid';
    if (link.kind === 'error') {
      this.setState({ status: 'signed_out', notice: invalid });
      return true;
    }

    this.setState({ status: 'opening_link' });
    try {
      await this.finishPendingPurge();
      const client = await this.getClient();
      // Antes de guardar la sesión: si la app se cierra aquí, al volver aún pide la contraseña.
      await this.deps.store.setItem(PASSWORD_KEY, link.mode);
      const { data, error } =
        link.kind === 'code'
          ? await client.auth.exchangeCodeForSession(link.code)
          : await client.auth.setSession({
              access_token: link.accessToken,
              refresh_token: link.refreshToken,
            });
      if (error) throw error;
      if (!data.user) throw new Error('Enlace sin sesión.');
      await this.admit(client, data.user, link.mode);
    } catch (error) {
      const offline = isOffline(error);
      // Sin red el enlace no se gastó: `retryLink()` lo vuelve a intentar.
      if (offline) {
        this.handledLinks.delete(url);
        this.unopenedLink = url;
      }
      await this.deps.store.removeItem(PASSWORD_KEY).catch(() => undefined);
      this.setState({ status: 'signed_out', notice: offline ? 'link_offline' : invalid });
    }
    return true;
  }

  async retryLink(): Promise<void> {
    const url = this.unopenedLink;
    this.unopenedLink = null;
    if (url) await this.handleLink(url);
  }

  /**
   * Guarda la contraseña nueva. Tras una recuperación se vuelve a iniciar sesión, como en la
   * web; con invitación, compra o contraseña temporal la persona sigue dentro.
   */
  async setPassword(password: string): Promise<void> {
    const { state } = this;
    if (state.status !== 'password') return;
    const client = await this.getClient();
    const { data, error } = await client.auth.updateUser(
      state.reason === 'first_login'
        ? { password, data: { must_change_password: false } }
        : { password },
    );
    if (error) {
      if (error.name !== 'AuthSessionMissingError') throw error;
      await this.close(
        state.reason === 'first_login'
          ? 'session_ended'
          : state.reason === 'invite'
            ? 'invite_link_invalid'
            : 'recovery_link_invalid',
        false,
      );
      return;
    }
    if (state.reason === 'recovery') {
      await this.close('password_updated', true);
      return;
    }
    await this.deps.store.removeItem(PASSWORD_KEY);
    if (this.state.status === 'password') this.enter(data.user, null);
  }

  /** Cierra la sesión en este teléfono y borra lo de la cuenta, también sin red. */
  signOut(): Promise<void> {
    return this.close(undefined, true);
  }

  private close(notice: SessionNotice | undefined, revoke: boolean): Promise<void> {
    this.closing ??= this.closeSession(notice, revoke).finally(() => {
      this.closing = null;
    });
    return this.closing;
  }

  private async closeSession(notice: SessionNotice | undefined, revoke: boolean): Promise<void> {
    const user = this.currentUser();
    if (!user) return;
    const { store, userData, flushTimeoutMs = 5000, revokeTimeoutMs = 4000 } = this.deps;
    const connecting = this.connecting;
    this.setState({ status: 'signing_out' });

    if (revoke) await within(flushTimeoutMs, userData.flush(user.id));
    // Desde la marca, cualquier corte se completa al volver a abrir la app.
    let marked = true;
    try {
      await userData.markPending(user.id);
    } catch {
      marked = false;
    }
    if (revoke && connecting) {
      await within(
        revokeTimeoutMs,
        connecting.then(({ client }) => client.auth.signOut({ scope: 'local' })),
      );
    }
    // Sellar antes de borrar: nada que llegue tarde vuelve a escribir la sesión.
    this.storage?.seal();
    this.storage = null;
    this.connecting = null;
    connecting?.then(
      (connection) => connection.dispose(),
      () => undefined,
    );
    try {
      await store.destroy();
      await userData.purgePending();
    } catch {
      // Con la marca puesta se reintenta antes del próximo inicio de sesión o arranque.
      if (!marked) {
        this.setState({ status: 'unavailable' });
        return;
      }
    }
    this.setState(notice ? { status: 'signed_out', notice } : { status: 'signed_out' });
  }
}
