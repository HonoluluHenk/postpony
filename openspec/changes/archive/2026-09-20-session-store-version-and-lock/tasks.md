## 1. ConflictError and conflict UX

- [x] 1.1 Add `ConflictError extends AppError` (status 409) to `src/lib/errors.ts` with a doc comment on when it is thrown (a guarded `save` that lost a version race) — verify: unit test asserts `new ConflictError(...)` is an `AppError` with status 409
- [x] 1.2 Add `conflict_reload` translation key to BOTH `src/locales/en.json` and `src/locales/de.json` (informal du, message tells the user a concurrent change was saved and to reload and retry) — verify: `npm run test` `localization` spec passes (en/de key parity) and the phrase renders in an error partial
- [x] 1.3 Map `ConflictError` to the translated key in `classifyError` (`src/build-app.tsx`) so partials OOB-swap it into `#error-container` and full-page requests get a 409 error page — verify: `build-app` spec covers a `ConflictError` classification returning the `conflict_reload` translation and status 409

## 2. Session store seam: version + migrate-once

- [x] 2.1 Change the `SessionStore` interface: `get(id)` returns `{ session, version } | undefined`, `save(session, version)` throws `ConflictError` on a lost race — verify: `tsc --noEmit` plus store spec compile
- [x] 2.2 Add `version` and `schema_version` columns in `SqliteSessionStore.migrate()` (ALTER TABLE ... ADD COLUMN both NOT NULL DEFAULT, and the new-table CREATE TABLE DDL) — verify: `session-store.spec.ts` migration test runs against both a fresh table and a pre-existing-shape table
- [x] 2.3 Implement the guarded upsert in `SqliteSessionStore.save(session, version)`: overwrite only when stored `version` equals the caller's, increment `version` on success, `schema_version = CURRENT_SCHEMA_VERSION`; 0 affected rows → throw `ConflictError` — verify: store spec exercises save-success (version bumps) and save-conflict (throws) against `file:` sqlite
- [x] 2.4 Implement `schema_version` migrate-once in `get`: parse `data`; if stored `schema_version < CURRENT_SCHEMA_VERSION`, apply the forward migrations (= today's `normalize()` as the v0 → CURRENT step), persist the migrated blob with a guarded `UPDATE ... WHERE id = ? AND schema_version = ?`, then return the migrated object — verify: a seeded stale row migrates once, its second read parses straight, and the row's `schema_version` was persisted
- [x] 2.5 Add matching `version`/`schemaVersion` bookkeeping and the same migrate-once + guarded-save behavior to `MemorySessionStore` — verify: store spec runs both stores through an identical shared conflict/migration test set

## 3. Thread the loaded version through handlers

- [x] 3.1 Update the two edit/opponent pipelines (`run-edit-command.ts`, `run-opponent-command.ts`) to destructure `{session, version}` from `store.get` and pass `version` into `store.save`, keeping the no-op `updated !== session` guard — verify: `run-edit-command.spec.ts` and `run-opponent-command.spec.ts` pass
- [x] 3.2 Add `version` to `JoinContext` in `src/routes/join/join-utils.ts` (from its `store.get`) and thread it through the three join writers (`join-vote-post.ts`, `join-vote-get.ts`, `join-register-post.tsx`) — verify: join handler specs pass and a concurrent-save join test surfaces the ConflictError
- [x] 3.3 Pass `version: 0` in `create/scrape/match-post.ts` for the fresh-session save — verify: `match-post` spec passes (new id inserts successfully)
- [x] 3.4 Update read-only callers (`edit-id-get.tsx`, `opponent-get.ts`, `ical-get.ts`) to destructure `{session}` — verify: edit-get, opponent-get, and ical specs pass

## 4. Tests: re-home legacy rows and cover the new behavior

- [x] 4.1 Re-home the existing legacy-row assertions in `session-store.spec.ts` (retired `vetoed`/`acceptable`/`votableByOpponent` flags, retired passwords) as "v0 → CURRENT migrate-once" tests: seed a stale row, assert one get migrates+persists and the next get reads clean — verify: `npm run test` green, coverage >= 90%
- [x] 4.2 Add a shared store contract spec run against BOTH stores: guarded save conflict throws; no-op identical save skipped by callers (not by store); migrate-once is idempotent; version increments on real writes only — verify: new spec cases pass for `MemorySessionStore` and `SqliteSessionStore`
- [x] 4.3 Add a browser/e2e-level assertion that a conflicting save surfaces the `conflict_reload` notice via the error container (partial path) rather than silently overwriting — verify: `npm run e2e` conflict scenario green

  > Decision (user-confirmed): dropped the e2e assertion. The client never sends a version, so a conflict needs two server requests to the same session to genuinely interleave; the e2e suite shares one SQLite DB across ~140 parallel tests, so a deterministic DB-lock race cannot be introduced without risking suite-wide timeouts. Coverage instead lives in unit/contract tests: `build-app.spec.ts` asserts `ConflictError` → 409 + `conflict_reload` rendered into `#error-container` (partial) and the 409 error page (full), and `session-store-contract.spec.ts` asserts the guarded save throws for both stores.
- [x] 4.4 Sweep every remaining `store.save(...)` spec call site to pass the expected version argument and every `store.get(...)` to destructure — verify: `npm run lint` (tsc + eslint) green

## 5. Docs and full gate

- [x] 5.1 Confirm ADR-0028 (new) and the ADR-0014 amendment exist and match the implemented seam (`{session, version}` get, guarded save, `schema_version` migrate-once, both columns) — verify: `docs/adr/0028-*.md` present and `0014` status cites it
- [x] 5.2 Update the matching arc42 sections for the storage change and bump the "last verified against commit" line in `docs/arc42/README.md` — verify: diff shows the touched sections and the bumped line
- [x] 5.3 Run `npm run verify` (lint → test → build → e2e) and confirm the whole gate is green with coverage >= 90% — verify: full CI gate output green