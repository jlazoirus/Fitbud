// NAT-24 — copia en memoria del almacén cifrado de una cuenta. Leer y escribir es síncrono,
// como `localStorage` en la web: la cola compartida lee, cambia y reescribe la lista entera, y
// con un almacén asíncrono dos registros seguidos podrían pisarse. El disco se escribe detrás,
// en orden; `settled()` avisa cuando ya quedó guardado.
import type { KeyValueStore } from '../session/encrypted-store';

export class LocalState {
  private readonly values = new Map<string, string | null>();
  private dirty = new Map<string, string | null>();
  private writing: Promise<void> | null = null;

  constructor(private readonly store: KeyValueStore) {}

  async load(keys: readonly string[]): Promise<void> {
    for (const key of keys) {
      if (this.values.has(key)) continue;
      const value = await this.store.getItem(key);
      // Pudo escribirse mientras se leía: manda lo nuevo.
      if (!this.values.has(key)) this.values.set(key, value);
    }
  }

  get(key: string): string | null {
    const value = this.values.get(key);
    if (value === undefined) throw new Error(`Dato local sin cargar: ${key}`);
    return value;
  }

  set(key: string, value: string | null): void {
    this.values.set(key, value);
    this.dirty.delete(key);
    this.dirty.set(key, value);
    // Tras el cambio completo, para escribir una sola vez cada clave.
    queueMicrotask(() => void this.settled().catch(() => undefined));
  }

  readJson<T>(key: string): T | null {
    try {
      return JSON.parse(this.get(key) ?? 'null') as T | null;
    } catch {
      return null;
    }
  }

  writeJson(key: string, value: unknown): void {
    this.set(key, JSON.stringify(value));
  }

  /** Lanza si el teléfono no pudo guardar; lo pendiente se conserva y se reintenta. */
  settled(): Promise<void> {
    if (!this.writing && !this.dirty.size) return Promise.resolve();
    this.writing ??= this.write();
    return this.writing;
  }

  private async write(): Promise<void> {
    try {
      for (;;) {
        const next = this.dirty.entries().next();
        if (next.done) return;
        const [key, value] = next.value;
        this.dirty.delete(key);
        try {
          if (value === null) await this.store.removeItem(key);
          else await this.store.setItem(key, value);
        } catch (error) {
          if (!this.dirty.has(key)) this.dirty = new Map([[key, value], ...this.dirty]);
          throw error;
        }
      }
    } finally {
      this.writing = null;
    }
  }
}
