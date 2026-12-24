import type { SessionStore } from './encrypted-store';

export function createMemoryStore(): SessionStore {
  const values = new Map<string, string>();
  return {
    getItem: async (key) => values.get(key) ?? null,
    setItem: async (key, value) => void values.set(key, value),
    removeItem: async (key) => void values.delete(key),
    destroy: async () => values.clear(),
  };
}
