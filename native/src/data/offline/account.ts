// NAT-24 — datos de una cuenta en este teléfono. Una base cifrada por `user_id`: nada de lo
// que hay aquí se comparte entre cuentas.
import { exercises as bundledExercises, type Exercise } from '../../core';
import type { SessionClient } from '../session/controller';
import { createStoreHandle, type KeyValueStore } from '../session/encrypted-store';
import { LocalState } from './local-state';
import { LogSync, type Cycle, type LogSyncDeps } from './log-sync';
import { OfflineError, Remote } from './remote';
import { RemoteCopy } from './remote-copy';

export type Prefs = Record<string, unknown>;

export interface Profile {
  id: string;
  email: string;
  is_admin: boolean;
  active: boolean;
  /** Tal como están en el servidor; `migrateProfilePrefs()` llega con NAT-08. */
  prefs: Prefs;
}

export interface PlanVersion {
  id: number | string;
  cycle_number: number;
  version_number: number;
  version_key: string;
  source: string;
  status: 'draft' | 'active' | 'superseded' | 'completed';
  valid_from: string;
  valid_to: string | null;
  reason: string | null;
  snapshot_hash: string;
  snapshot: Record<string, unknown>;
  activated_at: string | null;
  superseded_at: string | null;
  created_at: string;
  updated_at: string;
}

type Row = Record<string, unknown>;

export interface Catalog {
  ingredients: Row[];
  dishes: Row[];
  dishIngredients: Row[];
  exercises: readonly Exercise[];
}

const PLAN_VERSION_COLUMNS =
  'id,cycle_number,version_number,version_key,source,status,valid_from,valid_to,reason,snapshot_hash,snapshot,activated_at,superseded_at,created_at,updated_at';
const CATALOG_MAX_AGE_MS = 12 * 60 * 60 * 1000;
const YMD = /^\d{4}-\d{2}-\d{2}$/;

export interface AccountDeps {
  userId: string;
  email: string;
  store: KeyValueStore;
  getClient(): Promise<SessionClient>;
  isOnline(): boolean;
  now(): number;
  randomId(): string;
  onChange(): void;
  resolvePlanVersionId?: LogSyncDeps['resolvePlanVersionId'];
}

export class Account {
  readonly userId: string;
  readonly profile: RemoteCopy<Profile>;
  readonly planVersions: RemoteCopy<PlanVersion[]>;
  readonly catalog: RemoteCopy<Catalog>;
  /** Días y pesos. */
  readonly logs: LogSync;

  private readonly handle;
  private readonly local: LocalState;
  private readonly remote: Remote;
  private closed = false;
  private savingProfile: Promise<unknown> = Promise.resolve();
  private refreshing: Promise<void> | null = null;

  constructor(private readonly deps: AccountDeps) {
    const { userId, now } = deps;
    this.userId = userId;
    this.handle = createStoreHandle(deps.store);
    this.local = new LocalState(this.handle);
    const isClosed = () => this.closed;
    const onChange = () => {
      if (!this.closed) deps.onChange();
    };
    this.remote = new Remote({ userId, getClient: deps.getClient, isClosed });
    const copy = <T>(key: string, version: number, read: () => Promise<T>) =>
      new RemoteCopy<T>(this.local, { key, version, read, now, onChange });
    this.profile = copy('profile', 1, () => this.readProfile());
    this.planVersions = copy('plan-versions', 1, () => this.readPlanVersions());
    this.catalog = copy('catalog', 1, () => this.readCatalog());
    this.logs = new LogSync({
      userId,
      local: this.local,
      remote: this.remote,
      cycle: () => this.cycle(),
      isOnline: deps.isOnline,
      isClosed,
      now,
      randomId: deps.randomId,
      onChange,
      resolvePlanVersionId: deps.resolvePlanVersionId,
    });
  }

  /** Deja lista la copia del teléfono, sin red. */
  async open(): Promise<void> {
    // El perfil primero: dice a qué ciclo pertenecen los pesos.
    await this.profile.open();
    await Promise.all([this.planVersions.open(), this.catalog.open(), this.logs.open()]);
  }

  /** Sube lo pendiente y vuelve a leer del servidor. */
  refresh(): Promise<void> {
    this.refreshing ??= this.refreshAll().finally(() => {
      this.refreshing = null;
    });
    return this.refreshing;
  }

  private async refreshAll(): Promise<void> {
    if (this.closed || !this.deps.isOnline()) return;
    await this.profile.refresh();
    await this.logs.sync();
    await Promise.all([
      this.logs.pull(),
      this.planVersions.refresh(),
      this.catalog.refresh(CATALOG_MAX_AGE_MS),
    ]);
  }

  /**
   * Guarda preferencias (necesita conexión, como en la web). Solo cambia las claves de
   * `patch`, sobre lo que haya ahora en el servidor; `undefined` borra una clave. No crea la
   * versión del plan: quien cambie el plan usa la orquestación de NAT-09.
   */
  updatePrefs(patch: Prefs): Promise<void> {
    const task = async () => {
      if (!this.deps.isOnline()) throw new OfflineError();
      const latest = await this.readProfile();
      // Ida y vuelta por JSON: quita las claves `undefined`.
      const prefs = JSON.parse(JSON.stringify({ ...latest.prefs, ...patch })) as Prefs;
      const row = {
        id: this.userId,
        email: latest.email,
        prefs,
        updated_at: new Date(this.deps.now()).toISOString(),
      };
      await this.remote.read<unknown>((client, signal) =>
        client.from('profiles').upsert(row, { onConflict: 'id' }).abortSignal(signal),
      );
      if (!this.closed) this.profile.set({ ...latest, prefs });
      await this.local.settled();
    };
    const next = this.savingProfile.then(task, task);
    this.savingProfile = next.catch(() => undefined);
    return next;
  }

  private cycle(): Cycle {
    const prefs = this.profile.get().value?.prefs ?? {};
    const start = String(prefs.planStartDate ?? '');
    const number = Number.parseInt(String(prefs.planCycleNumber), 10) || 1;
    return { start: YMD.test(start) ? start : null, number: Math.max(1, number) };
  }

  private async readProfile(): Promise<Profile> {
    const row = await this.remote.read<Partial<Profile> | null>((client, signal) =>
      client
        .from('profiles')
        .select('id,email,is_admin,active,prefs')
        .eq('id', this.userId)
        .abortSignal(signal)
        .maybeSingle(),
    );
    return {
      id: this.userId,
      email: row?.email || this.deps.email,
      is_admin: row?.is_admin === true,
      active: row?.active !== false,
      prefs: row?.prefs && typeof row.prefs === 'object' ? row.prefs : {},
    };
  }

  private async readPlanVersions(): Promise<PlanVersion[]> {
    const rows = await this.remote.read<unknown>((client, signal) =>
      client
        .from('plan_versions')
        .select(PLAN_VERSION_COLUMNS)
        .eq('user_id', this.userId)
        .order('cycle_number', { ascending: false })
        .order('version_number', { ascending: false })
        .abortSignal(signal),
    );
    return (rows ?? []) as PlanVersion[];
  }

  private async readCatalog(): Promise<Catalog> {
    const [ingredients, dishes, dishIngredients, exercises] = await Promise.all([
      this.remote.readAll<Row>('ingredients', 'id'),
      this.remote.readAll<Row>('dishes', 'id'),
      this.remote.readAll<Row>('dish_ingredients', 'id'),
      // Como en la web: sin la tabla de ejercicios se usan los que trae la app.
      this.remote.readAll<Exercise>('exercises', 'slug').catch(() => bundledExercises),
    ]);
    return { ingredients, dishes, dishIngredients, exercises };
  }

  /** Deja de sincronizar; termina de escribir lo que estuviera en camino al disco. */
  async close(): Promise<void> {
    this.closed = true;
    this.logs.close();
    await this.local.settled().catch(() => undefined);
    this.handle.seal();
  }

  /** Antes de borrar la base: nada que llegue tarde vuelve a escribir en ella. */
  seal(): void {
    this.closed = true;
    this.logs.close();
    this.handle.seal();
  }
}
