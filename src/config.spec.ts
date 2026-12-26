import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadDotEnv } from './config';

describe('loadDotEnv', () => {
  let dir: string;
  let cwd: string;

  beforeEach(() => {
    cwd = process.cwd();
    dir = mkdtempSync(join(tmpdir(), 'postpony-dotenv-'));
    process.chdir(dir);
  });

  afterEach(() => {
    process.chdir(cwd);
    rmSync(dir, { recursive: true, force: true });
    delete process.env['POSTPONY_TEST_LOAD_DOT_ENV'];
  });

  it('loads .env values into process.env', async () => {
    writeFileSync(join(dir, '.env'), 'POSTPONY_TEST_LOAD_DOT_ENV=loaded123\n');
    await loadDotEnv();
    expect(process.env['POSTPONY_TEST_LOAD_DOT_ENV']).toBe('loaded123');
  });

  it('is a no-op when no .env exists', async () => {
    await expect(loadDotEnv()).resolves.toBeUndefined();
  });
});

describe('config required-field validation', () => {
  // The config singleton reads process.env at import time, so every scenario
  // re-imports the module with a fresh registry under a stubbed environment.
  async function freshConfig(): Promise<typeof import('./config')> {
    vi.resetModules();
    return await import('./config');
  }

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('throws when db-url is missing', async () => {
    vi.stubEnv('APP_DB_URL', '');
    await expect(freshConfig()).rejects.toThrow('Missing required config: db-url');
  });

  it('throws when a non-file db-url carries no auth token', async () => {
    vi.stubEnv('APP_DB_URL', 'libsql://example.turso.io');
    vi.stubEnv('APP_DB_AUTH_TOKEN', '');
    await expect(freshConfig()).rejects.toThrow('Missing required config: db-auth-token');
  });

  it('accepts a tokenless non-file db-url when an auth token is provided', async () => {
    vi.stubEnv('APP_DB_URL', 'libsql://example.turso.io');
    vi.stubEnv('APP_DB_AUTH_TOKEN', 'secret');
    const { default: config } = await freshConfig();
    expect(config.get('db-url')).toBe('libsql://example.turso.io');
  });

  it('defaults the fixtures dir when use-fixtures is set without one', async () => {
    vi.stubEnv('APP_USE_FIXTURES', 'true');
    vi.stubEnv('APP_CLICK_TT_FIXTURES_DIR', '');
    const { default: config } = await freshConfig();
    expect(config.get('click-tt-fixtures-dir')).toBe('./src/lib/__fixtures__');
  });

  it('switches use-fixtures on when a fixtures dir is set without the flag', async () => {
    vi.stubEnv('APP_USE_FIXTURES', 'false');
    vi.stubEnv('APP_CLICK_TT_FIXTURES_DIR', '/tmp/custom-fixtures');
    const { default: config } = await freshConfig();
    expect(config.get('use-fixtures')).toBe(true);
    expect(config.get('click-tt-fixtures-dir')).toBe('/tmp/custom-fixtures');
  });

  it('defaults the TLS certificate directory to developer-local settings', async () => {
    vi.stubEnv('APP_TLS_CERT_DIR', undefined);
    const { default: config } = await freshConfig();
    expect(config.get('tls-cert-dir')).toBe('developer-local-settings/conf/certs');
  });

  it('gives a click-tt.ch request 10 seconds by default', async () => {
    vi.stubEnv('APP_CLICK_TT_FETCH_TIMEOUT_MS', undefined);
    const { default: config } = await freshConfig();
    expect(config.get('click-tt-fetch-timeout-ms')).toBe(10_000);
  });

  it('reads the click-tt.ch time limit as a number', async () => {
    vi.stubEnv('APP_CLICK_TT_FETCH_TIMEOUT_MS', '2500');
    const { default: config } = await freshConfig();
    expect(config.get('click-tt-fetch-timeout-ms')).toBe(2500);
  });

  it.each(['0', '-1', '2.5', '2500ms', 'abc'])(
    'refuses %s as the click-tt.ch time limit',
    async (value) => {
      vi.stubEnv('APP_CLICK_TT_FETCH_TIMEOUT_MS', value);
      await expect(freshConfig()).rejects.toThrow('click-tt-fetch-timeout-ms');
    },
  );

  it('leaves the clock unpinned by default', async () => {
    vi.stubEnv('APP_FIXED_NOW', undefined);
    const { default: config } = await freshConfig();
    expect(config.get('fixed-now')).toBe('');
  });

  it('accepts an ISO instant as the pinned clock', async () => {
    vi.stubEnv('APP_FIXED_NOW', '2026-12-20T08:00:00Z');
    const { default: config } = await freshConfig();
    expect(config.get('fixed-now')).toBe('2026-12-20T08:00:00Z');
  });

  it('refuses a pinned clock that is not an ISO instant', async () => {
    vi.stubEnv('APP_FIXED_NOW', '2026-12-20T08:00:00');
    await expect(freshConfig()).rejects.toThrow('fixed-now');
  });

  it('leaves the test clock off by default', async () => {
    vi.stubEnv('APP_TEST_CLOCK', undefined);
    const { default: config } = await freshConfig();
    expect(config.get('test-clock')).toBe(false);
  });

  it('turns the test clock on next to the fixtures', async () => {
    vi.stubEnv('APP_TEST_CLOCK', 'true');
    vi.stubEnv('APP_CLICK_TT_FIXTURES_DIR', './src/lib/__fixtures__');
    const { default: config } = await freshConfig();
    expect(config.get('test-clock')).toBe(true);
  });

  it('refuses the test clock without the fixtures', async () => {
    vi.stubEnv('APP_TEST_CLOCK', 'true');
    vi.stubEnv('APP_USE_FIXTURES', 'false');
    vi.stubEnv('APP_CLICK_TT_FIXTURES_DIR', '');
    await expect(freshConfig()).rejects.toThrow(
      'Config test-clock (APP_TEST_CLOCK) needs use-fixtures (APP_USE_FIXTURES)',
    );
  });

  it('hashes passwords with 100 000 iterations by default', async () => {
    vi.stubEnv('APP_PASSWORD_HASH_ITERATIONS', undefined);
    vi.stubEnv('APP_USE_FIXTURES', 'false');
    vi.stubEnv('APP_CLICK_TT_FIXTURES_DIR', '');
    const { default: config } = await freshConfig();
    expect(config.get('password-hash-iterations')).toBe(100_000);
  });

  it('lowers the password-hash cost next to the fixtures', async () => {
    vi.stubEnv('APP_PASSWORD_HASH_ITERATIONS', '1000');
    vi.stubEnv('APP_CLICK_TT_FIXTURES_DIR', './src/lib/__fixtures__');
    const { default: config } = await freshConfig();
    expect(config.get('password-hash-iterations')).toBe(1000);
  });

  it('refuses a lowered password-hash cost without the fixtures', async () => {
    vi.stubEnv('APP_PASSWORD_HASH_ITERATIONS', '99999');
    vi.stubEnv('APP_USE_FIXTURES', 'false');
    vi.stubEnv('APP_CLICK_TT_FIXTURES_DIR', '');
    await expect(freshConfig()).rejects.toThrow(
      'Config password-hash-iterations (APP_PASSWORD_HASH_ITERATIONS) is 99999: below 100000 it needs use-fixtures (APP_USE_FIXTURES)',
    );
  });

  it.each(['0', '-1', '1000.5', 'abc'])('refuses %s as the password-hash cost', async (value) => {
    vi.stubEnv('APP_PASSWORD_HASH_ITERATIONS', value);
    vi.stubEnv('APP_CLICK_TT_FIXTURES_DIR', './src/lib/__fixtures__');
    await expect(freshConfig()).rejects.toThrow('password-hash-iterations');
  });

  it('leaves version and commit empty by default', async () => {
    vi.stubEnv('APP_VERSION', undefined);
    vi.stubEnv('APP_COMMIT', undefined);
    const { default: config } = await freshConfig();
    expect(config.get('app-version')).toBe('');
    expect(config.get('commit')).toBe('');
  });

  it.each(['1.1.0', '10.20.30-dev', ''])('accepts "%s" as the version', async (value) => {
    vi.stubEnv('APP_VERSION', value);
    const { default: config } = await freshConfig();
    expect(config.get('app-version')).toBe(value);
  });

  it.each(['v1.1.0', '1.1', '1.1.0-beta', '1.1.0-dev.1', 'abc'])(
    'refuses "%s" as the version',
    async (value) => {
      vi.stubEnv('APP_VERSION', value);
      await expect(freshConfig()).rejects.toThrow('app-version: must be X.Y.Z or X.Y.Z-dev');
    },
  );

  it.each(['878b182d5f0e4c1a9b7e6d3c2f1a0b9c8d7e6f5a', ''])(
    'accepts "%s" as the commit',
    async (value) => {
      vi.stubEnv('APP_COMMIT', value);
      const { default: config } = await freshConfig();
      expect(config.get('commit')).toBe(value);
    },
  );

  it.each(['878b182', '878B182D5F0E4C1A9B7E6D3C2F1A0B9C8D7E6F5A', 'HEAD'])(
    'refuses "%s" as the commit',
    async (value) => {
      vi.stubEnv('APP_COMMIT', value);
      await expect(freshConfig()).rejects.toThrow('commit: must be a full 40-character');
    },
  );

  it('uses the configured absolute TLS certificate directory', async () => {
    vi.stubEnv('APP_TLS_CERT_DIR', '/container/certs');
    const { default: config } = await freshConfig();
    expect(config.get('tls-cert-dir')).toBe('/container/certs');
  });
});
