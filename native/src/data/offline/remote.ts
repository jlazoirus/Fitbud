// NAT-24 — acceso a Supabase para los repositorios de una cuenta.
import type { SyncRemote, SyncRemoteQuery } from '../../core';
import type { SessionClient } from '../session/controller';

/** Sin red, sin sesión o con otra cuenta abierta: no se puede leer ni guardar en el servidor. */
export class OfflineError extends Error {
  constructor() {
    super('Sin conexión con tu cuenta.');
  }
}

interface Reply<T> {
  data: T;
  error: { message: string } | null;
}
/** `signal` va en `.abortSignal()`, antes de `.maybeSingle()`. */
type Request<T> = (client: SessionClient, signal: AbortSignal) => PromiseLike<Reply<T>>;

export interface RemoteDeps {
  userId: string;
  getClient(): Promise<SessionClient>;
  isClosed(): boolean;
  timeoutMs?: number;
}

const PAGE = 1000;

export class Remote {
  constructor(private readonly deps: RemoteDeps) {}

  /**
   * Cliente con la sesión de esta cuenta. Sin sesión, RLS responde «vacío» sin error, y eso
   * no puede confundirse con que la persona no tenga datos.
   */
  private async client(): Promise<SessionClient> {
    if (this.deps.isClosed()) throw new OfflineError();
    const client = await this.deps.getClient();
    const { data } = await client.auth.getSession();
    if (this.deps.isClosed() || data.session?.user.id !== this.deps.userId) {
      throw new OfflineError();
    }
    return client;
  }

  async hasSession(): Promise<boolean> {
    try {
      await this.client();
      return true;
    } catch {
      return false;
    }
  }

  /** Con tiempo límite: una petición colgada no puede detener la sincronización. */
  async send<T>(build: Request<T>): Promise<Reply<T>> {
    const client = await this.client();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.deps.timeoutMs ?? 20000);
    try {
      return await build(client, controller.signal);
    } finally {
      clearTimeout(timer);
    }
  }

  async read<T>(build: Request<T>): Promise<T> {
    const { data, error } = await this.send(build);
    if (error) throw error;
    return data;
  }

  /** Todas las filas: Supabase corta cada respuesta en 1000. */
  async readAll<T>(table: string, orderBy: string): Promise<T[]> {
    const rows: T[] = [];
    for (;;) {
      const page = await this.read<unknown[] | null>((client, signal) =>
        client
          .from(table)
          .select('*')
          .order(orderBy)
          .range(rows.length, rows.length + PAGE - 1)
          .abortSignal(signal),
      );
      rows.push(...((page ?? []) as T[]));
      if ((page ?? []).length < PAGE) return rows;
    }
  }

  /** Puerto que espera `js/sync-queue.js`. */
  readonly sync: SyncRemote = {
    select: (table, query) =>
      this.send<unknown>((client, signal) => {
        const rows = client.from(table).select(query.columns ?? '*');
        applyFilters(rows, query);
        rows.abortSignal(signal);
        return query.single ? rows.maybeSingle() : rows;
      }),
    upsert: (table, row, options) =>
      this.send<unknown>((client, signal) =>
        client.from(table).upsert(row, options).abortSignal(signal),
      ),
    delete: (table, query) =>
      this.send<unknown>((client, signal) => {
        const rows = client.from(table).delete();
        applyFilters(rows, query);
        return rows.abortSignal(signal);
      }),
  };
}

interface Filterable {
  eq(column: string, value: unknown): unknown;
  gte(column: string, value: unknown): unknown;
  lte(column: string, value: unknown): unknown;
}

/** Los filtros de supabase-js se acumulan en el propio constructor de la consulta. */
function applyFilters(builder: Filterable, query: SyncRemoteQuery): void {
  for (const filter of ['eq', 'gte', 'lte'] as const) {
    for (const [column, value] of Object.entries(query[filter] ?? {})) {
      builder[filter](column, value);
    }
  }
}
