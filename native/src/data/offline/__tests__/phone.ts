// Servidor y teléfono simulados para las pruebas de NAT-24. El cliente es el real de
// Supabase sobre un `fetch` que interpreta las consultas de PostgREST que usa la app.
import { createClient } from '@supabase/supabase-js';
import type { SessionClient, SessionState } from '../../session/controller';
import type { SessionStore } from '../../session/encrypted-store';
import { createMemoryStore } from '../../session/memory-store';
import type { Account } from '../account';
import { DataController } from '../controller';

type Row = Record<string, unknown>;

export const CYCLE_START = '2026-11-02';

export function createServer() {
  const tables: Record<string, Row[]> = {
    profiles: [],
    day_log: [],
    weight_log: [],
    plan_versions: [],
    ingredients: [],
    dishes: [],
    dish_ingredients: [],
    exercises: [],
  };
  const server = {
    tables,
    down: false,
    requests: [] as { method: string; table: string; user: string }[],
    /** Se ejecuta antes de responder; permite cruzar otra acción con la petición. */
    before: null as ((method: string, table: string) => Promise<void> | void) | null,
    day: (user: string, date: string) =>
      tables.day_log!.find((row) => row.user_id === user && row.log_date === date),
    fetchAs: (user: () => string | null) =>
      (async (input: string | URL | Request, init?: RequestInit) => {
        const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url);
        const table = url.pathname.split('/').pop()!;
        const method = init?.method ?? 'GET';
        const owner = user();
        server.requests.push({ method, table, user: owner ?? '' });
        await server.before?.(method, table);
        // 500 y no un corte: supabase-js reintenta los cortes por su cuenta durante segundos.
        if (server.down) return new Response('{"message":"caído"}', { status: 500 });
        const rows = tables[table]!;
        // RLS: cada cuenta solo ve y escribe lo suyo; sin sesión, vacío y sin error.
        const ownerColumn = table === 'profiles' ? 'id' : 'user_id';
        const isPrivate = ['profiles', 'day_log', 'weight_log', 'plan_versions'].includes(table);
        const visible = (row: Row) => !isPrivate || row[ownerColumn] === owner;
        const matches = (row: Row) =>
          visible(row) &&
          [...url.searchParams].every(([column, filter]) => {
            const [, operator, value] = /^(eq|gte|lte)\.(.*)$/.exec(filter) ?? [];
            if (!operator) return true;
            const actual = String(row[column]);
            if (operator === 'eq') return actual === value;
            return operator === 'gte' ? actual >= value! : actual <= value!;
          });
        const json = (body: unknown, status = 200) =>
          new Response(body === undefined ? null : JSON.stringify(body), {
            status,
            headers: { 'Content-Type': 'application/json' },
          });
        if (method === 'POST') {
          const row = JSON.parse(String(init?.body)) as Row;
          if (!visible(row)) return json({ message: 'row-level security' }, 403);
          const keys = url.searchParams.get('on_conflict')!.split(',');
          const found = rows.find((item) => keys.every((key) => item[key] === row[key]));
          if (found) Object.assign(found, row);
          else rows.push(row);
          return json(undefined, 201);
        }
        if (method === 'DELETE') {
          tables[table] = rows.filter((row) => !matches(row));
          return json(undefined, 204);
        }
        const offset = Number(url.searchParams.get('offset') ?? 0);
        const limit = Math.min(Number(url.searchParams.get('limit') ?? 1000), 1000);
        return json(rows.filter(matches).slice(offset, offset + limit));
      }) as typeof fetch,
  };
  return server;
}

export type Server = ReturnType<typeof createServer>;

const closers: (() => void)[] = [];

/** Cierra las apps abiertas para no dejar reintentos programados entre pruebas. */
export function closeApps() {
  for (const close of closers.splice(0)) close();
}

/** Un teléfono: su disco sobrevive a `launch()`, que es abrir la app de nuevo. */
export function createPhone(server: Server) {
  const disks = new Map<string, SessionStore>();
  const phone = {
    online: true,
    clock: Date.parse('2026-11-03T12:00:00Z'),
    disks,
    disk(userId: string): SessionStore {
      let disk = disks.get(userId);
      if (!disk) disks.set(userId, (disk = createMemoryStore()));
      return disk;
    },
    launch(createStore: (userId: string) => SessionStore = (id) => phone.disk(id)) {
      let state: SessionState = { status: 'loading' };
      const listeners = new Set<() => void>();
      const wakes = new Set<() => void>();
      // Un cliente por sesión, como en `SessionController`.
      const clientFor = (user: string): SessionClient => {
        const client = createClient('https://pruebas.supabase.co', 'publica', {
          auth: { persistSession: false, autoRefreshToken: false },
          global: {
            fetch: ((input: RequestInfo | URL, init?: RequestInit) => {
              if (!phone.online) return Promise.reject(new TypeError('Network request failed'));
              return server.fetchAs(() => user)(input, init);
            }) as typeof fetch,
          },
        });
        jest
          .spyOn(client.auth, 'getSession')
          .mockImplementation(
            async () => ({ data: { session: expired ? null : { user: { id: user } } } }) as never,
          );
        return client;
      };
      let client: SessionClient | null = null;
      let expired = false;
      let ids = 0;
      const data = new DataController({
        session: {
          getState: () => state,
          subscribe: (listener) => {
            listeners.add(listener);
            return () => void listeners.delete(listener);
          },
          getClient: async () => {
            if (!client) throw new Error('sin configuración');
            return client;
          },
        },
        createStore,
        isOnline: () => phone.online,
        onWake: (listener) => {
          wakes.add(listener);
          return () => void wakes.delete(listener);
        },
        now: () => (phone.clock += 1000),
        randomId: () => `id-${(ids += 1)}`,
      });
      const setSession = (next: SessionState) => {
        state = next;
        for (const listener of [...listeners]) listener();
      };
      closers.push(() => setSession({ status: 'signed_out' }));
      return {
        data,
        setSession,
        /** La sesión deja de valer en el servidor sin que la app lo sepa todavía. */
        expireSession: () => void (expired = true),
        wake: () => wakes.forEach((listener) => listener()),
        async signIn(id: string): Promise<Account> {
          client = clientFor(id);
          setSession({ status: 'signed_in', user: { id, email: `${id}@example.com` } });
          await until(() => data.getState().status === 'ready');
          const ready = data.getState();
          if (ready.status !== 'ready') throw new Error('sin datos');
          await ready.account.refresh();
          return ready.account;
        },
        /** Mismo orden que `SessionController.closeSession()`. */
        async signOut(id: string) {
          setSession({ status: 'signing_out' });
          await data.flush(id);
          await data.purge(id);
          setSession({ status: 'signed_out' });
        },
      };
    },
  };
  return phone;
}

export async function until(condition: () => boolean): Promise<void> {
  for (let i = 0; i < 200; i += 1) {
    if (condition()) return;
    await new Promise((resolve) => setTimeout(resolve, 1));
  }
  throw new Error('La condición no se cumplió.');
}

export function addProfile(server: Server, id: string, prefs: Row = {}) {
  server.tables.profiles!.push({
    id,
    email: `${id}@example.com`,
    is_admin: false,
    active: true,
    prefs: { planStartDate: CYCLE_START, planCycleNumber: 1, ...prefs },
  });
}
