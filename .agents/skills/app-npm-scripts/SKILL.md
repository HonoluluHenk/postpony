---
name: app-npm-scripts
description: Reference for the npm scripts defined in this project's package.json (PostPony). Use when the user (or you) needs to run the dev server, run tests, lint, build, end-to-end (e2e) test or otherwise drive the project lifecycle via npm.
---

# PostPony npm Scripts

This skill documents every script defined in `package.json` so that agents can pick the right command quickly and never invent ad-hoc ones.

## When to Use This Skill

Use this skill whenever you need to:

- Start the dev server or watch loops.
- Run unit tests (Vitest) or end-to-end tests (Playwright).
- Type-check application or e2e code.
- Build or start the production bundle.
- Clean build artifacts.
- Apply DB migrations or build/deploy the Cloudflare Worker.
- Run the full verification pipeline before finishing a change.

## Quick Reference

| Script                          | Command                                                                  | Purpose                                                                                                                                                                                                                                                               |
|---------------------------------|--------------------------------------------------------------------------|-----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `npm run dev`                   | `APP_USE_FIXTURES=true scripts/dev.sh`                                   | Start the Hono server in watch mode (`tsx watch`) against the click-tt fixtures; writes the watcher PID to `.dev-server.pid`.                                                                                                                                         |
| `npm run dev:live`              | `scripts/dev.sh`                                                         | Same dev server, but scraping live click-tt.ch.                                                                                                                                                                                                                       |
| `npm run dev:test`              | `vitest`                                                                 | Run Vitest in interactive watch mode for unit tests.                                                                                                                                                                                                                  |
| `npm run dev:lint`              | `tsc --noEmit --watch`                                                   | Continuously type-check `src/` (no JS emitted).                                                                                                                                                                                                                       |
| `npm run check:actionlint`      | `actionlint`                                                             | MANUAL-only lint of `.github/workflows/*.yml` (via `@kjanat/actionlint`). Deliberately outside the `lint:*` wildcard, so `npm run lint`/`verify` never run it.                                                                                                        |
| `npm run clean`                 | `rimraf dist playwright-report test-results coverage`                    | Remove build output, Playwright reports and coverage.                                                                                                                                                                                                                 |
| `npm run format`                | `prettier --write .`                                                     | Format the repository with Prettier (`.prettierrc.json`; `.prettierignore` skips Markdown, `package.json`/lockfiles, vendored assets, click-tt fixtures, agent/docs folders and build output).                                                                        |
| `npm start`                     | `run-s -n start:*` (`start:build` → `start:start`)                       | Build, then run the built server with `node --env-file-if-exists=.env dist/index.js`.                                                                                                                                                                                 |
| `npm run lint`                  | `run-s -l lint:*`                                                        | Aggregator: runs every `lint:*` script in sequence (`lint:skills` + `lint:source` + `lint:e2e` + `lint:eslint` + `lint:format`).                                                                                                                                                      |
| `npm run lint:skills`           | shell loop over `.agents/skills/*/`                                      | Fail unless every `.agents/skills/<name>` has a `.claude/skills/<name>` link resolving to it; prints the `ln -sfn` fix per missing link.                                                                                                                              |
| `npm run lint:source`           | `tsc --noEmit`                                                           | Type-check application code (`tsconfig.json`).                                                                                                                                                                                                                        |
| `npm run lint:e2e`              | `tsc -p tsconfig.e2e.json --noEmit`                                      | Type-check the Playwright e2e test code (`tsconfig.e2e.json`).                                                                                                                                                                                                        |
| `npm run lint:eslint`           | `eslint . --max-warnings 0`                                              | Run ESLint (flat config `eslint.config.js`); `--max-warnings 0` makes any warning fail.                                                                                                                                                                               |
| `npm run lint:format`           | `prettier --check .`                                                     | Fail on any file Prettier would change and name it. Fix with `npm run format`.                                                                                                                                                                                        |
| `npm run lint:eslint:fix`       | `eslint . --max-warnings 0 --fix`                                        | Auto-fix ESLint issues where possible (not run by the `lint` aggregator).                                                                                                                                                                                             |
| `npm test`                      | `vitest run`                                                             | Run Vitest once (CI-style, non-watch): the `unit` (`src/**/*.spec.{ts,tsx}`) and `browser` (`src/public/assets/js/*.spec.js`) projects.                                                                                                                               |
| `npm run build`                 | `vite build -c vite.node.config.ts`                                      | Produce the Node server bundle in `dist/`.                                                                                                                                                                                                                               |
| `npm run e2e`                   | `./scripts/docker-e2e.sh npm run e2e:host --`                            | Run the canonical Playwright suite in the HTTPS E2E container.                                                                                                                                                                                                        |
| `npm run e2e:host`              | `playwright test`                                                        | Run Playwright directly on the host; explicit debugging escape hatch.                                                                                                                                                                                                 |
| `npm run e2e:browsers`          | `playwright test --config playwright.browsers.config.ts`                 | The e2e tests in Chromium, Firefox and WebKit on the host, by hand; not in the gate. See `app-testing`, *Other browsers*. |
| `npm run e2e-baseline`          | `E2E_PULL=true ./scripts/docker-e2e.sh npm run e2e-baseline:host --`     | Regenerate screenshot baselines through the canonical E2E container; local maintenance only.                                                                                                                                                                          |
| `npm run e2e-baseline:host`     | `playwright test --update-snapshots=all`                                 | Regenerate baselines directly on the host; explicit debugging escape hatch.                                                                                                                                                                                           |
| `npm run verify:fast`           | `node scripts/gate-summary.mjs run-p -l --continue-on-error lint:* test build`                         | Everything in the gate except e2e, in parallel. One failure does not stop the others; the exit code is non-zero if any failed. The gate for subagents.  |
| `npm run verify`                | `node scripts/gate-summary.mjs run-s -l verify:fast e2e`                                                     | Full verification pipeline. Run this before submitting any change.                                                                                                                                                                                                    |
| `npm run db:migrate`            | `tsx --env-file-if-exists=.env scripts/run-migration.ts`                 | Apply the SQLite/Turso schema migration to `APP_DB_URL`.                                                                                                                                                                                                              |
| `npm run db:import-dry-run` | `tsx --env-file-if-exists=.env scripts/import-dry-run.ts` | Check that every Postponement still stored as a blob (`sessions`) in `APP_DB_URL` can move into the tables: imports each into an in-memory database, prints ids with repairs and failures plus a summary, exits 1 on a failure. Only reads from `APP_DB_URL`. Before a release, run it against a copy of the production database. |
| `npm run db-backup:backup-prod` / `:backup-staging` | `scripts/db-backup.sh backup <prod\|staging>` | Dump the deployed Turso DB to `developer-local-settings/db-backup/<prod\|staging>/<db>-<timestamp>.sql` in the main checkout, and check that the dump loads. Needs `turso auth login`. |
| `npm run db-backup:restore-prod -- <dump.sql>` / `:restore-staging` | `scripts/db-backup.sh restore <prod\|staging>` | **Replaces all data** in the deployed DB with the dump. Asks for the DB name, backs up the current state first, runs in one transaction, compares the result with the dump. Refuses a dump from before the tables (only `sessions`). Agents never run it unless the user asks for that restore. |
| `npm run worker:build`          | `cf build`                                                               | Build the production Cloudflare Worker (Vite, `vite.config.ts`) into `.cloudflare/output` without deploying. |
| `npm run worker:deploy-prod`    | `cf deploy --tag <commit hash> --message <commit subject>`               | Build and deploy the production Worker (`postpony`, default mode), tagged with the commit hash (`-dirty` appended for uncommitted changes). Normally done by CI on a `v*` tag. |
| `npm run worker:deploy-staging` | `cf deploy --mode staging --tag <commit hash> --message <commit subject>` | Same for the `staging` mode (`postpony-staging`). Normally done by CI on `main` merges. |
| `npm run db:dev`                | `scripts/worker-local.sh db`                                             | Ephemeral local Turso (`turso dev`) on `WORKER_DEV_DB_PORT` (default 8080). Needed by `worker:dev`.       |
| `npm run worker:dev`            | `cf dev`                                                                 | Worker dev server (Vite, mode `development`) on `WORKER_DEV_PORT` (default 8787), against `db:dev`.       |
| `npm run worker:smoke`          | `scripts/worker-local.sh smoke`                                          | Build the Worker in `development` mode, run it with `vite preview` against an ephemeral `turso dev`, check key responses, the shown version and that the database refuses constraint violations and stale guards (`scripts/smoke-db.ts`). CI gate before every deploy. |
| `npm run release`               | `node scripts/release.mjs`                                               | Release bookkeeping for the tag-driven prod deploys: fails on a dirty tree / existing tag / non-`-dev` version, runs `npm run verify`, bumps to the release `X.Y.Z`, commits, annotated `vX.Y.Z` tag, bumps back to `X.Y.0-dev`, prints push commands — never pushes. |
| `npm run playwright:ui`         | `playwright test --ui`                                                   | Open Playwright's interactive UI runner on the host (local debugging only; not the canonical container).                                                                                                                                                              |

## Detailed Guidance

### Development loops

- `npm run dev` — primary dev server, using the click-tt fixtures. `npm run dev:live` scrapes the real site. The app entry is `src/index.ts`; routes and their JSX views (`.tsx`) live in `src/routes/`.
- Run `npm run dev:lint` in a second terminal for fast type feedback while coding.
- Run `npm run dev:test` for Vitest watch mode while writing unit tests.

### Tests

- Unit tests use **Vitest** — run them with `npm test` (one shot) or `npm run dev:test` (watch).
- E2E tests use **Playwright**. `npm run e2e` runs the canonical HTTPS container recipe; use
  `npm run e2e:host` only for explicit host debugging. Narrow a run to one file with
  `npm run e2e -- e2e-tests/date-picker.e2e.ts` (also `e2e:host`, `e2e-baseline`); the scripts
  pass no path of their own, since Playwright ORs path filters. The container script pulls the floating base image in CI
  and for baselines on every run, for a local `npm run e2e` at most once a day; force or skip it with
  `E2E_PULL=true npm run e2e` / `E2E_PULL=false npm run e2e`. Neither script builds: Playwright's
  `webServer` runs `npm run start`, which builds and starts the app. Placement and conventions: see the
  `app-testing` skill. The e2e server's clock is pinned (`APP_FIXED_NOW`, set by `playwright.config.ts`), so the suite gives the same result on any day.
- `npm run e2e-baseline` regenerates **all** screenshot baselines through the canonical container. Review every PNG diff and commit only intentional changes. It is local maintenance only; `npm run e2e` and `npm run verify` compare against committed baselines. Use `npm run e2e-baseline:host` only for explicit host debugging.
- A change to `package.json` or `package-lock.json` invalidates the e2e image's `npm ci` and Chromium layers: the next `npm run e2e` rebuilds them before any test output (minutes; 15 on a slow network). It is a rebuild, not a hang.
- A11y checks use the `expect(page).toBeAccessible()` matcher in
  `e2e-tests/fixtures.ts` — no separate script is needed.

### Type-checking / linting

- `npm run lint` is an aggregator (`run-s -l lint:*`) that runs every
  `lint:*` script in sequence. Add new `lint:*` entries to extend it rather than editing `lint` itself. Note that a single `*` does not match
  `:`, so `lint:eslint:fix` is intentionally excluded from the aggregator.
- `npm run lint:source` covers application code (`src/`).
- `npm run lint:e2e` covers e2e tests (`e2e-tests/`) using
  `tsconfig.e2e.json`.
- `npm run lint:eslint` runs ESLint via the flat config in
  `eslint.config.js`. Warnings-as-errors is enforced by the script's `--max-warnings 0`, so any violation fails it.
- Unused identifiers prefixed with `_` are ignored.
- `npm run lint:skills` checks that every `.agents/skills/<name>` is linked as `.claude/skills/<name>` (Claude Code only sees linked skills).
- `npm run lint:adr` fails when two ADRs share a number.
- `npm run lint:openspec` runs `openspec validate --specs --strict` (OpenSpec comes from mise).
- `npm run lint:format` runs `prettier --check .` and names every unformatted file; `npm run format` fixes them. For a narrow check run `npx prettier --check <file>`. Prettier is pinned to an exact version, so a release never turns the gate red without a code change.
- Running `npm run lint` alone covers all of them; `npm run verify` also relies on it.

### Build and run

- `npm run build` uses Vite (`vite.node.config.ts`) and writes the Node server to `dist/`. `vite.config.ts` is the Worker build (`cf build`).
- `npm start` builds first, then boots the built server with plain Node. Use it to validate that the production bundle works; `npm run dev` is preferred during development.
- `npm run clean` deletes `dist/`, `playwright-report/`, `test-results/`, and `coverage/`
  when you need a fully fresh build/test run.

### Cloudflare Worker locally

- Mode `development` (`worker:dev`, `worker:smoke`) points the Worker at `http://127.0.0.1:$WORKER_DEV_DB_PORT`, never at a real Turso DB (`cloudflare.config.ts`). `.dev.vars` cannot override that text binding.
- Ports: exported env, then `.env` (worktrees get branch-derived values from `scripts/setup-worktree.sh`), then 8787 / 8080. `vite.config.ts` loads `.env` itself, so `cloudflare.config.ts` sees the same values.
- `worker:smoke` refuses busy ports and stops its servers on exit. After a Worker or asset change, run it before you call the change done.
- Long-running servers: start `setsid npm run <script> &`, stop with `kill -- -<PID>` (the process group); done when the port no longer listens. The dev server also stops with `kill $(cat .dev-server.pid)`.

### Verification before submitting

Always run:

```bash
npm run verify
```

This runs `verify:fast` (`lint:*`, `test` and `build` in parallel), then `e2e` alone, since that suite uses every core. Treat any failure as blocking — never weaken assertions or skip tests to make it pass.

Both gates end with the results: `gate GREEN` or `gate RED`, specs, coverage, e2e and the failed scripts. Read those last lines instead of searching the log. The e2e server logs to `e2e-server.log`.

Run gate commands (`lint`, `test`, `verify:fast`, `e2e`, `verify`) unpiped, or under `set -o pipefail`: piping through `tail`/`grep` replaces their exit code with the pipe's.

## Conventions and Gotchas

- Node.js is pinned to **v26** via `mise.toml`; run `mise install` if your local Node version is wrong. `package.json` documents the floor as `"engines": { "node": ">=26" }`.
- Manual-only scripts that must never join `npm run lint`/`verify` get a **non-`lint:` name** (e.g. `check:actionlint`): the `lint:*` aggregator wildcard matches every single-level `lint:<name>` script, so a `lint:actionlint` name would silently be wired into `verify` and CI.
- `npm run release` is a **shell-out seam, deliberately not unit-tested** (spec "Testing Decisions" exempts it from the vitest coverage surface; it lives in `scripts/`, outside the `src/` coverage include). Its mechanics are exercised by the manual first-release run pushed as a `v*` tag.
- `tsx` is used as the dev runner; production runs plain `node` on the Vite output.
- `npm test` runs Vitest **once**. Use `npm run dev:test` for watch mode.
- `npm run e2e`, `e2e-baseline` and `verify` build the image first, then share one machine-wide lock (`flock` on `${XDG_RUNTIME_DIR:-/tmp}/postpony-e2e.lock`, in `scripts/docker-e2e.sh`): a run from another worktree queues and prints "waiting for the e2e lock…". The lock releases when the run exits, crash included. A long wait means another worktree's suite is running; let it finish.
- `npm run e2e` installs its locked dependencies, Playwright Chromium, system libraries, and test TLS trust in the E2E image. Host escape hatches require the host toolchain and Playwright browser.
- `npm test` fails with "Executable doesn't exist" and a coverage error when the headless Chromium of the locked Playwright is missing. Install it with `PLAYWRIGHT_SKIP_BROWSER_GC=1 npx playwright install --only-shell chromium`.
- HTTPS in dev requires local certs — see AGENTS.md "HTTPS & certificates".
- Local config comes from a `.env` file at the repo root (loaded by
  `src/config.ts` at startup). On a fresh checkout, copy `.env-template` to
  `.env` and adjust the values — `.env` is git-ignored, `.env-template` is tracked and is the source of truth for which variables exist.
- Do not invent new scripts ad-hoc; if a new workflow is needed, add it to
  `package.json` (and update this skill) so agents and humans share the same vocabulary.
