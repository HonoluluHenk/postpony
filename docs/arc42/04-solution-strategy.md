# 4. Solution Strategy

The system is a server-rendered, hypermedia-driven web app with a deliberately small surface.

**Core strategy decisions:**

1. **SSR + HTMX, no SPA.** Every interaction is an HTTP request returning HTML; htmx 4 swaps fragments (`outerHTML` by default, ADR-0037). Server owns all state and rendering. Keeps logic on the server and the client to a thin `ui.js`/`spinner-module.js`.

2. **Pure domain module with an overridable seam.** All postponement rules live in `PostponementRules` (`src/lib/postponement.ts`) as pure `session → session` functions. Ids sit behind `newId()` (tests subclass with a `FakePostponementRules`); the time comes in as a value (`create(input, now)`), read by the handler from the request clock `app.clock()` (ADR-0034). This is the primary testability strategy.

3. **One aggregate behind a `SessionStore` seam, one row per entity in the database (ADR-0033).** Handlers load a whole `Postponement`, run one `PostponementRules` operation and hand the whole result back; `save(session, loaded)` compares it with what was loaded and writes only the rows that differ, in one atomic batch. The tables `postponement`, `player`, `venue`, `proposed_date` and `vote` enforce the references between them, unique names and Votes, and the closed sets. Every save checks that no rival changed the same part since the load and throws `ConflictError` otherwise (§8.4); a change of the Postponement's own row tolerates no rival save at all. `SqliteSessionStore` is the only implementation; specs run it in memory. The seam isolates storage from the domain and from the HTTP layer. Every read parses into the domain type through `PostponementSchema`; a mismatch is an `InternalError`. A Postponement an older release stored as a JSON blob moves into the tables on its first read.

4. **Four-secret security model.** Four per-postponement secrets replace the old dual-password model (ADR-0025): an organizer-captain password (full edit, hashed, plaintext shown once), an opponent-captain password (scoped to the side opposite `organizerTeam`), and a home/away player password each (per-team vote access). No accounts, no recovery, no cookies for auth; the three shareable plaintexts (opponent-captain, home-player, away-player) are persisted so the share links render — the organizer team's link on the edit page, the opponent team's link on the opponent-captain page.

5. **Worker/Node parity.** One codebase runs under `@hono/node-server` (dev) and Cloudflare Workers (prod). Node-only modules (`node:fs`, `node:path`, `node:process`, pino, the libSQL node client) are imported via dynamic `import()` on Node-only code paths; the Worker build (Vite/Rolldown, ADR-0032) marks `pino` external and resolves `@libsql/client` to its web build. workerd's global `process` lets convict load on Workers.

6. **Scrape-only creation.** The click-tt scrape wizard is the only way to create a postponement (ADR-0024). The Match and team identities are bound permanently; there is no manual match entry.

7. **Offline-deterministic integration tests.** The scraper runs over a page source chosen at start-up (ADR-0036): when `APP_CLICK_TT_FIXTURES_DIR` is set, the Node entry passes the fixture source, which reads local HTML fixtures; e2e always runs against fixtures.

For the detailed cross-cutting techniques (validation, i18n, HTMX partials, error handling, security), see §8.
