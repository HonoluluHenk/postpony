import { bindings, defineConfig } from 'cf/config';

// Static assets: Vite copies `publicDir` (src/public, see vite.config.ts) into the
// client build; Workers Assets serves those files before the Worker runs.
// Select staging with `cf deploy --mode staging`; the default is production.
export default defineConfig((ctx) => {
  const staging = ctx.mode === 'staging';
  return {
    worker: {
      name: staging ? 'postpony-staging' : 'postpony',
      compatibilityDate: '2026-09-11',
      entrypoint: 'worker.ts',
      // Production answers on its custom domain only.
      workersDev: staging,
      ...(staging ? {} : {domains: ['spielverlegung.date']}),
      // Run next to Turso (both DBs live in AWS eu-west-1): each request makes
      // 1–3 sequential DB calls. Trade-off: click-tt.ch scraping runs from there
      // too. Static assets are still served nearest to the visitor.
      placement: {region: 'aws:eu-west-1'},
      observability: {
        enabled: true,
        headSamplingRate: 1,
        // Stored traces are billed (Cloudflare Observability pricing); sample 10 %.
        traces: {enabled: true, headSamplingRate: 0.1},
      },
      env: {
        TURSO_DB_URL: bindings.text(staging
                                    ? 'libsql://einsatzplan-staging-honoluluhenk.aws-eu-west-1.turso.io'
                                    : 'libsql://einsatzplaan-honoluluhenk.aws-eu-west-1.turso.io'),
        // Uploaded with each deploy via `cf deploy --secrets-file` (CI); never committed.
        TURSO_DB_AUTH_TOKEN: bindings.secret(),
      },
    },
  };
});
