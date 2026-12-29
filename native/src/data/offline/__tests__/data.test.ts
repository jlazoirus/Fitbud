import type { DayState } from '../../../core';
import type { SessionStore } from '../../session/encrypted-store';
import { createMemoryStore } from '../../session/memory-store';
import type { Account } from '../account';
import { addProfile, closeApps, createPhone, createServer, CYCLE_START, until } from './phone';

const DAY = '2026-11-03';

afterEach(closeApps);

const eat =
  (meal: string, extra: Record<string, unknown> = {}) =>
  (day: DayState): DayState => ({
    ...day,
    meals: { ...day.meals, [meal]: { ...day.meals[meal], done: true, ...extra } },
  });

function setup() {
  const server = createServer();
  addProfile(server, 'ana');
  addProfile(server, 'beto');
  const phone = createPhone(server);
  /** Otro dispositivo (la web) guarda el día con su propia copia. */
  const web = (user: string, state: Record<string, unknown>, at = phone.clock + 1) => {
    phone.clock = at;
    const row = server.day(user, DAY);
    const next = { state, updated_at: new Date(at).toISOString() };
    if (row) Object.assign(row, next);
    else
      server.tables.day_log!.push({ user_id: user, log_date: DAY, plan_version_id: null, ...next });
  };
  return { server, phone, web };
}

const remoteState = (row: Record<string, unknown> | undefined) => row?.state as DayState;
const idle = (account: Account) => until(() => account.logs.status().pending === 0);

describe('registrar sin conexión', () => {
  it('guarda, sobrevive a cerrar la app y sube al reconectar', async () => {
    const { server, phone } = setup();
    const first = phone.launch();
    const account = await first.signIn('ana');
    phone.online = false;
    await account.logs.updateDay(DAY, eat('desayuno'));
    expect(account.logs.status()).toEqual({ pending: 1, failed: 0, conflict: 0 });
    expect(server.day('ana', DAY)).toBeUndefined();

    const again = phone.launch();
    const reopened = await again.signIn('ana');
    expect(reopened.logs.day(DAY)?.meals.desayuno?.done).toBe(true);
    phone.online = true;
    again.wake();
    await until(() => !!server.day('ana', DAY));
    await idle(reopened);
    expect(remoteState(server.day('ana', DAY)).meals.desayuno?.done).toBe(true);
  });

  it('al reconectar combina con lo que se guardó en otro dispositivo', async () => {
    const { server, phone, web } = setup();
    web('ana', { meals: { desayuno: { done: true } }, extras: [], workoutDone: false });
    const app = phone.launch();
    const account = await app.signIn('ana');
    phone.online = false;
    await account.logs.updateDay(DAY, eat('almuerzo'));
    web('ana', {
      meals: { desayuno: { done: true }, cena: { done: true } },
      extras: [],
      workoutDone: true,
    });
    phone.online = true;
    app.wake();
    await until(() => !!remoteState(server.day('ana', DAY)).meals.almuerzo);
    await idle(account);
    const expected = { desayuno: { done: true }, almuerzo: { done: true }, cena: { done: true } };
    expect(remoteState(server.day('ana', DAY))).toMatchObject({
      meals: expected,
      workoutDone: true,
    });
    expect(account.logs.day(DAY)).toMatchObject({ meals: expected, workoutDone: true });
  });

  it('también con red mira el servidor antes de subir (H-05)', async () => {
    const { server, phone, web } = setup();
    const account = await phone.launch().signIn('ana');
    web('ana', { meals: { desayuno: { done: true } }, extras: [], workoutDone: false });
    await account.logs.updateDay(DAY, eat('almuerzo'));
    await idle(account);
    expect(Object.keys(remoteState(server.day('ana', DAY)).meals).sort()).toEqual([
      'almuerzo',
      'desayuno',
    ]);
  });
});

describe('cambios que se cruzan', () => {
  it('dos registros seguidos no se pisan en la cola', async () => {
    const { server, phone } = setup();
    const account = await phone.launch().signIn('ana');
    phone.online = false;
    await Promise.all([
      account.logs.updateDay(DAY, eat('desayuno')),
      account.logs.updateDay(DAY, eat('almuerzo')),
      account.logs.updateDay('2026-11-04', eat('cena')),
      account.logs.setWeight(1, 80.5, 21),
    ]);
    expect(account.logs.status().pending).toBe(3);
    phone.online = true;
    await account.logs.sync();
    expect(Object.keys(remoteState(server.day('ana', DAY)).meals)).toEqual([
      'desayuno',
      'almuerzo',
    ]);
    expect(server.day('ana', '2026-11-04')).toBeDefined();
    expect(server.tables.weight_log).toEqual([
      expect.objectContaining({ user_id: 'ana', cycle_start: CYCLE_START, week: 1, kg: 80.5 }),
    ]);
  });

  it('lo editado mientras el día sube no se pierde ni borra lo del otro dispositivo', async () => {
    const { server, phone, web } = setup();
    const account = await phone.launch().signIn('ana');
    web('ana', { meals: { cena: { done: true } }, extras: [], workoutDone: false });
    server.before = async (method) => {
      if (method !== 'POST') return;
      server.before = null;
      await account.logs.updateDay(DAY, eat('almuerzo'));
    };
    await account.logs.updateDay(DAY, eat('desayuno'));
    await until(() => !!remoteState(server.day('ana', DAY)).meals.almuerzo);
    await idle(account);
    const meals = ['almuerzo', 'cena', 'desayuno'];
    expect(Object.keys(remoteState(server.day('ana', DAY)).meals).sort()).toEqual(meals);
    expect(Object.keys(account.logs.day(DAY)!.meals).sort()).toEqual(meals);
  });

  it('una lectura que empezó antes no pisa lo recién registrado', async () => {
    const { server, phone, web } = setup();
    const account = await phone.launch().signIn('ana');
    web('ana', { meals: {}, extras: [], workoutDone: true });
    server.before = async (method, table) => {
      if (method !== 'GET' || table !== 'day_log') return;
      server.before = null;
      await account.logs.updateDay(DAY, eat('desayuno'));
    };
    await account.logs.pull();
    expect(account.logs.day(DAY)?.meals.desayuno?.done).toBe(true);
    await until(() => remoteState(server.day('ana', DAY)).meals.desayuno?.done === true);
    await idle(account);
    expect(remoteState(server.day('ana', DAY)).workoutDone).toBe(true);
  });

  it('un error del servidor conserva una sola mutación y la última versión', async () => {
    const { server, phone } = setup();
    const account = await phone.launch().signIn('ana');
    server.down = true;
    await account.logs.updateDay(DAY, eat('desayuno'));
    for (let i = 0; i < 3; i += 1) await account.logs.sync();
    expect(account.logs.status()).toEqual({ pending: 0, failed: 1, conflict: 0 });
    await account.logs.updateDay(DAY, eat('desayuno', { done: false }));
    server.down = false;
    await account.logs.sync();
    expect(account.logs.status()).toEqual({ pending: 0, failed: 0, conflict: 0 });
    expect(remoteState(server.day('ana', DAY)).meals.desayuno?.done).toBe(false);
  });
});

describe('conflictos', () => {
  async function conflicted() {
    const context = setup();
    const { phone, web } = context;
    web('ana', { meals: { cena: { done: false } }, extras: [], workoutDone: false });
    const app = phone.launch();
    const account = await app.signIn('ana');
    phone.online = false;
    await account.logs.updateDay(DAY, eat('cena', { nota: 'teléfono' }));
    await account.logs.updateDay(DAY, eat('desayuno'));
    web('ana', { meals: { cena: { done: true, nota: 'web' } }, extras: [], workoutDone: false });
    phone.online = true;
    await account.logs.sync();
    const [conflict] = account.logs.conflicts();
    expect(conflict).toMatchObject({ date: DAY, fields: ['meals.cena'], canMerge: true });
    return { ...context, account, conflict: conflict! };
  }

  it('no elige por la persona: el servidor queda intacto', async () => {
    const { server, account } = await conflicted();
    expect(remoteState(server.day('ana', DAY)).meals).toEqual({
      cena: { done: true, nota: 'web' },
    });
    expect(account.logs.day(DAY)?.meals.cena?.nota).toBe('teléfono');
  });

  it.each([
    ['local', 'teléfono', true],
    ['merge', 'web', true],
    ['remote', 'web', undefined],
  ] as const)('%s', async (choice, note, breakfast) => {
    const { server, account, conflict } = await conflicted();
    await account.logs.resolveConflict(conflict.id, choice);
    await account.logs.sync();
    expect(account.logs.status()).toEqual({ pending: 0, failed: 0, conflict: 0 });
    for (const state of [remoteState(server.day('ana', DAY)), account.logs.day(DAY)!]) {
      expect(state.meals.cena?.nota).toBe(note);
      expect(state.meals.desayuno?.done).toBe(breakfast);
    }
  });

  it('lo editado mientras se detecta entra también en la combinación', async () => {
    const { server, phone, web } = setup();
    web('ana', { meals: { cena: { done: false } }, extras: [], workoutDone: false });
    const account = await phone.launch().signIn('ana');
    web('ana', { meals: { cena: { done: true, nota: 'web' } }, extras: [], workoutDone: false });
    server.before = async () => {
      server.before = null;
      await account.logs.updateDay(DAY, eat('almuerzo'));
    };
    await account.logs.updateDay(DAY, eat('cena', { nota: 'teléfono' }));
    await account.logs.sync();
    await account.logs.resolveConflict(account.logs.conflicts()[0]!.id, 'merge');
    await account.logs.sync();
    expect(remoteState(server.day('ana', DAY)).meals).toMatchObject({
      cena: { nota: 'web' },
      almuerzo: { done: true },
    });
  });

  it('seguir editando el día en disputa no crea un segundo conflicto', async () => {
    const { account } = await conflicted();
    await account.logs.updateDay(DAY, eat('almuerzo'));
    await account.logs.sync();
    expect(account.logs.conflicts()).toHaveLength(1);
    expect(account.logs.day(DAY)?.meals.almuerzo?.done).toBe(true);
  });
});

describe('cuentas en el mismo teléfono', () => {
  it('cada una tiene su base, y nadie sube lo del otro', async () => {
    const { server, phone } = setup();
    const app = phone.launch();
    const ana = await app.signIn('ana');
    phone.online = false;
    await ana.logs.updateDay(DAY, eat('desayuno'));
    // Cuenta desactivada: se cierra sin borrar.
    app.setSession({ status: 'disabled', user: { id: 'ana', email: '' } });
    expect(app.data.getState().status).toBe('closed');
    phone.online = true;
    const beto = await app.signIn('beto');
    await beto.logs.loadDay(DAY);
    expect(beto.logs.day(DAY)).toBeNull();
    expect(beto.logs.status().pending).toBe(0);
    await expect(ana.logs.updateDay(DAY, eat('cena'))).rejects.toThrow('La sesión se cerró.');
    expect(server.tables.day_log).toEqual([]);
    expect(phone.disks.size).toBe(2);

    const back = await app.signIn('ana');
    await until(() => !!server.day('ana', DAY));
    expect(back.logs.day(DAY)?.meals.desayuno?.done).toBe(true);
  });

  it('cerrar sesión sube lo pendiente y borra todo lo de la cuenta', async () => {
    const { server, phone } = setup();
    const app = phone.launch();
    const account = await app.signIn('ana');
    phone.online = false;
    await account.logs.updateDay(DAY, eat('desayuno'));
    phone.online = true;
    await app.signOut('ana');
    expect(remoteState(server.day('ana', DAY)).meals.desayuno?.done).toBe(true);
    expect(await phone.disk('ana').getItem(`day:${DAY}`)).toBeNull();
    expect(await phone.disk('ana').getItem('profile')).toBeNull();
    expect(await phone.disk('ana').getItem('fitbud_syncq_v1')).toBeNull();
  });

  it('una subida en camino no vuelve a escribir tras el borrado', async () => {
    const { server, phone } = setup();
    const app = phone.launch();
    const account = await app.signIn('ana');
    let release = () => {};
    server.before = () => new Promise<void>((resolve) => (release = resolve));
    await account.logs.updateDay(DAY, eat('desayuno'));
    await until(() => server.requests.at(-1)?.table === 'day_log');
    app.setSession({ status: 'signing_out' });
    await app.data.purge('ana');
    server.before = null;
    release();
    await account.logs.sync();
    for (const key of [`day:${DAY}`, 'fitbud_syncq_v1', 'fitbud_sync_meta_v1']) {
      expect(await phone.disk('ana').getItem(key)).toBeNull();
    }
  });

  it('borra también la base de una cuenta que no está abierta', async () => {
    const { phone } = setup();
    await phone.disk('ana').setItem('profile', 'x');
    await phone.launch().data.purge('ana');
    expect(await phone.disk('ana').getItem('profile')).toBeNull();
  });
});

describe('peso', () => {
  it('baja los del ciclo, borra con red y avisa si no la hay', async () => {
    const { server, phone } = setup();
    server.tables.weight_log!.push(
      {
        user_id: 'ana',
        cycle_start: CYCLE_START,
        week: 1,
        kg: 81,
        bf_pct: null,
        updated_at: '2026-11-02T10:00:00Z',
      },
      {
        user_id: 'ana',
        cycle_start: '2026-08-03',
        week: 2,
        kg: 90,
        bf_pct: null,
        updated_at: '2026-08-10T10:00:00Z',
      },
    );
    const account = await phone.launch().signIn('ana');
    expect(account.logs.currentWeights()).toEqual({ 1: { kg: 81, bf: null } });
    phone.online = false;
    await expect(account.logs.removeWeight(1)).rejects.toThrow('Sin conexión');
    expect(account.logs.currentWeights()).toEqual({ 1: { kg: 81, bf: null } });
    phone.online = true;
    await account.logs.removeWeight(1);
    expect(account.logs.currentWeights()).toEqual({});
    expect(server.tables.weight_log).toHaveLength(1);
  });

  it('un peso escrito mientras se borra el anterior queda guardado', async () => {
    const { server, phone } = setup();
    const account = await phone.launch().signIn('ana');
    await account.logs.setWeight(1, 80);
    await account.logs.sync();
    server.before = async (method) => {
      if (method !== 'DELETE') return;
      server.before = null;
      await account.logs.setWeight(1, 79);
    };
    await account.logs.removeWeight(1);
    await account.logs.sync();
    expect(server.tables.weight_log).toEqual([expect.objectContaining({ week: 1, kg: 79 })]);
    expect(account.logs.currentWeights()).toEqual({ 1: { kg: 79, bf: null } });
  });
});

describe('perfil, planes y catálogo', () => {
  it('abre sin red con la última copia, y un fallo no la borra', async () => {
    const { server, phone } = setup();
    server.tables.plan_versions!.push({ id: 7, user_id: 'ana', cycle_number: 1, snapshot: {} });
    server.tables.ingredients = Array.from({ length: 1203 }, (_, id) => ({ id, name: `i${id}` }));
    await phone.launch().signIn('ana');
    phone.online = false;
    const account = await phone.launch().signIn('ana');
    expect(account.profile.get().value?.prefs.planStartDate).toBe(CYCLE_START);
    expect(account.planVersions.get().value).toEqual([expect.objectContaining({ id: 7 })]);
    expect(account.catalog.get().value?.ingredients).toHaveLength(1203);
    phone.online = true;
    server.down = true;
    await account.refresh();
    expect(account.profile.get()).toMatchObject({ failed: true, value: { id: 'ana' } });
  });

  it('guardar preferencias conserva lo que cambió la web', async () => {
    const { server, phone } = setup();
    const account = await phone.launch().signIn('ana');
    const row = server.tables.profiles![0]!;
    row.prefs = { ...(row.prefs as object), campoNuevo: 1, sobra: true };
    await account.updatePrefs({ mealsPerDay: 4, sobra: undefined });
    expect(row.prefs).toEqual({
      planStartDate: CYCLE_START,
      planCycleNumber: 1,
      campoNuevo: 1,
      mealsPerDay: 4,
    });
    expect(account.profile.get().value?.prefs.campoNuevo).toBe(1);
    phone.online = false;
    await expect(account.updatePrefs({ mealsPerDay: 5 })).rejects.toThrow('Sin conexión');
  });

  it('sin sesión en el servidor no confunde «vacío» con «sin datos»', async () => {
    const { phone } = setup();
    const app = phone.launch();
    const account = await app.signIn('ana');
    await account.logs.setWeight(1, 80);
    await account.logs.sync();
    app.expireSession();
    await account.refresh();
    expect(account.logs.currentWeights()).toEqual({ 1: { kg: 80, bf: null } });
    expect(account.profile.get().value?.prefs.planStartDate).toBe(CYCLE_START);
  });
});

describe('almacén del teléfono', () => {
  it('si no responde al abrir, avisa y se recupera', async () => {
    const { phone } = setup();
    let broken = true;
    const store: SessionStore = createMemoryStore();
    const flaky: SessionStore = {
      ...store,
      getItem: (key) => (broken ? Promise.reject(new Error('bloqueado')) : store.getItem(key)),
    };
    const app = phone.launch(() => flaky);
    const opening = app.signIn('ana');
    await until(() => app.data.getState().status === 'unavailable');
    broken = false;
    app.wake();
    await opening;
    expect(app.data.getState().status).toBe('ready');
  });

  it('si no puede guardar, quien registra se entera y se reintenta', async () => {
    const { phone } = setup();
    let full = false;
    const store = createMemoryStore();
    const app = phone.launch(() => ({
      ...store,
      setItem: (key, value) =>
        full ? Promise.reject(new Error('disco lleno')) : store.setItem(key, value),
    }));
    const account = await app.signIn('ana');
    phone.online = false;
    full = true;
    await expect(account.logs.updateDay(DAY, eat('desayuno'))).rejects.toThrow('disco lleno');
    full = false;
    await account.logs.updateDay(DAY, eat('almuerzo'));
    const saved = JSON.parse((await store.getItem(`day:${DAY}`))!) as DayState;
    expect(Object.keys(saved.meals)).toEqual(['desayuno', 'almuerzo']);
  });
});
