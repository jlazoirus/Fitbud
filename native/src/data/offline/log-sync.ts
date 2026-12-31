// NAT-24 — días y pesos de una cuenta: se guardan en el teléfono, pasan siempre por la cola
// de `js/sync-queue.js` y se combinan con lo que haya en el servidor. A diferencia de
// `pushDay()`, tampoco con red se sube un día sin mirar antes el del servidor.
import {
  sync as conflicts,
  syncQueue,
  type DayState,
  type LocalWeights,
  type MaybePromise,
  type SyncEntity,
  type SyncPayload,
  type SyncQueue,
  type SyncQueueEntry,
} from '../../core';
import type { LocalState } from './local-state';
import { OfflineError, type Remote } from './remote';

export interface SyncStatus {
  /** Guardado en el teléfono y todavía sin subir. */
  pending: number;
  /** Falló varias veces; se sigue reintentando. */
  failed: number;
  /** Cambió en dos lugares a la vez: la persona elige. */
  conflict: number;
}

export interface LogConflict {
  id: string;
  entity: SyncEntity;
  /** Fecha del día, o semana del peso. */
  date: string | null;
  week: number | null;
  fields: string[];
  canMerge: boolean;
}

export type ConflictChoice = 'local' | 'remote' | 'merge';

export interface Cycle {
  start: string | null;
  number: number;
}

export interface LogSyncDeps {
  userId: string;
  local: LocalState;
  remote: Remote;
  cycle(): Cycle;
  isOnline(): boolean;
  isClosed(): boolean;
  now(): number;
  randomId(): string;
  onChange(): void;
  /** Regla de `planVersionForDate()`; la conecta NAT-04 al extraerla. */
  resolvePlanVersionId?(date: string): string | null;
}

interface SavedWeights {
  cycleStart: string;
  weeks: LocalWeights;
}

const WEIGHTS_KEY = 'weights';
const dayKey = (date: string) => `day:${date}`;
const idOf = (entity: SyncEntity, entityKey: string) => `${entity}|${entityKey}`;
const NO_WEIGHTS: LocalWeights = {};
/** El ciclo más largo dura 10 semanas. */
const MAX_CYCLE_DAYS = 70;
const RETRY_MIN_MS = 15_000;
const RETRY_MAX_MS = 300_000;

export function addDays(date: string, days: number): string {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/** `LocalState` es síncrono, así que las operaciones de la cola también lo son. */
function immediate<T>(value: MaybePromise<T>): T {
  if (value instanceof Promise) throw new Error('La cola dejó de ser síncrona.');
  return value as T;
}

const isDay = (payload: SyncPayload): payload is Extract<SyncPayload, { state: DayState }> =>
  'state' in payload;

export class LogSync {
  /** `null`: ese día no tiene nada registrado. */
  private readonly days = new Map<string, DayState | null>();
  private weights: SavedWeights | null = null;
  /** Último cambio hecho en este teléfono por día o peso; su identidad dice si hubo otro. */
  private readonly latest = new Map<string, SyncPayload>();
  /** Lo que se está subiendo y el último cambio que había al empezar. */
  private readonly inFlight = new Map<string, { sent: SyncPayload; latest?: SyncPayload }>();
  private readonly queue: SyncQueue;
  private lock: Promise<unknown> = Promise.resolve();
  private again = false;
  private running: Promise<void> | null = null;
  private retryTimer: ReturnType<typeof setTimeout> | null = null;
  private retries = 0;
  private statusValue: SyncStatus = { pending: 0, failed: 0, conflict: 0 };
  private conflictsValue: LogConflict[] = [];

  constructor(private readonly deps: LogSyncDeps) {
    const { local, remote } = deps;
    this.queue = syncQueue.createSyncQueue({
      storage: {
        get: (key) => local.get(key),
        set: (key, value) => local.set(key, value),
        remove: (key) => local.set(key, null),
      },
      remote: remote.sync,
      conflicts,
      userId: () => (deps.isClosed() ? '' : deps.userId),
      isOnline: deps.isOnline,
      now: this.timestamp,
      randomId: deps.randomId,
      cycleStart: () => deps.cycle().start,
      isFirstCycle: () => deps.cycle().number === 1,
      resolvePlanVersionId: deps.resolvePlanVersionId,
      ensureSession: () => remote.hasSession(),
      applyLocal: (entity, entityKey, payload) => this.applyUploaded(entity, entityKey, payload),
      onDequeue: (entity, entityKey) => this.requeueNewer(entity, entityKey),
    });
  }

  private timestamp = () => new Date(this.deps.now()).toISOString();

  async open(): Promise<void> {
    const { local } = this.deps;
    await local.load([syncQueue.QUEUE_KEY, syncQueue.META_KEY, syncQueue.CLIENT_KEY, WEIGHTS_KEY]);
    this.weights = local.readJson<SavedWeights>(WEIGHTS_KEY);
    // REQ-242: si la app se cerró entre guardar la cola y el día, manda la cola.
    for (const entry of immediate(this.queue.openEntries())) {
      this.applyPayload(entry.entityKey, entry.payload);
    }
    this.updateStatus();
  }

  // ---------- lectura ----------

  /** `undefined` si aún no se leyó del teléfono: llamar a `loadDay()`. */
  day = (date: string): DayState | null | undefined => this.days.get(date);

  currentWeights = (): LocalWeights =>
    this.weights && this.weights.cycleStart === this.deps.cycle().start
      ? this.weights.weeks
      : NO_WEIGHTS;

  status = (): SyncStatus => this.statusValue;

  conflicts = (): LogConflict[] => this.conflictsValue;

  async loadDay(date: string): Promise<void> {
    if (this.days.has(date)) return;
    const { local } = this.deps;
    await local.load([dayKey(date)]);
    if (this.days.has(date)) return;
    this.days.set(date, local.readJson<DayState>(dayKey(date)));
    this.deps.onChange();
  }

  // ---------- cambios de la persona ----------

  /**
   * Cambia un día. Termina cuando quedó guardado en el teléfono; subirlo sigue en segundo
   * plano. `change` recibe una copia y devuelve el día completo.
   */
  async updateDay(date: string, change: (day: DayState) => DayState): Promise<void> {
    await this.loadDay(date);
    this.assertOpen();
    const current = conflicts.normalizeDayStateForSync(this.days.get(date) ?? {});
    const state = syncQueue.prepareDayState(conflicts, change(current));
    this.edit('day_log', date, this.dayPayload(date, state));
    await this.saved();
  }

  async setWeight(week: number, kg: number, bf: number | null = null): Promise<void> {
    this.assertOpen();
    if (!(kg > 0)) throw new Error('Peso inválido.');
    this.edit('weight_log', syncQueue.weightKey(week), this.weightPayload(week, kg, bf));
    await this.saved();
  }

  /** Borrar un peso necesita conexión: la cola compartida no guarda borrados. */
  removeWeight(week: number): Promise<void> {
    return this.exclusive(async () => {
      this.assertOpen();
      const current = this.currentWeights()[week];
      if (!current) return;
      const id = idOf('weight_log', syncQueue.weightKey(week));
      const latest = this.latest.get(id);
      this.inFlight.set(id, { sent: this.weightPayload(week, current.kg, current.bf), latest });
      const result = await this.queue.pushWeight(week, null, null);
      this.inFlight.delete(id);
      if (result.status !== 'synced') throw new OfflineError();
      // Se escribió otro peso mientras se borraba: vale el nuevo.
      if (latest !== this.latest.get(id)) return void this.sync();
      const { [week]: _removed, ...weeks } = this.currentWeights();
      this.saveWeights(weeks);
      this.changed();
    });
  }

  private assertOpen() {
    if (this.deps.isClosed()) throw new Error('La sesión se cerró.');
  }

  private async saved(): Promise<void> {
    void this.sync();
    await this.deps.local.settled();
  }

  private dayPayload(date: string, state: DayState): SyncPayload {
    // Es un bigint: llega como número o, en días antiguos, como texto.
    const known = state.planVersionId as string | null | undefined;
    const planVersionId = known || this.deps.resolvePlanVersionId?.(date) || null;
    return {
      user_id: this.deps.userId,
      log_date: date,
      state: planVersionId ? { ...state, planVersionId } : state,
      plan_version_id: planVersionId,
      updated_at: this.timestamp(),
    };
  }

  private weightPayload(week: number, kg: number, bf: number | null): SyncPayload {
    const { start } = this.deps.cycle();
    if (!start) throw new Error('Todavía no hay un ciclo para este peso.');
    return {
      user_id: this.deps.userId,
      cycle_start: start,
      week,
      kg,
      bf_pct: bf,
      updated_at: this.timestamp(),
    };
  }

  private edit(entity: SyncEntity, entityKey: string, payload: SyncPayload) {
    this.latest.set(idOf(entity, entityKey), payload);
    // Primero la cola: si la app muere entre ambas escrituras, el día se repone desde ella.
    this.enqueue(entity, entityKey, payload);
    this.applyPayload(entityKey, payload);
    this.changed();
  }

  /** Una sola mutación por día o peso, también si la anterior falló o estaba en disputa. */
  private enqueue(entity: SyncEntity, entityKey: string, payload: SyncPayload) {
    const stuck = this.entries().find(
      (entry) =>
        entry.entity === entity && entry.entityKey === entityKey && entry.status !== 'pending',
    );
    if (stuck) {
      immediate(
        this.queue.resetConflictAsPending(
          stuck.id,
          payload,
          stuck.basePayload,
          stuck.baseRemoteUpdatedAt,
        ),
      );
    } else {
      immediate(this.queue.enqueue(entity, entityKey, payload));
    }
  }

  // ---------- estado local ----------

  private entries(): SyncQueueEntry[] {
    return immediate(this.queue.openEntries());
  }

  private applyPayload(entityKey: string, payload: SyncPayload) {
    if (isDay(payload)) this.saveDay(entityKey, payload.state);
    else if (payload.kg != null && payload.cycle_start === this.deps.cycle().start) {
      const { week, kg, bf_pct: bf } = payload;
      this.saveWeights({
        ...this.currentWeights(),
        [week]: { kg: Number(kg), bf: bf == null ? null : Number(bf) },
      });
    }
  }

  private saveDay(date: string, state: DayState) {
    const text = JSON.stringify(state);
    if (JSON.stringify(this.days.get(date)) === text) return;
    // Copia propia: nadie más conserva una referencia que pueda cambiarla.
    this.days.set(date, JSON.parse(text) as DayState);
    this.deps.local.set(dayKey(date), text);
  }

  private saveWeights(weeks: LocalWeights) {
    const { start } = this.deps.cycle();
    if (!start || JSON.stringify(weeks) === JSON.stringify(this.currentWeights())) return;
    this.weights = { cycleStart: start, weeks };
    this.deps.local.writeJson(WEIGHTS_KEY, this.weights);
  }

  private changed() {
    this.updateStatus();
    this.deps.onChange();
  }

  private updateStatus() {
    const entries = this.entries();
    const status = syncQueue.countStatuses(entries, this.deps.userId);
    if (JSON.stringify(status) !== JSON.stringify(this.statusValue)) this.statusValue = status;
    const open = entries
      .filter((entry) => entry.status === 'conflict')
      .map((entry): LogConflict => ({
        id: entry.id,
        entity: entry.entity,
        date: isDay(entry.payload) ? entry.payload.log_date : null,
        week: isDay(entry.payload) ? null : entry.payload.week,
        fields: entry.conflict?.conflicts ?? [],
        canMerge: !!entry.conflict?.autoMergedPayload,
      }));
    if (JSON.stringify(open) !== JSON.stringify(this.conflictsValue)) this.conflictsValue = open;
  }

  // ---------- subida ----------

  /** Sube lo pendiente. Repetible; sin conexión no hace nada. */
  sync(): Promise<void> {
    this.again = true;
    this.running ??= this.syncLoop();
    return this.running;
  }

  private async syncLoop(): Promise<void> {
    try {
      while (this.again && !this.deps.isClosed()) {
        this.again = false;
        await this.exclusive(() => this.drain());
      }
    } finally {
      this.running = null;
    }
    this.scheduleRetry();
  }

  private async drain(): Promise<void> {
    this.inFlight.clear();
    for (const { entity, entityKey, status, payload } of this.entries()) {
      if (status === 'conflict') continue;
      const id = idOf(entity, entityKey);
      this.inFlight.set(id, { sent: payload, latest: this.latest.get(id) });
    }
    if (this.inFlight.size) await this.queue.drain();
    // Un conflicto calculado con una versión que ya se editó: se vuelve a comparar.
    for (const entry of this.entries()) {
      if (entry.status === 'conflict' && this.editedInFlight(entry.entity, entry.entityKey)) {
        this.enqueue(entry.entity, entry.entityKey, entry.payload);
        this.again = true;
      }
    }
    this.inFlight.clear();
    if (!this.deps.isClosed()) this.changed();
  }

  private editedInFlight(entity: SyncEntity, entityKey: string): SyncPayload | null {
    const id = idOf(entity, entityKey);
    const latest = this.latest.get(id);
    const flight = this.inFlight.get(id);
    return flight && latest && flight.latest !== latest ? latest : null;
  }

  /** Lo subido puede traer cambios de otro dispositivo; no pisa lo editado mientras subía. */
  private applyUploaded(entity: SyncEntity, entityKey: string, payload: SyncPayload) {
    if (this.editedInFlight(entity, entityKey)) return;
    this.applyPayload(entityKey, payload);
    // Si se edita entre esto y salir de la cola, lo nuevo ya parte de lo combinado.
    const flight = this.inFlight.get(idOf(entity, entityKey));
    if (flight) flight.sent = payload;
  }

  /**
   * El motor saca de la cola el día que subió. Si se editó mientras tanto, vuelve a entrar en
   * el mismo instante, con lo subido como base: así la siguiente vuelta combina en vez de pisar.
   */
  private requeueNewer(entity: SyncEntity, entityKey: string) {
    const newer = this.editedInFlight(entity, entityKey);
    if (!newer) return;
    const { sent } = this.inFlight.get(idOf(entity, entityKey))!;
    immediate(this.queue.rememberRemoteVersion(entity, entityKey, null, sent));
    immediate(this.queue.enqueue(entity, entityKey, newer));
    this.again = true;
  }

  private scheduleRetry() {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
    const { pending, failed } = this.statusValue;
    if (!pending && !failed) this.retries = 0;
    // Sin red no hay nada que reintentar: avisa la reconexión.
    if ((!pending && !failed) || this.deps.isClosed() || !this.deps.isOnline()) return;
    const delay = Math.min(RETRY_MIN_MS * 2 ** this.retries, RETRY_MAX_MS);
    this.retries += 1;
    this.retryTimer = setTimeout(() => void this.sync(), delay);
  }

  /** Subir y bajar nunca se cruzan. */
  private exclusive<T>(task: () => Promise<T>): Promise<T> {
    const next = this.lock.then(task, task);
    this.lock = next.catch(() => undefined);
    return next;
  }

  // ---------- bajada ----------

  /** Baja el ciclo actual. Lo que aún no subió se respeta. */
  pull(): Promise<boolean> {
    return this.exclusive(async () => {
      const { start } = this.deps.cycle();
      if (!start || this.deps.isClosed() || !this.deps.isOnline()) return false;
      const before = new Map(this.latest);
      const edited = (id: string) => this.latest.get(id) !== before.get(id);
      const days = await this.queue.pullAllDays(
        { from: start, to: addDays(start, MAX_CYCLE_DAYS - 1) },
        { isStale: (date) => edited(idOf('day_log', date)) },
      );
      const weights = await this.queue.pullWeights(this.currentWeights);
      if (this.deps.isClosed()) return false;
      for (const [date, state] of Object.entries(days.days ?? {})) {
        if (!edited(idOf('day_log', date))) this.saveDay(date, state);
      }
      if (weights.weights && start === this.deps.cycle().start) this.saveWeights(weights.weights);
      this.changed();
      return days.ok && weights.ok;
    });
  }

  /** Baja un solo día (por ejemplo, de un ciclo anterior). */
  pullDay(date: string): Promise<boolean> {
    return this.exclusive(async () => {
      if (this.deps.isClosed() || !this.deps.isOnline()) return false;
      const id = idOf('day_log', date);
      const before = this.latest.get(id);
      const isStale = () => this.latest.get(id) !== before;
      const result = await this.queue.pullDay(date, { isStale });
      if (result.state && !isStale() && !this.deps.isClosed()) {
        this.saveDay(date, result.state);
        this.changed();
      }
      return result.ok;
    });
  }

  // ---------- conflictos ----------

  /** Mismas tres salidas que la web: este teléfono, lo guardado o la combinación. */
  async resolveConflict(id: string, choice: ConflictChoice): Promise<void> {
    this.assertOpen();
    const entry = this.entries().find((item) => item.id === id && item.status === 'conflict');
    if (!entry?.conflict) return;
    const { entity, entityKey, conflict } = entry;
    const { remotePayload, remoteUpdatedAt, autoMergedPayload } = conflict;
    // La elección cuenta como un cambio: una lectura en camino no la pisa.
    const choose = (payload: SyncPayload) => {
      this.latest.set(idOf(entity, entityKey), payload);
      this.applyPayload(entityKey, payload);
    };
    this.inFlight.delete(idOf(entity, entityKey));
    if (choice === 'remote') {
      if (!remotePayload) return;
      const payload = isDay(remotePayload)
        ? {
            ...remotePayload,
            state: syncQueue.prepareDayState(conflicts, remotePayload.state),
          }
        : remotePayload;
      immediate(this.queue.rememberRemoteVersion(entity, entityKey, remoteUpdatedAt, payload));
      immediate(this.queue.dequeue(entity, entityKey));
      choose(payload);
    } else {
      if (choice === 'merge' && !autoMergedPayload) throw new Error('No se puede combinar.');
      const at = this.timestamp();
      const payload =
        choice === 'merge'
          ? autoMergedPayload!
          : syncQueue.appendResolutionLog(
              { ...entry.payload, updated_at: at },
              'manual_local',
              { remoteUpdatedAt },
              { at, clientId: immediate(this.queue.clientId()) },
            );
      immediate(this.queue.resetConflictAsPending(id, payload, remotePayload, remoteUpdatedAt));
      choose(payload);
    }
    this.changed();
    await this.saved();
  }

  close() {
    if (this.retryTimer) clearTimeout(this.retryTimer);
    this.retryTimer = null;
  }
}
