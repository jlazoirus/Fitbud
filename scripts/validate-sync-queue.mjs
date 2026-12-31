#!/usr/bin/env node
// NAT-06 — motor de cola offline y sync (js/sync-queue.js) con puertos en
// memoria: sin navegador, sin red y sin Supabase. Cubre pending/failed/
// conflict, reintentos, purga al cambiar de usuario (REQ-156), aislamiento
// por user_id y el mismo comportamiento con storage síncrono o asíncrono.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "../sync-conflicts.js";
import "../js/sync-queue.js";

const ROOT = new URL("../", import.meta.url);
const LIB = globalThis.FITBUD_SYNC_QUEUE;
const CONFLICTS = globalThis.FITBUD_SYNC_CONFLICTS;
const A = "user-a", B = "user-b", START = "2026-11-02";

function memoryStorage(async) {
  const data = new Map();
  const wrap = (value) => (async ? Promise.resolve(value) : value);
  return {
    data,
    get: (key) => wrap(data.has(key) ? data.get(key) : null),
    set: (key, value) => wrap(void data.set(key, String(value))),
    remove: (key) => wrap(void data.delete(key)),
  };
}

// Remoto en memoria con la forma de respuesta de supabase-js ({data, error}).
function memoryRemote() {
  const tables = { day_log: [], weight_log: [] };
  const calls = [];
  const failures = [];
  const fail = (match) => failures.push(match);
  const failure = (op, table, query) => {
    const i = failures.findIndex((f) => f.op === op && f.table === table && (!f.when || f.when(query)));
    if (i === -1) return null;
    const f = failures[i];
    f.times = (f.times || 1) - 1;
    if (f.times <= 0) failures.splice(i, 1);
    return { message: f.message || "network error" };
  };
  const matches = (row, q) => Object.entries(q.eq || {}).every(([k, v]) => row[k] === v)
    && Object.entries(q.gte || {}).every(([k, v]) => row[k] >= v)
    && Object.entries(q.lte || {}).every(([k, v]) => row[k] <= v);
  const pick = (row, columns) => Object.fromEntries(columns.split(",").map((c) => [c, row[c] ?? null]));
  return {
    tables, calls, fail,
    async select(table, query) {
      calls.push({ op: "select", table, query });
      const error = failure("select", table, query);
      if (error) return { data: null, error };
      const rows = tables[table].filter((row) => matches(row, query)).map((row) => pick(row, query.columns));
      return { data: query.single ? rows[0] || null : rows, error: null };
    },
    async upsert(table, row, options) {
      calls.push({ op: "upsert", table, row, options });
      const error = failure("upsert", table, row);
      if (error) return { error };
      const keys = options.onConflict.split(",");
      const i = tables[table].findIndex((x) => keys.every((k) => x[k] === row[k]));
      const copy = JSON.parse(JSON.stringify(row));
      if (i === -1) tables[table].push(copy); else tables[table][i] = { ...tables[table][i], ...copy };
      return { error: null };
    },
    async delete(table, query) {
      calls.push({ op: "delete", table, query });
      const error = failure("delete", table, query);
      if (error) return { error };
      tables[table] = tables[table].filter((row) => !matches(row, query));
      return { error: null };
    },
  };
}

function setup({ async = false, storage = memoryStorage(async), remote = memoryRemote(), user = A } = {}) {
  let clock = Date.parse("2026-11-10T12:00:00.000Z"), seq = 0;
  const env = { user, online: true, firstCycle: false, events: [], applied: [], pushed: [] };
  const queue = LIB.createSyncQueue({
    storage, remote, conflicts: CONFLICTS,
    userId: () => env.user,
    isOnline: () => env.online,
    now: () => new Date((clock += 1000)).toISOString(),
    randomId: () => "id" + (++seq),
    cycleStart: () => START,
    isFirstCycle: () => env.firstCycle,
    resolvePlanVersionId: () => "plan-1",
    onQueueChange: () => env.events.push("change"),
    onDequeue: (entity, key) => env.events.push("dequeue:" + entity + ":" + key),
    applyLocal: (entity, key, payload) => env.applied.push([entity, key, payload]),
    afterDayPush: (ds, plan) => env.pushed.push([ds, plan]),
  });
  return { queue, storage, remote, env };
}
const queueOf = async (q) => q.readQueue();
const day = (done) => ({ meals: { desayuno: { done: !!done } }, workoutDone: false, extras: [] });

// ── Contrato portable: sin APIs del navegador ni supabase-js ─────────────────
{
  const source = readFileSync(new URL("js/sync-queue.js", ROOT), "utf8");
  const code = source.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, "");
  assert.ok(!/\blocalStorage\b|\bsessionStorage\b|\bnavigator\b|\bdocument\b|\bsupa\b|\bsupabase\b/.test(code),
    "js/sync-queue.js no conoce localStorage, navigator, document ni supa");
  assert.throws(() => LIB.createSyncQueue({ remote: memoryRemote() }), /storage/);
  assert.throws(() => LIB.createSyncQueue({ storage: memoryStorage(false) }), /remote/);
}

// ── Web: el adaptador usa el módulo y no conserva una copia del motor ────────
{
  const html = readFileSync(new URL("app/index.html", ROOT), "utf8");
  const sw = readFileSync(new URL("service-worker.js", ROOT), "utf8");
  const conflictsTag = html.indexOf('<script src="sync-conflicts.js"></script>');
  const queueTag = html.indexOf('<script src="js/sync-queue.js"></script>');
  assert.ok(conflictsTag !== -1 && queueTag > conflictsTag, "app/index.html carga js/sync-queue.js después de sync-conflicts.js");
  assert.ok(html.includes("SYNC_LIB.createSyncQueue("), "la web crea el motor compartido");
  assert.ok(html.includes("const SYNC_QUEUE_KEY=SYNC_LIB.QUEUE_KEY"), "la web conserva el global SYNC_QUEUE_KEY (lo leen las E2E)");
  for (const legacy of ['"fitbud_syncq_v1"', '"fitbud_sync_meta_v1"', "function _resolveQueuedConflictPayload", "function _fetchRemoteSyncPayload", "_drainBusy"]) {
    assert.ok(!html.includes(legacy), `app/index.html no duplica el motor: ${legacy}`);
  }
  assert.ok(sw.includes('"./js/sync-queue.js"'), "el service worker precachea js/sync-queue.js");
}

for (const async of [false, true]) {
  const mode = async ? "async" : "sync";

  // Storage síncrono = respuestas síncronas (la web no cambia de comportamiento).
  if (!async) {
    const { queue } = setup();
    const result = queue.enqueue("day_log", "2026-11-03", { state: day(true) });
    assert.equal(result, undefined, "enqueue síncrono no devuelve promesa");
    assert.ok(Array.isArray(queue.readQueue()), "readQueue síncrono devuelve el arreglo");
    assert.equal(queue.hasPendingDay("2026-11-03"), true);
    assert.equal(typeof queue.clientId(), "string");
  } else {
    const { queue } = setup({ async: true });
    assert.ok(queue.readQueue() instanceof Promise, "storage asíncrono devuelve promesas");
  }

  // pending → deduplicado → drain → dequeue y metadatos.
  {
    const { queue, remote, env, storage } = setup({ async });
    env.online = false;
    assert.equal((await queue.pushDay("2026-11-03", day(true))).status, "queued", `${mode}: sin red se encola`);
    assert.equal((await queue.pushDay("2026-11-03", { ...day(true), note: "2" })).status, "queued");
    let q = await queueOf(queue);
    assert.equal(q.length, 1, `${mode}: una mutación por entidad+clave`);
    assert.equal(q[0].status, "pending");
    assert.equal(q[0].payload.state.note, "2");
    assert.equal(q[0].payload.plan_version_id, "plan-1");
    assert.equal(remote.calls.length, 0);
    env.online = true;
    await queue.drain();
    q = await queueOf(queue);
    assert.equal(q.length, 0, `${mode}: drain vacía la cola`);
    assert.equal(remote.tables.day_log.length, 1);
    assert.equal(remote.tables.day_log[0].state.note, "2");
    assert.deepEqual(env.applied.map(([e, k]) => e + ":" + k), ["day_log:2026-11-03"]);
    assert.ok(env.events.includes("dequeue:day_log:2026-11-03"));
    const meta = JSON.parse(storage.data.get(LIB.META_KEY));
    assert.ok(meta[LIB.metaKey(A, "day_log", "2026-11-03")].updatedAt, `${mode}: recuerda la versión remota`);
  }

  // Reintentos: 3 fallos → failed; drain lo vuelve a intentar (REQ-242).
  {
    const { queue, remote, env } = setup({ async });
    env.online = false;
    await queue.pushWeight(2, 80.5, 18);
    env.online = true;
    remote.fail({ op: "select", table: "weight_log", times: 3 });
    for (let i = 1; i <= 3; i++) {
      await queue.drain();
      const [entry] = await queueOf(queue);
      assert.equal(entry.retries, i);
      assert.equal(entry.status, i < 3 ? "pending" : "failed", `${mode}: estado tras ${i} intento(s)`);
    }
    await queue.drain();
    assert.equal((await queueOf(queue)).length, 0, `${mode}: lo fallido se reintenta y sube`);
    assert.equal(remote.tables.weight_log[0].kg, 80.5);
    assert.equal(remote.tables.weight_log[0].cycle_start, START);
  }

  // Conflicto: dos dispositivos cambian la misma sesión → conflict; luego se
  // resuelve como pendiente y sube.
  {
    const remote = memoryRemote();
    const { queue, env } = setup({ async, remote });
    const base = day(false);
    remote.tables.day_log.push({ user_id: A, log_date: "2026-11-04", state: { ...base, workoutExecution: { status: "partial" } }, plan_version_id: "plan-1", updated_at: "2026-11-10T11:00:00.000Z" });
    assert.equal((await queue.pullDay("2026-11-04")).ok, true);
    env.online = false;
    await queue.pushDay("2026-11-04", { ...base, workoutExecution: { status: "completed", notes: "local" } });
    remote.tables.day_log[0] = { ...remote.tables.day_log[0], state: { ...base, workoutExecution: { status: "skipped" } }, updated_at: "2026-11-10T13:30:00.000Z" };
    env.online = true;
    await queue.drain();
    let [entry] = await queueOf(queue);
    assert.equal(entry.status, "conflict", `${mode}: el mismo campo cambiado en dos lugares es conflicto`);
    assert.ok(entry.conflict.conflicts.includes("workoutExecution"));
    assert.ok(entry.conflict.autoMergedPayload.state.syncResolutionLog.at(-1).type === "safe_merge");
    assert.equal(LIB.countStatuses(await queueOf(queue), A).conflict, 1);
    await queue.drain();
    assert.equal((await queueOf(queue))[0].status, "conflict", `${mode}: drain no sube conflictos`);
    assert.equal(await queue.resetConflictAsPending(entry.id, entry.payload, entry.conflict.remotePayload, entry.conflict.remoteUpdatedAt), true);
    await queue.drain();
    assert.equal((await queueOf(queue)).length, 0);
    assert.equal(remote.tables.day_log[0].state.workoutExecution.status, "completed");
  }

  // Merge automático: comidas distintas en cada dispositivo se combinan.
  {
    const remote = memoryRemote();
    const { queue, env } = setup({ async, remote });
    const base = { meals: { desayuno: { done: false }, almuerzo: { done: false } }, workoutDone: false, extras: [] };
    remote.tables.day_log.push({ user_id: A, log_date: "2026-11-05", state: base, plan_version_id: "plan-1", updated_at: "2026-11-10T11:00:00.000Z" });
    await queue.pullDay("2026-11-05");
    env.online = false;
    await queue.pushDay("2026-11-05", { ...base, meals: { ...base.meals, desayuno: { done: true } } });
    remote.tables.day_log[0] = { ...remote.tables.day_log[0], state: { ...base, meals: { ...base.meals, almuerzo: { done: true } } }, updated_at: "2026-11-10T13:30:00.000Z" };
    env.online = true;
    await queue.drain();
    assert.equal((await queueOf(queue)).length, 0);
    const merged = remote.tables.day_log[0].state;
    assert.equal(merged.meals.desayuno.done, true, `${mode}: conserva lo local`);
    assert.equal(merged.meals.almuerzo.done, true, `${mode}: conserva lo remoto`);
    assert.equal(merged.syncResolutionLog.at(-1).type, "auto_merge");
  }

  // REQ-156 y aislamiento por user_id.
  {
    const { queue, env, remote } = setup({ async });
    env.online = false;
    await queue.pushWeight(1, 81.4, null);
    env.user = B;
    await queue.pushDay("2026-11-03", day(true));
    assert.equal(await queue.hasPendingWeight(1), false, `${mode}: B no ve la cola de A`);
    assert.equal((await queue.openEntries()).length, 1);
    env.user = A;
    assert.equal(await queue.hasPendingWeight(1), true);
    await queue.clearForUser(A);
    const q = await queueOf(queue);
    assert.deepEqual(q.map((x) => x.uid), [B], `${mode}: la purga solo quita al usuario saliente`);
    await queue.dequeue("day_log", "2026-11-03");
    assert.equal((await queueOf(queue)).length, 1, `${mode}: A no puede sacar mutaciones de B`);
    env.user = "";
    await queue.enqueue("day_log", "2026-11-06", { state: {} });
    assert.equal((await queueOf(queue)).length, 1, `${mode}: sin sesión no se encola nada`);
    env.user = A;
    env.online = true;
    await queue.drain();
    assert.equal((await queueOf(queue))[0].uid, B, `${mode}: drain de A no sube lo de B`);
    assert.equal(remote.calls.length, 0, `${mode}: drain de A no lee ni escribe datos de B`);
  }

  // pull: lo pendiente manda; lo que cambió mientras se leía también.
  {
    const remote = memoryRemote();
    const { queue, env } = setup({ async, remote });
    remote.tables.day_log.push(
      { user_id: A, log_date: "2026-11-03", state: day(false), plan_version_id: null, updated_at: "2026-11-10T11:00:00.000Z" },
      { user_id: A, log_date: "2026-11-04", state: day(false), plan_version_id: "plan-1", updated_at: "2026-11-10T11:00:00.000Z" },
      { user_id: A, log_date: "2026-11-05", state: day(true), plan_version_id: "plan-1", updated_at: "2026-11-10T11:00:00.000Z" },
      { user_id: B, log_date: "2026-11-05", state: { secret: true }, plan_version_id: "plan-1", updated_at: "2026-11-10T11:00:00.000Z" },
    );
    const single = await queue.pullDay("2026-11-03");
    assert.equal(single.ok, true);
    assert.equal(single.state.planVersionId, "plan-1");
    assert.equal(single.needsBackfill, true, `${mode}: pide completar la versión del plan`);
    assert.equal((await queue.pullDay("2026-11-03", { isStale: () => true })).stale, true);
    env.online = false;
    await queue.pushDay("2026-11-04", day(true));
    const pending = await queue.pullDay("2026-11-04");
    assert.deepEqual([pending.ok, pending.pending, pending.state], [true, true, undefined]);
    const all = await queue.pullAllDays({ from: "2026-11-01", to: "2026-11-30" }, { isStale: (ds) => ds === "2026-11-05" });
    assert.equal(all.ok, true);
    assert.deepEqual(Object.keys(all.days), ["2026-11-03"], `${mode}: omite pendientes, cambios en curso y otros usuarios`);
  }

  // pesos: borrar sin peso, primer ciclo sin cycle_start y copia local.
  {
    const remote = memoryRemote();
    const { queue, env } = setup({ async, remote });
    remote.tables.weight_log.push(
      { user_id: A, cycle_start: START, week: 1, kg: 82, bf_pct: 20, updated_at: "2026-11-10T11:00:00.000Z" },
      { user_id: A, cycle_start: START, week: 3, kg: 80, bf_pct: null, updated_at: "2026-11-10T11:00:00.000Z" },
    );
    env.online = false;
    await queue.pushWeight(2, 81, null);
    assert.equal((await queue.pushWeight(2, null, null)).status, "skipped", `${mode}: borrar sin red no se encola`);
    const pulled = await queue.pullWeights(() => ({ 2: { kg: 81, bf: null }, 4: { kg: 79, bf: null } }));
    assert.deepEqual(pulled.weights, { 1: { kg: 82, bf: 20 }, 2: { kg: 81, bf: null }, 3: { kg: 80, bf: null } },
      `${mode}: conserva lo pendiente y quita lo que el servidor no tiene`);
    env.online = true;
    assert.equal((await queue.pushWeight(3, null, null)).status, "synced");
    assert.equal(remote.tables.weight_log.some((r) => r.week === 3), false);
    env.firstCycle = true;
    remote.fail({ op: "upsert", table: "weight_log", message: "column cycle_start does not exist" });
    assert.equal((await queue.pushWeight(4, 78, null)).status, "synced");
    assert.equal(remote.calls.at(-1).options.onConflict, "user_id,week", `${mode}: primer ciclo usa la tabla sin cycle_start`);
    env.firstCycle = false;
    remote.fail({ op: "upsert", table: "weight_log" });
    assert.equal((await queue.pushWeight(5, 77, null)).status, "queued", `${mode}: con error se encola`);
  }

  // REQ-433: un peso anotado o borrado mientras baja la lista no se pierde ni reaparece.
  {
    const remote = memoryRemote(), hold = (op) => {
      const original = remote[op]; let release;
      const gate = new Promise((resolve) => { release = resolve; });
      remote[op] = async (...args) => {
        remote[op] = original;
        if (op === "select") { const result = await original(...args); await gate; return result; }
        await gate; return original(...args);
      };
      return release;
    };
    const row = (week, kg) => ({ user_id: A, cycle_start: START, week, kg, bf_pct: null, updated_at: "2026-11-10T11:00:00.000Z" });
    const { queue } = setup({ async, remote });
    remote.tables.weight_log.push(row(1, 82), row(2, 81), row(3, 80));
    let local = { 1: { kg: 82, bf: null }, 2: { kg: 81, bf: null }, 3: { kg: 80, bf: null }, 9: { kg: 70, bf: null } };
    const release = hold("select"), pull = queue.pullWeights(() => local);
    local = { ...local, 2: { kg: 79, bf: null }, 4: { kg: 78, bf: null } }; delete local[3];
    for (const [week, kg] of [[2, 79], [4, 78], [3, null]]) assert.equal((await queue.pushWeight(week, kg, null)).status, "synced");
    release();
    assert.deepEqual((await pull).weights, { 1: { kg: 82, bf: null }, 2: { kg: 79, bf: null }, 4: { kg: 78, bf: null } },
      `${mode}: lo que cambió durante la descarga manda; lo demás sigue al servidor`);
    // El guardado empezó antes que la descarga y termina después.
    const sent = hold("upsert"); local = { ...local, 5: { kg: 77, bf: null } };
    const push = queue.pushWeight(5, 77, null);
    assert.deepEqual((await queue.pullWeights(() => local)).weights[5], { kg: 77, bf: null }, `${mode}: conserva lo que se está guardando`);
    sent(); await push;
    remote.tables.weight_log = remote.tables.weight_log.filter((r) => r.week !== 5);
    assert.equal((await queue.pullWeights(() => local)).weights[5], undefined, `${mode}: después vuelve a mandar el servidor`);
  }

  // day_log sin la columna plan_version_id (migración pendiente).
  {
    const { queue, remote, env } = setup({ async });
    remote.fail({ op: "upsert", table: "day_log", message: 'column "plan_version_id" does not exist' });
    const result = await queue.pushDay("2026-11-07", day(true));
    assert.equal(result.status, "synced");
    assert.equal("plan_version_id" in remote.tables.day_log[0], false, `${mode}: reintenta sin la columna`);
    assert.deepEqual(env.pushed, [["2026-11-07", "plan-1"]]);
  }
}

// ── Puras compartidas ─────────────────────────────────────────────────────────
assert.equal(LIB.syncExtraId(0, { name: "Fruta", kcal: 80 }), LIB.syncExtraId(0, { name: "Fruta", kcal: 80 }));
assert.notEqual(LIB.syncExtraId(0, { name: "Fruta" }), LIB.syncExtraId(1, { name: "Fruta" }));
assert.equal(LIB.weekFromKey(LIB.weightKey(7)), 7);
const withLog = LIB.appendResolutionLog({ state: { syncResolutionLog: Array.from({ length: 25 }, (_, i) => ({ i })) } }, "manual_local", {}, { at: "t", clientId: "c" });
assert.equal(withLog.state.syncResolutionLog.length, 21, "el registro de resoluciones guarda las últimas 20 + la nueva");
assert.equal(LIB.payloadSameEnough(CONFLICTS, "weight_log", { kg: "80", bf_pct: null }, { kg: 80, bf_pct: null }), true);

console.log("Sync queue: cola, reintentos, conflictos, merge, aislamiento por usuario y storage síncrono/asíncrono OK.");
