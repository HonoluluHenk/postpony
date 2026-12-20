import './src/worker-runtime';
import { applyWorkerEnv } from './src/worker-runtime';
import { buildApp } from './src/build-app';
import { SqliteSessionStore } from './src/lib/session-store';
import type { SessionStore } from './src/lib/session-store';

export interface Env {
  /** libSQL/Turso database URL (e.g. libsql://<db>.turso.io). */
  TURSO_DB_URL: string;
  /** Turso auth token — set via `wrangler secret put TURSO_DB_AUTH_TOKEN`. */
  TURSO_DB_AUTH_TOKEN: string;
}

// ponytail: a single app instance is reused across requests. The store is
// created once and migrated lazily; upgrade to Durable Object isolation if
// per-request stores are ever needed.
let app: ReturnType<typeof buildApp> | undefined;
let store: SessionStore | undefined;

async function getApp(env: Env): Promise<ReturnType<typeof buildApp>> {
  if (!app || !store) {
    store = new SqliteSessionStore(env.TURSO_DB_URL, env.TURSO_DB_AUTH_TOKEN || undefined);
    await store.migrate();
    app = buildApp(store);
  }
  return app;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    // Expose Worker env to code that reads process.env (convict config).
    applyWorkerEnv({
      APP_DB_URL: env.TURSO_DB_URL,
      APP_DB_AUTH_TOKEN: env.TURSO_DB_AUTH_TOKEN || '',
    });
    // Workers Assets serves files from src/public before the Worker runs, so
    // every request reaching here belongs to the app (including its 404 pages).
    const application = await getApp(env);
    return application.fetch(request);
  },
};
