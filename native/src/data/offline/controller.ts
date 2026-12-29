// NAT-24 — abre los datos de la cuenta que inició sesión y los borra al cerrarla. Sin React;
// dependencias inyectadas.
import type { SessionStore } from '../session/encrypted-store';
import type { SessionClient, SessionState } from '../session/controller';
import type { UserDataOwner } from '../session/user-data';
import { Account, type AccountDeps } from './account';

export type DataState =
  | { status: 'closed' }
  | { status: 'opening' }
  /** El almacén seguro no responde; `retry()` o volver a la app lo intenta otra vez. */
  | { status: 'unavailable' }
  | { status: 'ready'; account: Account };

export interface DataDeps {
  session: {
    getState(): SessionState;
    subscribe(listener: () => void): () => void;
    getClient(): Promise<SessionClient>;
  };
  createStore(userId: string): SessionStore;
  isOnline(): boolean;
  /** Avisa al volver a la app o recuperar la conexión. */
  onWake(listener: () => void): () => void;
  now(): number;
  randomId(): string;
  resolvePlanVersionId?: AccountDeps['resolvePlanVersionId'];
}

export class DataController implements UserDataOwner {
  private state: DataState = { status: 'closed' };
  private account: Account | null = null;
  private closing: Promise<void> = Promise.resolve();
  private readonly stores = new Map<string, SessionStore>();
  private readonly listeners = new Set<() => void>();

  constructor(private readonly deps: DataDeps) {
    deps.session.subscribe(() => this.follow());
    deps.onWake(() => this.wake());
    this.follow();
  }

  getState = (): DataState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  private emit = () => {
    for (const listener of [...this.listeners]) listener();
  };

  private setState(next: DataState) {
    this.state = next;
    this.emit();
  }

  private follow() {
    const session = this.deps.session.getState();
    // Al cerrar sesión la cuenta sigue abierta hasta que `purge()` la borre: antes hay que
    // intentar subir lo pendiente.
    if (session.status === 'signing_out') return;
    if (session.status !== 'signed_in') this.detach();
    else if (this.account?.userId !== session.user.id) {
      this.detach();
      void this.open(session.user.id, session.user.email);
    }
  }

  private detach() {
    const { account } = this;
    if (!account) return;
    this.account = null;
    this.closing = account.close();
    this.setState({ status: 'closed' });
  }

  private storeFor(userId: string): SessionStore {
    let store = this.stores.get(userId);
    if (!store) {
      // Uno por cuenta mientras viva la app: así borrar espera a lo que esté escribiendo.
      store = this.deps.createStore(userId);
      this.stores.set(userId, store);
    }
    return store;
  }

  private async open(userId: string, email: string): Promise<void> {
    const { deps } = this;
    const account = new Account({
      userId,
      email,
      store: this.storeFor(userId),
      getClient: deps.session.getClient,
      isOnline: deps.isOnline,
      now: deps.now,
      randomId: deps.randomId,
      onChange: this.emit,
      resolvePlanVersionId: deps.resolvePlanVersionId,
    });
    this.account = account;
    this.setState({ status: 'opening' });
    try {
      await this.closing;
      await account.open();
    } catch {
      if (this.account === account) this.setState({ status: 'unavailable' });
      return;
    }
    if (this.account !== account) return;
    this.setState({ status: 'ready', account });
    await account.refresh();
  }

  private wake() {
    if (this.state.status === 'unavailable') this.retry();
    else if (this.state.status === 'ready') void this.state.account.refresh();
  }

  retry(): void {
    if (this.state.status !== 'unavailable') return;
    this.detach();
    this.follow();
  }

  // ---------- cierre de sesión (REQ-156) ----------

  async flush(userId: string): Promise<void> {
    if (this.state.status !== 'ready' || this.state.account.userId !== userId) return;
    await this.state.account.logs.sync();
  }

  async purge(userId: string): Promise<void> {
    if (this.account?.userId === userId) {
      this.account.seal();
      this.account = null;
      this.setState({ status: 'closed' });
    }
    await this.storeFor(userId).destroy();
  }
}
