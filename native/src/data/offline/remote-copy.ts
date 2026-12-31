// NAT-24 — datos que manda el servidor (perfil, versiones de plan, catálogo) con la última
// copia guardada en el teléfono para abrir sin conexión.
import type { LocalState } from './local-state';

export interface CopyState<T> {
  /** `null`: todavía no hay copia en este teléfono. */
  value: T | null;
  /** Última lectura del servidor (ms). */
  fetchedAt: number | null;
  /** La última lectura falló; `value` conserva lo anterior. */
  failed: boolean;
}

interface Saved<T> {
  version: number;
  fetchedAt: number;
  value: T;
}

export interface RemoteCopyOptions<T> {
  key: string;
  /** Sube cuando cambia la forma de lo guardado: una copia de otra versión se descarta. */
  version: number;
  read(): Promise<T>;
  now(): number;
  onChange(): void;
}

export class RemoteCopy<T> {
  private state: CopyState<T> = { value: null, fetchedAt: null, failed: false };
  private reading: Promise<boolean> | null = null;
  private revision = 0;

  constructor(
    private readonly local: LocalState,
    private readonly options: RemoteCopyOptions<T>,
  ) {}

  /** Lee la copia del teléfono. */
  async open(): Promise<void> {
    const { key, version } = this.options;
    await this.local.load([key]);
    const saved = this.local.readJson<Saved<T>>(key);
    if (saved?.version !== version) return;
    this.state = { value: saved.value, fetchedAt: saved.fetchedAt, failed: false };
  }

  get = (): CopyState<T> => this.state;

  set(value: T): void {
    const { key, version, now, onChange } = this.options;
    this.revision += 1;
    this.state = { value, fetchedAt: now(), failed: false };
    this.local.writeJson(key, { version, fetchedAt: this.state.fetchedAt, value });
    onChange();
  }

  /** Vuelve a leer del servidor si la copia es más vieja que `maxAgeMs`. */
  refresh(maxAgeMs = 0): Promise<boolean> {
    const { fetchedAt } = this.state;
    if (fetchedAt !== null && maxAgeMs && this.options.now() - fetchedAt < maxAgeMs) {
      return Promise.resolve(true);
    }
    this.reading ??= this.readRemote().finally(() => {
      this.reading = null;
    });
    return this.reading;
  }

  private async readRemote(): Promise<boolean> {
    const { revision } = this;
    try {
      const value = await this.options.read();
      // Se guardó algo más nuevo mientras se leía.
      if (revision === this.revision) this.set(value);
      return true;
    } catch {
      if (!this.state.failed) {
        this.state = { ...this.state, failed: true };
        this.options.onChange();
      }
      return false;
    }
  }
}
