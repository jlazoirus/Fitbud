import { sync, syncQueue, type SyncRemote, type SyncStorage } from './index';

// Storage asíncrono como AsyncStorage y remoto en memoria: sin red ni Supabase.
function asyncStorage(): SyncStorage {
  const data = new Map<string, string>();
  return {
    get: async (key) => data.get(key) ?? null,
    set: async (key, value) => {
      data.set(key, value);
    },
    remove: async (key) => {
      data.delete(key);
    },
  };
}

function memoryRemote() {
  const rows: Record<string, unknown>[] = [];
  const remote: SyncRemote = {
    select: async (_table, query) => ({
      data:
        rows.find((row) => Object.entries(query.eq ?? {}).every(([k, v]) => row[k] === v)) ?? null,
      error: null,
    }),
    upsert: async (_table, row) => {
      rows.push(row);
      return { error: null };
    },
    delete: async () => ({ error: null }),
  };
  return { rows, remote };
}

test('publica el motor compartido de la web', () => {
  const root = globalThis as typeof globalThis & Record<string, unknown>;
  expect(syncQueue).toBe(root.FITBUD_SYNC_QUEUE);
});

test('encola sin red, sube al reconectar y aísla la cola por usuario', async () => {
  const { rows, remote } = memoryRemote();
  let online = false;
  let user = 'user-a';
  const queue = syncQueue.createSyncQueue({
    storage: asyncStorage(),
    remote,
    conflicts: sync,
    userId: () => user,
    isOnline: () => online,
    resolvePlanVersionId: () => 'plan-1',
  });
  const day = sync.normalizeDayStateForSync({ meals: { desayuno: { done: true } } });

  expect((await queue.pushDay('2026-11-03', day)).status).toBe('queued');
  expect(await queue.hasPendingDay('2026-11-03')).toBe(true);
  expect(syncQueue.countStatuses(await queue.readQueue(), 'user-a').pending).toBe(1);

  user = 'user-b';
  expect(await queue.hasPendingDay('2026-11-03')).toBe(false);
  user = 'user-a';

  online = true;
  await queue.drain();
  expect(await queue.readQueue()).toEqual([]);
  expect(rows).toHaveLength(1);
  expect(rows[0]).toMatchObject({
    user_id: 'user-a',
    log_date: '2026-11-03',
    plan_version_id: 'plan-1',
  });

  online = false;
  await queue.pushWeight(1, 81.4, null);
  await queue.clearForUser('user-a');
  expect(await queue.readQueue()).toEqual([]);
});
