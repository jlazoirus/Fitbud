// NAT-23 — Hermes no trae WebCrypto y `@supabase/auth-js` caería en `Math.random`
// para el verificador PKCE. Se conecta la aleatoriedad nativa antes de crear el cliente.
import * as ExpoCrypto from 'expo-crypto';

type CryptoLike = { getRandomValues?: unknown; subtle?: unknown };

/** Lo que usa auth-js: SHA-256 para PKCE (S256). El resto falla con un error claro. */
const subtle = {
  digest(algorithm: string | { name: string }, data: BufferSource): Promise<ArrayBuffer> {
    const name = (typeof algorithm === 'string' ? algorithm : algorithm.name).toUpperCase();
    if (name !== 'SHA-256') return Promise.reject(new Error(`Resumen no disponible: ${name}`));
    return ExpoCrypto.digest(ExpoCrypto.CryptoDigestAlgorithm.SHA256, data);
  },
  importKey(): Promise<never> {
    return Promise.reject(
      new Error('Sin verificación local de JWT en la app: usar auth.getUser(), no getClaims().'),
    );
  },
};

export function installCrypto(target: { crypto?: unknown } = globalThis): void {
  const current = target.crypto as CryptoLike | undefined;
  const hasRandom = typeof current?.getRandomValues === 'function';
  if (hasRandom && current?.subtle) return;
  const value = current ?? {};
  if (!hasRandom) {
    Object.defineProperty(value, 'getRandomValues', {
      configurable: true,
      value: ExpoCrypto.getRandomValues,
    });
  }
  if (!(value as CryptoLike).subtle) {
    Object.defineProperty(value, 'subtle', { configurable: true, value: subtle });
  }
  if (!current) Object.defineProperty(target, 'crypto', { configurable: true, value });
}

/** Clave aleatoria de 256 bits en hexadecimal, siempre con la API nativa asíncrona. */
export async function randomKeyHex(): Promise<string> {
  const bytes = await ExpoCrypto.getRandomBytesAsync(32);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}
