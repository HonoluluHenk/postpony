import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import { existsSync, mkdirSync, readFileSync } from 'fs';
import { createServer as createHttpsServer } from 'node:https';
import path from 'path';
import config from './config';
import { buildApp } from './build-app';
import { loadDotEnv } from './config';
import { appVersion } from './lib/app-version';
import { fixturePageSource } from './lib/click-tt-fixture-source';
import { logger } from './lib/logger';
import { SqliteSessionStore } from './lib/session-store';
import { testClockFor } from './test-clock';

await loadDotEnv();

const dbUrl = config.get('db-url');
const dbAuthToken = config.get('db-auth-token');
// ponytail: ensure the data directory exists for the default SQLite file path;
// upgrade to orchestrated setup script if additional resources are needed.
const dbPath = dbUrl.startsWith('file:') ? dbUrl.slice(5) : null;
if (dbPath) {
  const dbDir = path.dirname(dbPath);
  if (!existsSync(dbDir)) {
    mkdirSync(dbDir, { recursive: true });
  }
}
const sessionStore = new SqliteSessionStore(dbUrl, dbAuthToken || undefined);
await sessionStore.migrate();

// The e2e test clock is Node-only and off unless APP_TEST_CLOCK (with fixtures) asks for it.
const testClock = config.get('test-clock');
// Fixture Mode is Node-only too: with a fixtures directory, click-tt's pages come from its files.
const fixturesDir = config.get('click-tt-fixtures-dir');
const app = buildApp(sessionStore, {
  appVersion: appVersion({ version: config.get('app-version'), commit: config.get('commit') }),
  ...(testClock ? { clockFor: testClockFor } : {}),
  ...(fixturesDir ? { pageSource: fixturePageSource(fixturesDir) } : {}),
});

// Resolve absolute paths to avoid CWD differences between dev and test runners
const publicDir = path.resolve(process.cwd(), 'src/public');

// Node-only: Workers Assets serves static files on Cloudflare. Kept out of buildApp.
app.use('/assets/*', serveStatic({ root: publicDir }));

const port = config.get('port');
const hostname = config.get('hostname');
const tlsEnabled = config.get('tls-enabled');

let server: ReturnType<typeof serve>;
const scheme = tlsEnabled ? 'https' : 'http';
if (tlsEnabled) {
  const certDir = path.resolve(config.get('tls-cert-dir'));
  const certPath = path.join(certDir, `${hostname}.pem`);
  const keyPath = path.join(certDir, `${hostname}.key`);

  if (!(existsSync(certPath) && existsSync(keyPath))) {
    const missingFile = !existsSync(certPath) ? certPath : keyPath;
    throw new Error(
      `TLS certificate or key file is missing: ${missingFile}. Expected both files in ${certDir}.`,
    );
  }

  server = serve({
    hostname,
    port,
    fetch: app.fetch,
    createServer: createHttpsServer,
    serverOptions: {
      key: readFileSync(keyPath),
      cert: readFileSync(certPath),
    },
  });
} else {
  server = serve({ hostname, port, fetch: app.fetch });
}

console.log(`Server is running on ${scheme}://${hostname}:${port}`);
logger.info({ hostname, port, tls: tlsEnabled, testClock }, 'Server started');

process.on('SIGTERM', () => {
  server.close(() => {
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  server.close(() => {
    process.exit(0);
  });
});
