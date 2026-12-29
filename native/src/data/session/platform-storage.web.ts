// NAT-23 — la vista web es solo de desarrollo: no hay SQLCipher ni SecureStore, así que
// la sesión vive en memoria y se pierde al recargar. Nunca se guarda en claro.
import type { KeyValueStore, SessionStore } from './encrypted-store';
import { createMemoryStore } from './memory-store';

export const createSessionStore = (): SessionStore => createMemoryStore();
export const markerStore: KeyValueStore = createMemoryStore();
export const createUserStore = (_userId: string): SessionStore => createMemoryStore();
