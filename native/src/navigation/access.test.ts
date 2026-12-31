import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createMemoryStore } from '../data/session/memory-store';
import {
  AccessController,
  CONSENT_POLICY_VERSION,
  MINIMUM_AGE,
  REQUIRED_CONSENTS,
  SAFETY_HARD_KEYS,
  SAFETY_SCREENING_VERSION,
  decideAccess,
  type AccessDeps,
} from './access';

const prefs = {
  onboardingCompletedAt: '2026-12-01T00:00:00Z',
  calorieTarget: 2000,
  proteinTarget: 140,
  carbTarget: 200,
  fatTarget: 60,
  age: 30,
  name: ' Ana ',
};
const consents = REQUIRED_CONSENTS.map((consent_type) => ({
  consent_type,
  policy_version: CONSENT_POLICY_VERSION,
  status: 'accepted',
}));
const screening = {
  screening_version: SAFETY_SCREENING_VERSION,
  age_confirmed: true,
  responses: {} as Record<string, unknown> | null,
  has_red_flags: false,
};

it('usa las mismas versiones y claves que la web', () => {
  const html = readFileSync(join(__dirname, '../../../app/index.html'), 'utf8');
  for (const line of [
    `const CONSENT_POLICY_VERSION="${CONSENT_POLICY_VERSION}";`,
    `const SAFETY_SCREENING_VERSION="${SAFETY_SCREENING_VERSION}";`,
    `const MINIMUM_AGE=${MINIMUM_AGE};`,
    `const REQUIRED_CONSENTS=${JSON.stringify(REQUIRED_CONSENTS)};`,
    `const SAFETY_HARD_KEYS=${JSON.stringify(SAFETY_HARD_KEYS)};`,
  ]) {
    expect(html).toContain(line);
  }
});

describe('decideAccess', () => {
  const stage = (p: object, c = consents, s: typeof screening | null = screening) =>
    decideAccess(p as Record<string, unknown>, c, s).stage;

  it('abre la app solo con todo completo', () => {
    expect(decideAccess(prefs, consents, screening)).toEqual({
      stage: 'app',
      training: 'clear',
      name: 'Ana',
    });
  });

  it('pide onboarding si falta, si falta una meta o si empieza un ciclo nuevo', () => {
    expect(stage({})).toBe('onboarding');
    expect(stage({ ...prefs, onboardingCompletedAt: null })).toBe('onboarding');
    expect(stage({ ...prefs, fatTarget: 0 })).toBe('onboarding');
    expect(stage({ ...prefs, onboardingPending: true })).toBe('onboarding');
  });

  it('pide consentimientos o evaluación cuando no están vigentes', () => {
    expect(stage(prefs, consents.slice(1))).toBe('consent');
    expect(stage(prefs, [{ ...consents[0], status: 'withdrawn' }, consents[1]])).toBe('consent');
    expect(stage(prefs, consents, null)).toBe('consent');
    expect(stage(prefs, consents, { ...screening, screening_version: '2025' })).toBe('consent');
    expect(stage(prefs, consents, { ...screening, age_confirmed: false })).toBe('consent');
    expect(stage({ ...prefs, age: 17 })).toBe('consent');
    expect(stage({ ...prefs, age: undefined })).toBe('consent');
  });

  it('pausa el entrenamiento solo con señales graves (REQ-311)', () => {
    const training = (responses: Record<string, unknown> | null, has_red_flags = true) =>
      decideAccess(prefs, consents, { ...screening, responses, has_red_flags }).training;
    expect(training({ chest_pain: true })).toBe('hold');
    expect(training({ acute_injury: true })).toBe('clear');
    expect(training(null)).toBe('hold');
    expect(training(null, false)).toBe('clear');
    expect(decideAccess(prefs, consents, null).training).toBe('hold');
  });
});

describe('AccessController', () => {
  type Remote = { prefs?: object; fail?: boolean; hang?: boolean };

  function setup(remote: Remote, markers = createMemoryStore(), timeoutMs = 20) {
    const result = (table: string) => {
      if (remote.hang) return new Promise(() => undefined);
      if (remote.fail) return Promise.resolve({ data: null, error: new Error('sin red') });
      const data =
        table === 'profiles'
          ? { prefs: remote.prefs }
          : table === 'user_consents'
            ? consents
            : screening;
      return Promise.resolve({ data, error: null });
    };
    const from = jest.fn((table: string) => {
      const query = {
        select: () => query,
        eq: () => query,
        maybeSingle: () => result(table),
        then: (ok: (value: unknown) => unknown, ko: (error: unknown) => unknown) =>
          result(table).then(ok, ko),
      };
      return query;
    });
    const client = { from } as unknown as Awaited<ReturnType<AccessDeps['getClient']>>;
    const access = new AccessController({ getClient: async () => client, markers, timeoutMs });
    return { access, markers, from };
  }
  const stageOf = (access: AccessController) => {
    const state = access.getState();
    return state.status === 'ready' ? state.access.stage : state.status;
  };

  it('sin conexión abre una cuenta que ya estaba lista, sin afirmar que puede entrenar', async () => {
    const remote: Remote = { prefs };
    const { access, markers } = setup(remote);
    await access.setUser('ana');
    expect(stageOf(access)).toBe('app');

    const offline = setup({ fail: true }, markers).access;
    await offline.setUser('ana');
    expect(offline.getState()).toEqual({
      status: 'ready',
      access: { stage: 'app', training: 'unknown', name: '' },
    });
  });

  it('no abre otra cuenta con lo recordado, ni la misma tras cerrar sesión', async () => {
    const { access, markers } = setup({ prefs });
    await access.setUser('ana');
    const other = setup({ fail: true }, markers).access;
    await other.setUser('beto');
    expect(stageOf(other)).toBe('unavailable');

    await access.forget();
    const again = setup({ fail: true }, markers).access;
    await again.setUser('ana');
    expect(stageOf(again)).toBe('unavailable');
  });

  it('lo que dice el servidor corrige lo recordado', async () => {
    const { access, markers } = setup({ prefs });
    await access.setUser('ana');
    const newCycle = setup({ prefs: { ...prefs, onboardingPending: true } }, markers).access;
    await newCycle.setUser('ana');
    expect(stageOf(newCycle)).toBe('onboarding');
    const offline = setup({ fail: true }, markers).access;
    await offline.setUser('ana');
    expect(stageOf(offline)).toBe('unavailable');
  });

  it('un fallo posterior conserva el acceso y reintentar lo recupera', async () => {
    const remote: Remote = { fail: true };
    const { access } = setup(remote);
    await access.setUser('ana');
    expect(stageOf(access)).toBe('unavailable');
    Object.assign(remote, { fail: false, prefs });
    await access.retry();
    expect(stageOf(access)).toBe('app');
    remote.fail = true;
    await access.refresh();
    expect(stageOf(access)).toBe('app');
  });

  it('una red que no responde no deja la app esperando', async () => {
    const { access } = setup({ hang: true });
    await access.setUser('ana');
    expect(stageOf(access)).toBe('unavailable');
  });

  it('descarta la respuesta de una cuenta que ya salió', async () => {
    const { access, markers } = setup({ prefs });
    const pending = access.setUser('ana');
    await access.setUser(null);
    await pending;
    expect(stageOf(access)).toBe('loading');
    expect(await markers.getItem('evolv.access.ready')).toBeNull();
  });

  it('no repite lecturas simultáneas', async () => {
    const { access, from } = setup({ prefs });
    await Promise.all([access.setUser('ana'), access.refresh(), access.refresh()]);
    expect(from).toHaveBeenCalledTimes(3);
  });
});
