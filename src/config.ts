import { Temporal } from '@js-temporal/polyfill';
import convict from 'convict';
import { FULL_COMMIT } from './lib/app-version';

// ponytail: .env loading is Node-only. It is kept out of the static import graph
// (via a dynamic, non-literal import) so the Cloudflare Worker bundle never pulls
// in node:fs / node:process. In the Worker, workerd fills the global `process.env`
// from its bindings and `loadDotEnv()` is never called.

// A named format, because convict turns env strings into numbers only for those.
convict.addFormat({
  name: 'positive-int',
  validate: (value: unknown): void => {
    if (!Number.isInteger(value) || Number(value) <= 0) {
      throw new Error('must be a positive integer');
    }
  },
  coerce: Number,
});

// The PBKDF2 cost production hashes with; only a server on fixtures may go lower (fence below).
const PRODUCTION_PASSWORD_HASH_ITERATIONS = 100_000;

const config = convict({
  env: {
    doc: 'The application environment.',
    format: ['production', 'development', 'test'],
    default: 'development',
    env: 'NODE_ENV',
  },
  port: {
    doc: 'The port to bind.',
    format: 'port',
    default: 3000,
    env: 'APP_PORT',
    arg: 'port',
  },
  hostname: {
    doc: 'The hostname to bind.',
    format: String,
    default: 'game-scheduler.localhost',
    env: 'APP_HOSTNAME',
    arg: 'hostname',
  },
  'base-url': {
    doc: 'The base URL of the application.',
    format: String,
    default: '',
    env: 'APP_BASE_URL',
    arg: 'base-url',
  },
  'use-fixtures': {
    doc: 'Whether to use fixtures.',
    format: Boolean,
    default: false,
    env: 'APP_USE_FIXTURES',
    arg: 'use-fixtures',
  },
  'click-tt-fixtures-dir': {
    doc: 'The directory containing click-tt.ch HTML fixtures.',
    format: String,
    default: '',
    env: 'APP_CLICK_TT_FIXTURES_DIR',
    arg: 'click-tt-fixtures-dir',
  },
  'click-tt-fetch-timeout-ms': {
    doc: 'Time limit in milliseconds for one click-tt.ch request, headers and body.',
    format: 'positive-int',
    default: 10_000,
    env: 'APP_CLICK_TT_FETCH_TIMEOUT_MS',
  },
  'db-url': {
    doc: 'SQLite database URL (libsql:// or file:).',
    format: String,
    default: 'file:./data/postpony.db',
    env: 'APP_DB_URL',
    arg: 'db-url',
  },
  'db-auth-token': {
    doc: 'Auth token for Turso/libSQL (empty for local file).',
    format: String,
    default: '',
    env: 'APP_DB_AUTH_TOKEN',
    arg: 'db-auth-token',
  },
  'tls-enabled': {
    doc: 'Whether the Node process terminates its own TLS. When false the app serves plain HTTP (suitable behind Cloudflare edge TLS or a reverse proxy).',
    format: Boolean,
    default: true,
    env: 'APP_TLS_ENABLED',
    arg: 'tls-enabled',
  },
  'tls-cert-dir': {
    doc: 'Directory containing the TLS certificate and key files.',
    format: String,
    default: 'developer-local-settings/conf/certs',
    env: 'APP_TLS_CERT_DIR',
  },
  'fixed-now': {
    doc: 'Pins the server clock to this ISO instant (e.g. 2026-12-20T08:00:00Z). e2e only, so the suite gives the same result on any day; production leaves it empty.',
    format: (value: unknown): void => {
      // Throws on anything but an instant with Z or an offset; convict reports it under the key.
      if (value !== '') {
        Temporal.Instant.from(String(value));
      }
    },
    default: '',
    env: 'APP_FIXED_NOW',
  },
  'test-clock': {
    doc: 'Lets a request move the server clock with a test cookie (src/test-clock.ts, ADR-0034). For e2e and local testing only: needs use-fixtures, and the Worker never reads it.',
    format: Boolean,
    default: false,
    env: 'APP_TEST_CLOCK',
  },
  'password-hash-iterations': {
    doc: 'PBKDF2 iterations for a new password hash; a stored hash keeps the count it was made with. Lower it for e2e and local testing only: below the default it needs use-fixtures.',
    format: 'positive-int',
    default: PRODUCTION_PASSWORD_HASH_ITERATIONS,
    env: 'APP_PASSWORD_HASH_ITERATIONS',
  },
  'app-version': {
    doc: 'The version every page shows, X.Y.Z or X.Y.Z-dev. Empty: the number in package.json. e2e pins it, so a release changes no screenshot.',
    format: (value: unknown): void => {
      if (value !== '' && !/^\d+\.\d+\.\d+(-dev)?$/.test(String(value))) {
        throw new Error('must be X.Y.Z or X.Y.Z-dev');
      }
    },
    default: '',
    env: 'APP_VERSION',
  },
  commit: {
    doc: 'The full hash of the running commit; a development build shows its first 7 characters. Empty: not known.',
    format: (value: unknown): void => {
      if (value !== '' && !FULL_COMMIT.test(String(value))) {
        throw new Error('must be a full 40-character lowercase hex commit hash');
      }
    },
    default: '',
    env: 'APP_COMMIT',
  },
});

// Perform validation
config.validate({ allowed: 'strict' });

const dbUrl = config.get('db-url');
if (!dbUrl) {
  throw Error('Missing required config: db-url');
}
if (!dbUrl.startsWith('file:') && !config.get('db-auth-token')) {
  throw Error('Missing required config: db-auth-token');
}

if (config.get('use-fixtures') && !config.get('click-tt-fixtures-dir')) {
  config.set('click-tt-fixtures-dir', './src/lib/__fixtures__');
}
if (config.get('click-tt-fixtures-dir') && !config.get('use-fixtures')) {
  config.set('use-fixtures', true);
}
// Fence: the test clock lets any visitor pick "today", so it only runs next to the fixtures.
if (config.get('test-clock') && !config.get('use-fixtures')) {
  throw Error(
    'Config test-clock (APP_TEST_CLOCK) needs use-fixtures (APP_USE_FIXTURES): the test clock is for e2e and local testing only',
  );
}
// Fence: a cheap hash makes a leaked password hash easy to brute-force, so it only runs next to the fixtures.
const passwordHashIterations = config.get('password-hash-iterations');
if (passwordHashIterations < PRODUCTION_PASSWORD_HASH_ITERATIONS && !config.get('use-fixtures')) {
  throw Error(
    `Config password-hash-iterations (APP_PASSWORD_HASH_ITERATIONS) is ${String(passwordHashIterations)}: below ${String(PRODUCTION_PASSWORD_HASH_ITERATIONS)} it needs use-fixtures (APP_USE_FIXTURES), because a cheap password hash is for e2e and local testing only`,
  );
}
config.validate({ allowed: 'strict' });

/**
 * Loads `.env` into `process.env` for local Node runs. Node-only — uses a
 * dynamic, non-literal import so the Cloudflare Worker bundle never pulls in
 * `node:fs` / `node:process`. Call from the Node entry point before building
 * the app; the Worker never calls this.
 */
export async function loadDotEnv(): Promise<void> {
  const fsMod = 'node:fs';
  const pathMod = 'node:path';
  const procMod = 'node:process';
  // A non-literal import() is typed `any`; the specifiers above name the modules.
  const [fsNs, pathNs, procNs] = await Promise.all([
    // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- see above
    import(fsMod) as Promise<typeof import('node:fs')>,
    // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- see above
    import(pathMod) as Promise<typeof import('node:path')>,
    // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- see above
    import(procMod) as Promise<typeof import('node:process')>,
  ]);
  const envFile = pathNs.resolve(process.cwd(), '.env');
  if (fsNs.existsSync(envFile)) {
    procNs.loadEnvFile(envFile);
  }
}

export default config;
