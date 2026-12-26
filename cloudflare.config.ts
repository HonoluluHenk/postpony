// Outside tsconfig.json: reference the Node types for the node:process import below.
/// <reference types="node" />
import { bindings, defineConfig } from '@cloudflare/config/public';
import { execFileSync } from 'node:child_process';
import { env } from 'node:process';

/** The checked-out commit; empty when git fails, so that a missing label never breaks a build. */
function currentCommit(): string {
  try {
    return execFileSync('git', ['rev-parse', '--verify', 'HEAD'], { encoding: 'utf8' }).trim();
  } catch (error) {
    console.warn('APP_COMMIT stays empty, the pages show no commit: git rev-parse failed', error);
    return '';
  }
}

// Static assets: Vite copies `publicDir` (src/public, see vite.config.ts) into the
// client build; Workers Assets serves those files before the Worker runs.
// Select staging with `cf deploy --mode staging`; the default is production.
// `development` (cf dev, npm run worker:smoke) talks to a local `turso dev` on
// WORKER_DEV_DB_PORT, never to a real database.
export default defineConfig((ctx) => {
  const staging = ctx.mode === 'staging';
  const local = ctx.mode === 'development';
  return {
    worker: {
      name: staging ? 'postpony-staging' : 'postpony',
      compatibilityDate: '2026-09-11',
      entrypoint: 'worker.ts',
      // Production answers on its custom domain only.
      workersDev: staging,
      ...(staging ? {} : { domains: ['spielverlegung.date'] }),
      // Run next to Turso (both DBs live in AWS eu-west-1): each request makes
      // 1–3 sequential DB calls. Trade-off: click-tt.ch scraping runs from there
      // too. Static assets are still served nearest to the visitor.
      placement: { region: 'aws:eu-west-1' },
      observability: {
        enabled: true,
        headSamplingRate: 1,
        // Stored traces are billed (Cloudflare Observability pricing); sample 10 %.
        traces: { enabled: true, headSamplingRate: 0.1 },
      },
      env: {
        TURSO_DB_URL: bindings.text(
          local
            ? `http://127.0.0.1:${env['WORKER_DEV_DB_PORT'] ?? '8080'}`
            : staging
              ? 'libsql://einsatzplan-staging-honoluluhenk.aws-eu-west-1.turso.io'
              : 'libsql://einsatzplaan-honoluluhenk.aws-eu-west-1.turso.io',
        ),
        // A development build names it in every page's version (src/lib/app-version.ts).
        APP_COMMIT: bindings.text(currentCommit()),
        // Uploaded with each deploy via `cf deploy --secrets-file` (CI); never committed.
        TURSO_DB_AUTH_TOKEN: bindings.secret(),
      },
    },
  };
});
