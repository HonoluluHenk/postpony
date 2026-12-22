import { afterEach, describe, expect, it } from 'vitest';
import config from '../config';
import { comparePassword, generateId, generateRandomPassword, hashPassword } from './crypto-utils';

describe('crypto-utils (Web Crypto PBKDF2)', () => {
  afterEach(() => {
    config.reset('password-hash-iterations');
  });

  it('hashes and verifies a password (round-trip)', async () => {
    const password = 'organizer-secret';
    const hash = await hashPassword(password);

    expect(hash.startsWith('pbkdf2$')).toBe(true);
    expect(await comparePassword(password, hash)).toBe(true);
  });

  it('hashes with 100 000 iterations by default', async () => {
    expect(await hashPassword('organizer-secret')).toMatch(/^pbkdf2\$100000\$/);
  });

  it('hashes with the configured iteration count; the hash verifies under any later count', async () => {
    config.set('password-hash-iterations', 1000);
    const hash = await hashPassword('organizer-secret');
    config.reset('password-hash-iterations');

    expect(hash).toMatch(/^pbkdf2\$1000\$/);
    expect(await comparePassword('organizer-secret', hash)).toBe(true);
    expect(await comparePassword('wrong-secret', hash)).toBe(false);
  });

  it('rejects a wrong password', async () => {
    const hash = await hashPassword('correct-horse');
    expect(await comparePassword('battery-staple', hash)).toBe(false);
  });

  it('produces a unique salt per hash even for the same password', async () => {
    const password = 'same-password';
    const a = await hashPassword(password);
    const b = await hashPassword(password);

    expect(a).not.toBe(b);
    expect(await comparePassword(password, a)).toBe(true);
    expect(await comparePassword(password, b)).toBe(true);
  });

  it('rejects a stored hash whose digest length differs', async () => {
    const hash = await hashPassword('correct-horse');
    const truncated = hash.slice(0, -4);

    expect(await comparePassword('correct-horse', truncated)).toBe(false);
  });

  it('rejects malformed hash strings', async () => {
    expect(await comparePassword('anything', 'not-a-hash')).toBe(false);
    expect(await comparePassword('anything', '')).toBe(false);
  });

  it('generates unique ids and non-empty passwords', () => {
    const idA = generateId();
    const idB = generateId();
    expect(idA).not.toBe(idB);
    expect(idA).toMatch(/^[0-9a-f-]{36}$/);

    const pw = generateRandomPassword(16);
    expect(pw).toHaveLength(16);
    expect(generateRandomPassword(16)).not.toBe(pw);
  });
});
