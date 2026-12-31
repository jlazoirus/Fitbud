// Fachada tipada de js/sync-queue.js (NAT-06). El motor es el mismo que usa la
// web; aquí solo se declara su contrato. Con un storage asíncrono
// (AsyncStorage) toda operación de cola devuelve una promesa: usar `await`.
import type { DayState, SyncDomain } from './domain';

export type MaybePromise<T> = T | Promise<T>;
export type SyncEntity = 'day_log' | 'weight_log';
export type SyncStatus = 'pending' | 'failed' | 'conflict';

export interface SyncStorage {
  get(key: string): MaybePromise<string | null>;
  set(key: string, value: string): MaybePromise<void>;
  remove(key: string): MaybePromise<void>;
}

export interface SyncRemoteQuery {
  columns?: string;
  eq?: Record<string, string | number | null>;
  gte?: Record<string, string | number>;
  lte?: Record<string, string | number>;
  single?: boolean;
}

export interface SyncRemoteError {
  message?: string;
  [field: string]: unknown;
}

export interface SyncRemote {
  select(
    table: SyncEntity,
    query: SyncRemoteQuery,
  ): PromiseLike<{ data: unknown; error: SyncRemoteError | null }>;
  upsert(
    table: SyncEntity,
    row: Record<string, unknown>,
    options: { onConflict: string },
  ): PromiseLike<{ error: SyncRemoteError | null }>;
  delete(table: SyncEntity, query: SyncRemoteQuery): PromiseLike<{ error: SyncRemoteError | null }>;
}

export interface DayLogPayload {
  user_id: string;
  log_date: string;
  state: DayState;
  plan_version_id: string | null;
  updated_at: string | null;
}

export interface WeightLogPayload {
  user_id: string;
  cycle_start: string | null;
  week: number;
  kg: number | null;
  bf_pct: number | null;
  updated_at: string | null;
}

export type SyncPayload = DayLogPayload | WeightLogPayload;

export interface SyncQueueEntry {
  id: string;
  uid: string;
  entity: SyncEntity;
  entityKey: string;
  payload: SyncPayload;
  ts: string;
  retries: number;
  status: SyncStatus;
  clientId: string;
  baseRemoteUpdatedAt: string | null;
  basePayload: SyncPayload | null;
  conflict?: {
    detectedAt: string;
    remoteUpdatedAt: string | null;
    remotePayload: SyncPayload | null;
    conflicts: string[];
    autoMergedPayload: SyncPayload | null;
  };
}

export interface SyncQueueOptions {
  storage: SyncStorage;
  remote: SyncRemote;
  conflicts: SyncDomain;
  userId(): string | null | undefined;
  isOnline?(): boolean;
  now?(): string;
  randomId?(): string;
  cycleStart?(): string | null;
  isFirstCycle?(): boolean;
  resolvePlanVersionId?(date: string): string | null | undefined;
  validateEntry?(entry: SyncQueueEntry): void;
  ensureSession?(): MaybePromise<boolean>;
  onQueueChange?(): void;
  onDequeue?(entity: SyncEntity, entityKey: string): void;
  applyLocal?(entity: SyncEntity, entityKey: string, payload: SyncPayload): MaybePromise<void>;
  afterDayPush?(date: string, planVersionId: string | null): void;
}

export type PushResult = {
  status: 'queued' | 'synced' | 'skipped' | 'failed';
  payload?: SyncPayload;
};

export interface SyncQueue {
  readQueue(): MaybePromise<SyncQueueEntry[]>;
  clientId(): MaybePromise<string>;
  enqueue(entity: SyncEntity, entityKey: string, payload: SyncPayload): MaybePromise<void>;
  dequeue(entity: SyncEntity, entityKey: string): MaybePromise<void>;
  clearForUser(userId: string): MaybePromise<void>;
  hasPendingDay(date: string): MaybePromise<boolean>;
  hasPendingWeight(week: number | string): MaybePromise<boolean>;
  openEntries(): MaybePromise<SyncQueueEntry[]>;
  rememberRemoteVersion(
    entity: SyncEntity,
    entityKey: string,
    updatedAt: string | null,
    payload: SyncPayload | null,
  ): MaybePromise<void>;
  resetConflictAsPending(
    id: string,
    payload: SyncPayload,
    basePayload: SyncPayload | null,
    baseRemoteUpdatedAt: string | null,
  ): MaybePromise<boolean>;
  drain(): Promise<void>;
  pushDay(date: string, state: DayState | undefined): Promise<PushResult>;
  pullDay(
    date: string,
    context?: { isStale?(): boolean },
  ): Promise<{
    ok: boolean;
    pending?: boolean;
    stale?: boolean;
    state?: DayState;
    planVersionId?: string | null;
    needsBackfill?: boolean;
  }>;
  pullAllDays(
    range: { from: string; to: string },
    context?: { isStale?(date: string): boolean },
  ): Promise<{ ok: boolean; days?: Record<string, DayState> }>;
  pushWeight(week: number, kg: number | null, bf: number | null): Promise<PushResult>;
  pullWeights(
    current: LocalWeights | (() => LocalWeights),
  ): Promise<{ ok: boolean; weights?: LocalWeights }>;
}

export type LocalWeights = Record<string, { kg: number; bf: number | null }>;

export interface SyncQueueDomain {
  QUEUE_KEY: string;
  META_KEY: string;
  CLIENT_KEY: string;
  MAX_RETRIES: number;
  createSyncQueue(options: SyncQueueOptions): SyncQueue;
  countStatuses(
    queue: readonly SyncQueueEntry[],
    userId: string,
  ): { pending: number; failed: number; conflict: number };
  hasOpen(
    queue: readonly SyncQueueEntry[],
    userId: string,
    entity: SyncEntity,
    entityKey: string,
  ): boolean;
  weightKey(week: number | string): string;
  prepareDayState(conflicts: SyncDomain, state: unknown): DayState;
  appendResolutionLog(
    payload: SyncPayload,
    kind: string,
    details: Record<string, unknown>,
    context: { at: string; clientId: string },
  ): SyncPayload;
}
