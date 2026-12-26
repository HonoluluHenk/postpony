# PostPony — Agent Guidelines

A web app for postponing sports matches. SSR (Hono + JSX + HTMX), no SPA framework.

### Clarifying Questions Policy

* Before beginning any coding task, review the provided acceptance criteria.
* If requirements are ambiguous, or if two paths offer different product consequences, do not make assumptions.
* Instead, state your confidence level and ask targeted clarifying questions about missing features or parameters.
* Wait for my answers before making any irreversible changes to the codebase.

## General instructions

* Answer in caveman voice: load the `caveman` skill at session start.
* Keep everything strongly typed (not "stringly").
* **Coding standards**: before writing or reviewing production code, read `CODING_STANDARDS.md` (errors and logging, seams, immutability, control flow, trust boundaries, change-proof types, design, architecture). Testing rules: the `app-testing` skill.
* Keep coverage >= 95% for all metrics
* Implement E2E tests for the happy path and some likely error-paths
* In E2E-Tests: test what the user or screenreader sees. Test behavior. Avoid CSS selectors if alternatives exist.
* Whe implementing issues: use subagents and commit after each issue
* **e2e runs once**: subagents gate on `npm run verify:fast`; e2e runs in the final `npm run verify` on the integration branch. One suite uses every core, and `scripts/docker-e2e.sh` lets one run per machine at a time.
* **Worktree per change**: the main checkout stays untouched. Make every change in a new worktree under `worktrees/` on its own branch (setup: `app-setup-worktree` skill), switch your working directory to it, commit there, rebase onto `main`, then fast-forward `main` to it (`git merge --ff-only`), then remove the worktree and its branch (`git worktree remove`, `git branch -d`). Exception: the `GLOSSARY.md` and `docs/adr/` edits of an OpenSpec grill go on `main` directly as one docs-only commit, so every other task sees them at once.
* **Integration branch**: fast-forward a ticket into it; when `main` moved, merge `main` into the integration branch first.
* **Quality gates narrow to wide**: run the spec file covering the change and lint on the changed files first (`npx vitest run <path>`, `npx eslint <file>`, `npx prettier --check <file>`); widen to the feature folder, then the full `npm run verify` once green. Stop at the first red and fix it. The full gate runs once, before finishing.
* **Edit with the edit tools**: change files with your file-edit tools (Claude Code: `Edit`, `Write`): a missing or ambiguous match fails loudly, and the user sees the diff. A shell script (Python, `sed -i`, heredoc) edits files only to apply one mechanical change across many files; it asserts the match count of each replacement (`assert s.count(old) == 1`).
* **Stop what you start**: start servers through their npm script (table below) as `setsid npm run <script> &`; that PID heads a process group. Stop it with `kill -- -<PID>`: killing the npm PID alone leaves the server running. `npm run dev`/`dev:live` also write the watcher's PID to `.dev-server.pid`: before `git worktree remove`, run `kill $(cat .dev-server.pid)` if the file exists. Stop the worktree's CodeGraph daemon there too (`app-setup-worktree` skill, *Teardown*). Done when the port no longer listens (`ss -ltn`). Never kill by name. This applies to subagents too.
* **Stuck on a bug**: after two refuted hypotheses or two fixes that left the symptom red, hand it to the `app-debug-hard-problems` agent.
* When writing instructions for users, be informal (esp. in german: use "du" instead of "sie").

## Quick reference

| Command                | What it does                                                                                                                  |
|------------------------|-------------------------------------------------------------------------------------------------------------------------------|
| `npm run dev`          | Dev server with fixtures on port 3000                                                                                         |
| `npm run dev:live`     | Dev server against live click-tt.ch                                                                                           |
| `npm run db:dev`       | Ephemeral local Turso (`turso dev`) on `WORKER_DEV_DB_PORT`; needed by `worker:dev`                                           |
| `npm run worker:dev`   | Cloudflare Worker dev server on `WORKER_DEV_PORT`, against `db:dev` (never a real DB)                                         |
| `npm run worker:smoke` | Build the Worker, run it against an ephemeral local DB, check key responses (CI runs it before every deploy)                  |
| `npm run test`         | Vitest (coverage on, `@/` → `src/`)                                                                                           |
| `npm run lint`         | skill links → `tsc --noEmit` → `tsc -p tsconfig.e2e.json --noEmit` → `eslint . --max-warnings 0` → `prettier --check .`       |
| `npm run e2e`          | Playwright in the canonical HTTPS container (needs Docker, builds the image first; ADR-0031); host run: `npm run e2e:host`    |
| `npm run e2e-baseline` | Regenerate all screenshot baselines in the container (local maintenance only)                                                 |
| `npm run verify:fast`  | `lint:*`, test and build in parallel: `verify` without e2e; reports every failure                                             |
| `npm run verify`       | verify:fast → e2e (full CI gate)                                                                                              |
| `npm run release`      | Verify gate, version bump, `vX.Y.Z` tag; prints the push commands. Deploys run in CI only: `main` → staging, tag → production |

Full script catalog, watch loops, and gotchas: the `app-npm-scripts` skill.

Deployed: staging at `https://postpony-staging.cloudflare-com-707.workers.dev` (Worker `postpony-staging`), production at `https://spielverlegung.date`.

## Pushing when SSH port 22 is blocked

Some networks block port 22, and HTTPS has no stored credentials. Push through GitHub's SSH endpoint on port 443 instead. It serves the same host key as `github.com` (`HostKeyAlias` reuses the trusted entry); git config and `known_hosts` stay untouched:

```sh
GIT_SSH_COMMAND="ssh -o HostKeyAlias=github.com" git -c url."ssh://git@ssh.github.com:443/".insteadOf="git@github.com:" push origin main
```

## Local configuration

For local development, copy `.env-template` to `.env` (git-ignored) and adjust the values there. `src/config.ts` loads `.env` from the repo root at startup via native `process.loadEnvFile`; already-set env vars (shell/npm scripts) take precedence.

`npm run e2e` always serves on port 3001 inside its own container. The host-only debugging run (`npm run e2e:host`) uses `E2E_APP_PORT` (default 3001); `playwright.config.ts` loads `.env` itself, so an exported shell value wins (e.g. `E2E_APP_PORT=3007 npm run e2e:host`). Parallel worktrees: see the `app-setup-worktree` skill.

## HTTPS & certificates

The app terminates its own TLS by default (`APP_TLS_ENABLED=true`). Certs live at `developer-local-settings/conf/certs/<hostname>.pem` / `.key`. Generate them: `scripts/create-certs.sh` (requires `mkcert` from mise). URL: `https://game-scheduler.localhost:3000`. Set `APP_TLS_ENABLED=false` to serve plain HTTP (no certs needed) when running behind Cloudflare's edge TLS or any reverse proxy.

## Ponytail

Work in the `ponytail` skill's lazy senior dev mode (level full) on every coding task, and question complex requests ("Do you actually need X, or does Y cover it?"). This repo marks shortcuts as `// ponytail: <the limit>; <upgrade path>`, not the skill's `shortcut:` form. Example: `// ponytail: naive O(n) scan for venue availability; upgrade to interval tree if venue count > 50.`

## Project structure

```
worker.ts             — Cloudflare Worker entry; config in cloudflare.config.ts (cf CLI, ADR-0032)
vite.config.ts        — Worker build (cf build); vite.node.config.ts builds the Node server
src/
  index.ts            — Node server entry (SQLite store, static assets, HTTP/HTTPS); Hono app wiring in build-app.tsx
  app.ts              — App class wrapping Hono Context (render, t, store, isPartial, requireParam, failure, notFound)
  config.ts           — convict config: every APP_* env var
  routes/             — per-feature routers (create/, edit/, join/, opponent/) with *-get.ts / *-post.ts handlers and .tsx JSX components
  lib/
    postponement.ts   — domain module: pure operations on Postponement, overridable newId() seam; time comes in as an argument
    clock.ts          — AppClock (now, wallClock, today): handlers read time only via app.clock(); e2e moves "today" per test (ADR-0034)
    http-client.ts    — fetchText(url, { timeoutMs }): the only caller of the global fetch (lint-enforced); non-ok status → HttpStatusError, time limit → HttpTimeoutError
    models.ts         — Postponement, Player, ProposedDate, Vote interfaces
    errors.ts         — AppError (400), StateError (404), InternalError (500), ConflictError (409), ClickTTError
    temporal-utils.ts — locale-aware date parsing/formatting (parseLocaleDateTime, formatIsoToLocaleTokens); note Temporal's object form *balances* invalid dates, so validation goes through a strict ISO string
    __test-utils__/builders.ts — deep-partial fixture builders (aSession, aPlayer, aProposedDate, aVote)
  locales/            — config.ts (AppLocale = de-CH|fr-CH|it-CH|en-US single source of truth), constants.ts, en.json, de.json; TranslationKeys derived from en.json keys
  public/assets/
    css/design-tokens.css — design tokens in @layer design
    vendor/           — BeerCSS (Material 3) in @layer vendor
e2e-tests/
  pages/              — Page Object Model classes (StartPage, ScrapePage, EditPage, JoinPage, OpponentPage)
  fixtures.ts         — Custom Playwright test and `toBeAccessible` axe matcher
docs/adr/             — ADRs
```

## Framework patterns

- **Handlers**: `factory.createApp()` per router; wrap each handler with `handleAppRequest(fn)`.
- **App class**: all handlers receive `App` (not raw Hono `Context`). Use `app.t()`, `app.render()`, `app.requireParam()`, `app.failure()`, `app.notFound()`, `app.isPartial`.
- **HTMX**: htmx 4 in native idioms ([ADR 0036](docs/adr/0036-htmx-4-in-native-idioms.md)), configured in the `htmx-config` meta element (`src/routes/layouts/main.tsx`): `defaultSwap` is `outerHTML`, `history` is `reload`. An attribute reaches descendants only with `:inherited`. Error answers are swapped like any other: a refused change answers 400 with the partial for its own target; thrown errors on a partial request are retargeted into `#error-container` (`HX-Retarget`, `src/build-app.tsx`). A region outside the swap target: *Second page regions* in the `app-route-handlers` skill. **Partial vs initial render**: any UI element an HTMX partial renders must also exist in the initial template (tests hit the initial render, not the partial). See the `app-route-handlers` skill.
- **Rendering**: `app.render(component)` takes a `JSX.Element` (not a template name). Components are `.tsx` functions with typed `interface` props. Use `pageLayout(view, content, title?)` from `src/routes/layouts/main.tsx` to branch on `view.isPartial` for full-page vs fragment rendering. Translation function (`t`) and `locale` are passed as props (see `ViewContext` in `src/app.ts`). See [ADR 0019](docs/adr/0019-jsx-templates.md).
- **Locale**: `AppLocale = 'de-CH' | 'fr-CH' | 'it-CH' | 'en-US'` (default `de-CH`), resolved by `languageMiddleware` from `?lang=` → `lang` cookie → `Accept-Language` prefix mapping. fr-CH/it-CH reuse the English UI text (ADR-0016). Input formats and resolution order: see the `app-localization` skill.
- **Validation**: Valibot schemas → `mapValidationToErrors()` for UI.
- **Error handling**: throw `AppError | StateError` in handlers; caught by `onError` in `src/build-app.tsx`.
- **Logging**: `logger.warn(fields, msg)` from `src/lib/logger.ts`, with flat, secret-free `fields`. On Workers each call logs one object `{...fields, msg}` so Workers Logs indexes every field (an `Error` value becomes its stack); on Node, pino. What to log: `CODING_STANDARDS.md`.
- **Sessions**: `SessionStore` seam (`src/lib/session-store.ts`) with one implementation, `SqliteSessionStore` (specs run it on `:memory:`). Access via `app.store.get()` / `app.store.save()`. Upgrade path: Turso/SQLite (ADR-0014).
- **Join routes**: `/join/:id/:team?token=<invitationPassword>`. Guards in `src/routes/join/join-utils.ts`: `requireTeam`, `requireSessionAndToken`.
- **Player identity**: per-postponement per-team in `localStorage` key `postpony-player-<sessionId>-<team>`, no cookies/auth. ADR-0013.

## Linting

`eslint.config.js` (type-aware, every rule at `error`) is the source of truth. One convention it does not enforce: `function` declarations preferred; lambdas only as parameters.

## Testing

Unit and e2e conventions live in the `app-testing` skill: Page Objects and `createSession`, beer.css radio/checkbox toggling, heading levels, fixture builders, `toMatchObject` vs `toEqual`, a11y via `expect(page).toBeAccessible()`, screenshot baselines. Facts not covered there:

- **Two Vitest projects** run under one `vitest run`: `unit` (node environment, TypeScript specs) and `browser` (headless Chromium, client-side JS specs). No separate npm script.
- **Tests run offline**: no test (unit, browser, e2e) ever fetches an external resource; guards fail any that tries (the `app-testing` skill, *Offline tests*).
- `npm run e2e-baseline` regenerates all screenshot baselines locally; it is intentionally excluded from `npm run verify` and CI, which compare against committed baselines.
- **`<section>` must have a heading** (`<h1>`–`<h6>`) as first child; layout wrappers use `<div>`. Don't nest `<section>` inside `<section>` unless the inner one is a true subsection.

## Security model

Dual-password: organizer password (edit access) + invitation password (join access, passed as `?token=`). No traditional login. See ADR-0002.

## Skills tooling

Third-party skills in `.agents/skills/` are installed with the `skills.sh` CLI (`npx skills`) and pinned in the committed `skills-lock.json`; project-authored skills there are not in the lock and carry the `app-` prefix (`app-testing`), so they never clash with an installed skill. The four htmx skills (`htmx-guidance`, `htmx-upgrade-from-htmx2`, `htmx-debugging`, `htmx-extension-authoring`) are links into the `htmx.org` npm package, so they match the pinned version: they are not in the lock and resolve only after `npm ci`. The `openspec*` skills are generated by the OpenSpec CLI (pinned in mise) for the tool targets `claude` and `agents` (OpenCode reads `.agents/skills/`): regenerate them with `openspec update`, never edit them by hand. Ignore its "Detected new tool: OpenCode" hint: the `agents` target already covers OpenCode.

## Agent skills

### Issue tracker

Issues live as markdown files under `.scratch/<feature>/` in this repo. See `docs/agents/issue-tracker.md`.

### Triage labels

The five canonical triage roles, each label equal to its name. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `GLOSSARY.md` at the repo root plus ADRs in `docs/adr/`. See `docs/agents/domain.md`.

### UX guidelines

The rules for pages, views and UI text live in `docs/ux-guidelines.md`. Apply them with the `app-ux-guidelines` skill; have the `ux-reviewer` agent review UI changes before they count as done.

### Architecture docs

Architecture documentation lives in `docs/arc42/` (12 sections + index). When you change code, update the matching arc42 sections — see the `app-arc42-docs` skill for the change→section mapping and who bumps the "last verified" line.

<!-- CODEGRAPH_START -->
## CodeGraph

In repositories indexed by CodeGraph (a `.codegraph/` directory exists at the repo root), reach for it BEFORE grep/find or reading files when you need to understand or locate code:

- **MCP tool** (when available): `codegraph_codegraph_explore` answers most code questions in one call — the relevant symbols' verbatim source plus the call paths between them, including dynamic-dispatch hops grep can't follow. Name a file or symbol in the query to read its current line-numbered source. If it's listed but deferred, load it by name via tool search.
- **Shell** (always works): `codegraph explore "<symbol names or question>"` prints the same output.

If there is no `.codegraph/` directory, skip CodeGraph entirely — indexing is the user's decision.

OpenCode puts the MCP server's key in front of each tool's name, so it lists this tool as `codegraph_codegraph_explore` where other agents list `codegraph_explore`; if the server is registered under another key, that key replaces the first `codegraph_`.
<!-- CODEGRAPH_END -->
