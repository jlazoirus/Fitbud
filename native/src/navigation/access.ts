// NAT-25 — a dónde puede entrar una cuenta: onboarding → consentimientos → app.
// Mismas reglas que `onAuth()`, `hasCompleteOnboarding()`, `privacyGateRequired()` y
// `trainingSafetyHold()` en `app/index.html`. Aquí solo se lee; `access.test.ts` compara
// las versiones con la web y NAT-08 (`js/profile-model.js`) reemplaza `hasCompleteOnboarding`.
import type { SessionClient } from '../data/session/controller';
import type { KeyValueStore } from '../data/session/encrypted-store';

export const CONSENT_POLICY_VERSION = '2026-06-15-v2';
export const SAFETY_SCREENING_VERSION = '2026-06-15';
export const REQUIRED_CONSENTS = ['body_progress', 'automated_coach'] as const;
export const SAFETY_HARD_KEYS = ['chest_pain', 'fainting_dizziness', 'clinician_restriction'];
export const MINIMUM_AGE = 18;

export type AccessStage = 'onboarding' | 'consent' | 'app';
/** `unknown`: sin conexión no se sabe; las rutinas lo tratan como pausa. */
export type TrainingSafety = 'clear' | 'hold' | 'unknown';

export interface Access {
  stage: AccessStage;
  training: TrainingSafety;
  /** Nombre del perfil para la barra superior; vacío si no hay. */
  name: string;
}

type Prefs = Record<string, unknown>;
export interface ConsentRow {
  consent_type: string;
  policy_version: string;
  status: string;
}
export interface ScreeningRow {
  screening_version: string;
  age_confirmed: boolean;
  responses: Record<string, unknown> | null;
  has_red_flags: boolean;
}

// La web normaliza deporte, fuerza y días antes de comprobarlos, así que siempre son
// válidos: lo que decide es la fecha de cierre y las cuatro metas.
export function hasCompleteOnboarding(prefs: Prefs): boolean {
  return (
    !!prefs.onboardingCompletedAt &&
    ['calorieTarget', 'proteinTarget', 'carbTarget', 'fatTarget'].every(
      (key) => Number(prefs[key]) > 0,
    )
  );
}

export function decideAccess(
  prefs: Prefs,
  consents: ConsentRow[],
  screening: ScreeningRow | null,
): Access {
  const accepted = REQUIRED_CONSENTS.every((type) =>
    consents.some(
      (row) =>
        row.consent_type === type &&
        row.policy_version === CONSENT_POLICY_VERSION &&
        row.status === 'accepted',
    ),
  );
  const screened =
    Number(prefs.age) >= MINIMUM_AGE &&
    screening?.screening_version === SAFETY_SCREENING_VERSION &&
    screening.age_confirmed;
  const responses = screening?.responses;
  const redFlag =
    responses && typeof responses === 'object'
      ? SAFETY_HARD_KEYS.some((key) => responses[key] === true)
      : !!screening?.has_red_flags;

  return {
    stage:
      prefs.onboardingPending || !hasCompleteOnboarding(prefs)
        ? 'onboarding'
        : accepted && screened
          ? 'app'
          : 'consent',
    training: screened && !redFlag ? 'clear' : 'hold',
    name: typeof prefs.name === 'string' ? prefs.name.trim() : '',
  };
}

export type AccessState =
  | { status: 'loading' }
  /** No se pudo leer y este teléfono no recuerda que la cuenta ya estaba lista. */
  | { status: 'unavailable' }
  | { status: 'ready'; access: Access };

export interface AccessDeps {
  getClient(): Promise<Pick<SessionClient, 'from'>>;
  /** Recuerda qué cuenta ya podía entrar, para abrir sin conexión. Nada de salud. */
  markers: KeyValueStore;
  timeoutMs?: number;
}

const READY_KEY = 'evolv.access.ready';
const readyValue = (userId: string) =>
  [userId, CONSENT_POLICY_VERSION, SAFETY_SCREENING_VERSION].join('|');

export class AccessController {
  private state: AccessState = { status: 'loading' };
  private readonly listeners = new Set<() => void>();
  private userId: string | null = null;
  private loading: Promise<void> | null = null;

  constructor(private readonly deps: AccessDeps) {}

  getState = (): AccessState => this.state;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  private setState(next: AccessState) {
    this.state = next;
    for (const listener of [...this.listeners]) listener();
  }

  /** Cambia de cuenta. Lo que estuviera en camino para la anterior se descarta. */
  async setUser(userId: string | null): Promise<void> {
    if (userId === this.userId) return;
    this.userId = userId;
    this.loading = null;
    this.setState({ status: 'loading' });
    if (!userId) return;
    const refresh = this.refresh();
    const ready = await this.deps.markers.getItem(READY_KEY).catch(() => null);
    if (this.userId === userId && this.state.status !== 'ready' && ready === readyValue(userId)) {
      this.setState({ status: 'ready', access: { stage: 'app', training: 'unknown', name: '' } });
    }
    await refresh;
  }

  /** Vuelve a leer. Si falla, lo que ya se sabía se conserva. */
  refresh(): Promise<void> {
    const { userId } = this;
    if (!userId) return Promise.resolve();
    if (!this.loading) {
      const attempt = this.load(userId).finally(() => {
        if (this.loading === attempt) this.loading = null;
      });
      this.loading = attempt;
    }
    return this.loading;
  }

  retry(): Promise<void> {
    if (this.state.status === 'unavailable') this.setState({ status: 'loading' });
    return this.refresh();
  }

  private async load(userId: string): Promise<void> {
    const giveUp = () => {
      if (this.userId === userId && this.state.status === 'loading') {
        this.setState({ status: 'unavailable' });
      }
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    const expired = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error('timeout')), this.deps.timeoutMs ?? 10000);
    });
    try {
      const access = await Promise.race([this.read(userId), expired]);
      if (this.userId !== userId) return;
      this.setState({ status: 'ready', access });
      await (
        access.stage === 'app'
          ? this.deps.markers.setItem(READY_KEY, readyValue(userId))
          : this.deps.markers.removeItem(READY_KEY)
      ).catch(() => undefined);
    } catch {
      giveUp();
    } finally {
      clearTimeout(timer);
    }
  }

  private async read(userId: string): Promise<Access> {
    const client = await this.deps.getClient();
    const [profile, consents, screening] = await Promise.all([
      client.from('profiles').select('prefs').eq('id', userId).maybeSingle(),
      client
        .from('user_consents')
        .select('consent_type,policy_version,status')
        .eq('user_id', userId)
        .eq('policy_version', CONSENT_POLICY_VERSION),
      client
        .from('safety_screenings')
        .select('screening_version,age_confirmed,responses,has_red_flags')
        .eq('user_id', userId)
        .eq('screening_version', SAFETY_SCREENING_VERSION)
        .maybeSingle(),
    ]);
    const error = profile.error ?? consents.error ?? screening.error;
    if (error) throw error;
    const prefs: unknown = profile.data?.prefs;
    return decideAccess(
      prefs && typeof prefs === 'object' ? (prefs as Prefs) : {},
      (consents.data ?? []) as ConsentRow[],
      screening.data as ScreeningRow | null,
    );
  }

  /** Al cerrar sesión (REQ-156). */
  forget(): Promise<void> {
    return this.deps.markers.removeItem(READY_KEY);
  }
}
