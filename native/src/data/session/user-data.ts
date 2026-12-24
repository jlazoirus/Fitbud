// NAT-23 — quién guarda datos por usuario en el teléfono y cómo se borran (REQ-156).
// Los repositorios de NAT-24 se registran aquí al cargar el módulo, antes de que arranque
// la sesión. Si la app muere a mitad del borrado, la marca hace que se repita al abrirla.
import type { KeyValueStore } from './encrypted-store';

export interface UserDataOwner {
  /** Último intento de enviar lo pendiente antes de cerrar sesión (con tiempo límite). */
  flush?(userId: string): Promise<void>;
  /** Borra todo lo de esa cuenta: base, cola y claves. Debe poder repetirse. */
  purge(userId: string): Promise<void>;
}

const PENDING_KEY = 'evolv.purge.pending';

export interface UserDataRegistry {
  register(owner: UserDataOwner): () => void;
  flush(userId: string): Promise<void>;
  markPending(userId: string): Promise<void>;
  pending(): Promise<string[]>;
  /** Borra lo de cada cuenta pendiente. Lanza si algo falló; la marca se conserva. */
  purgePending(): Promise<void>;
}

export function createUserDataRegistry(markers: KeyValueStore): UserDataRegistry {
  const owners = new Set<UserDataOwner>();

  async function pending(): Promise<string[]> {
    const raw = await markers.getItem(PENDING_KEY);
    if (!raw) return [];
    try {
      const ids: unknown = JSON.parse(raw);
      return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === 'string') : [];
    } catch {
      return [];
    }
  }

  return {
    register(owner) {
      owners.add(owner);
      return () => void owners.delete(owner);
    },
    async flush(userId) {
      await Promise.allSettled([...owners].map(async (owner) => owner.flush?.(userId)));
    },
    async markPending(userId) {
      const ids = new Set(await pending());
      ids.add(userId);
      await markers.setItem(PENDING_KEY, JSON.stringify([...ids]));
    },
    pending,
    async purgePending() {
      for (const userId of await pending()) {
        const results = await Promise.allSettled([...owners].map(async (o) => o.purge(userId)));
        const failed = results.find((r) => r.status === 'rejected');
        if (failed) throw failed.reason;
      }
      await markers.removeItem(PENDING_KEY);
    },
  };
}
