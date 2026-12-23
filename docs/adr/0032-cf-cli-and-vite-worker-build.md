# ADR 0032: cf CLI and Vite Worker build

## Status
Accepted. Amends [ADR 0018](0018-cloudflare-workers-deployment.md) and [ADR 0028](0028-ci-cd-pipeline.md) (tooling only; the Workers + Turso deployment stands).

## Context
The Worker was built and deployed with Wrangler (`wrangler.jsonc`, esbuild). Cloudflare now recommends its `cf` CLI 1.0 for existing projects, with a typed `cloudflare.config.ts`. `cf migrate` detects Hono and always selects the Vite bundler (`@cloudflare/vite-plugin`); there is no flag to keep esbuild short of the experimental `wrangler.config.ts`. Our `vite.config.ts` already built the Node server.

A review of the Worker against Cloudflare's Workers best practices also found: production also answered on workers.dev, traces were off, and the Worker ran at the edge while every request makes 1–3 sequential calls to Turso in AWS eu-west-1.

## Decision
- **CLI**: `cf` replaces Wrangler (`cf build`, `cf deploy`, `--mode staging` instead of `--env staging`). `cloudflare.config.ts` replaces `wrangler.jsonc`; one `defineConfig((ctx) => …)` branches on `ctx.mode` for staging. mise installs `cf` like every other CLI; the npm package `cf` stays out of `package.json`, because `cf` hands over to a project-local copy. The config helpers come from `@cloudflare/config`, which `cf/config` only re-exports.
- **Bundler**: Vite. `vite.config.ts` builds the Worker; the Node server build moved to `vite.node.config.ts`. `src/public` stays the assets directory as Vite's `publicDir`; `src/public/.assetsignore` keeps specs out.
- **Secrets**: `TURSO_DB_AUTH_TOKEN` is a declared secret binding, uploaded together with each version via `cf deploy --prebuilt --secrets-file` (replacing a separate `wrangler secret put`, which went live before the new code).
- **CI**: build once, dry-run the Build Output without credentials, deploy it `--prebuilt`.
- **Traceability**: `npm run worker:deploy-prod` / `worker:deploy-staging` tag each Worker Version with the commit hash, in CI and locally, so a deployment maps to its source.
- **Placement**: `region: aws:eu-west-1` next to both Turso DBs. **Observability**: traces on at 10 % sampling. **Production**: `workersDev: false`.

## Rationale
- One CLI for the whole Cloudflare platform, typed config with inferred bindings, and a build that is validated once and deployed as-is.
- Vite is the only bundler `cf migrate` offers for Hono without experimental config.
- DB round trips dominate request time; click-tt.ch scraping is rarer than DB calls.

## Consequences
- Rolldown resolves non-literal `import()` specifiers, so "non-literal import keeps it out of the bundle" no longer holds: `pino` is marked `external` in `vite.config.ts`, and `logger.ts` swallows the failed import on Workers.
- `Env` in `worker.ts` stays hand-written: the generated `.cloudflare/types` declare workerd globals that clash with the Node types in the shared tsconfig.
- Scraping click-tt.ch runs from near AWS eu-west-1 instead of the visitor's edge (~30 ms more per fetch).
- Stored traces count towards Cloudflare Observability billing.
