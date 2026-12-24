import * as nodeCrypto from 'node:crypto';
import { installCrypto, randomKeyHex } from './crypto';

jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
  getRandomValues: jest.fn((array: Uint8Array) => array.fill(7)),
  getRandomBytesAsync: jest.fn(async (size: number) => new Uint8Array(size).fill(10)),
  digest: jest.fn(async (_algorithm: string, data: Uint8Array) => {
    const node = jest.requireActual<typeof nodeCrypto>('node:crypto');
    return new Uint8Array(node.createHash('sha256').update(data).digest()).buffer;
  }),
}));

describe('aleatoriedad nativa', () => {
  it('instala getRandomValues y SHA-256 cuando el motor no los trae', async () => {
    const target: { crypto?: Crypto } = {};
    installCrypto(target);
    expect(target.crypto!.getRandomValues(new Uint8Array(2))).toEqual(new Uint8Array([7, 7]));
    const digest = await target.crypto!.subtle.digest('SHA-256', new TextEncoder().encode('evolv'));
    expect(Buffer.from(digest).toString('hex')).toBe(
      nodeCrypto.createHash('sha256').update('evolv').digest('hex'),
    );
  });

  it('respeta un WebCrypto existente', () => {
    const existing = { getRandomValues: () => undefined, subtle: {} };
    const target = { crypto: existing };
    installCrypto(target);
    expect(target.crypto).toBe(existing);
  });

  it('genera claves de 256 bits en hexadecimal', async () => {
    expect(await randomKeyHex()).toBe('0a'.repeat(32));
  });
});
