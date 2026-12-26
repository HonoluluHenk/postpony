import { buildApp } from './src/build-app';
import { appVersion } from './src/lib/app-version';
import { SqliteSessionStore } from './src/lib/session-store';
import type { SessionStore } from './src/lib/session-store';

// ponytail: hand-written mirror of the bindings in cloudflare.config.ts. The
// generated .cloudflare/types carry workerd globals that clash with the Node
// types in our shared tsconfig; upgrade to generated types once the Worker gets
// its own type program.
export interface Env {
  /** libSQL/Turso database URL (e.g. libsql://<db>.turso.io). */
  TURSO_DB_URL: string;
  /** Turso auth token — a Worker secret, uploaded by `cf deploy --secrets-file` in CI. */
  TURSO_DB_AUTH_TOKEN: string;
  /** Full hash of the built commit; empty when git failed at build time. */
  APP_COMMIT: string;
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
    app = buildApp(store, { appVersion: appVersion({ commit: env.APP_COMMIT }) });
  }
  return app;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    // Workers Assets serves files from src/public before the Worker runs, so
    // every request reaching here belongs to the app (including its 404 pages).
    const application = await getApp(env);
    return application.fetch(request);
  },
};
