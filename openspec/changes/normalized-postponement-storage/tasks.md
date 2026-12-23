# Tasks

Gates for every group: no e2e run in a subagent. A group ends with `npm run lint` and `npx vitest run` green, coverage ≥ 95 % on every metric. The full `npm run verify` (with e2e) runs once, in group 9, on the integration branch.

No other change blocks the start: `schedule-check-times` and `short-chips-with-details` are archived (checked against `main` at `ae97ccb8`, 2026-12-23).

## 1. Player names: unique within a team, listed by name

Blocked by: none

- [x] 1.1 In `src/lib/postponement.ts`, add `playerNameKey`, `isPlayerNameTaken` and `withUniquePlayerNames` (design D7); make `registerParticipant` match through `playerNameKey`. — verify: `npx vitest run src/lib/postponement.spec.ts` covers case and surrounding spaces, the same name on both teams, and the three "Player names are unique within a team" scenarios of specs/postponement, including the taken suffix
- [x] 1.2 `create` passes its roster through `withUniquePlayerNames`; `addPlayer` throws `InternalError` naming Postponement id, team and name when the name is taken. — verify: `npx vitest run src/lib/postponement.spec.ts`
- [x] 1.3 Add `player_name_taken` to `src/locales/en.json` ("Player name is already on this team") and `src/locales/de.json` ("Spielername ist schon in der Mannschaft"). — verify: `npx vitest run src/locales`; `npx prettier --check src/locales/en.json src/locales/de.json`
- [x] 1.4 `src/routes/edit/id/players-post.ts`: refuse a taken name in the Valibot schema inside `apply`; HTTP 400, message in the existing `playerError` slot, entered name kept, "Players" open. Call `requireChangesOpen` before validating (design D7); give the submit button in `add-player-form.tsx` the id `<inputId>-submit`. — verify: the edit handler spec covers the "Same name in another letter case", "Shown at the field" (invalid marking and description), "The other team may carry the name", "A stale tab after the confirmation" and "In German" scenarios of specs/organizer-page (focus itself is checked in e2e, 1.7)
- [x] 1.5 `src/routes/opponent/players-post.ts`: the same refusal for the Opponent Captain's team, with `requireChangesOpen` first on the add path. — verify: the opponent handler spec covers the four scenarios of specs/opponent-page (the accessibility check and focus run in e2e, 1.7)
- [x] 1.6 Add `teamRoster(session, team)` (design D8) and use it for every per-team Player list: the four filters in `postponement.ts`, `join-get.tsx`, `join-register-post.tsx`, `render-opponent.tsx`, `team-section.tsx`. — verify: `npx vitest run src/lib/postponement.spec.ts src/routes` covers the three scenarios of "A team's Players are listed by name", with the partial response and the full page in the same order; `grep -rn "teamId === team" src --include='*.ts' --include='*.tsx'` finds no roster filter outside `teamRoster`
- [x] 1.7 E2E specs, written but not run here (the run is 9.2): the taken-name message on the Organizer page and on the opponent page, each with `expect(page).toBeAccessible()` and focus still on "Add player" after clicking it; typing a roster name on the join page joins as that Player; a Player added on the opponent page appears in alphabetical position. — verify: `npx tsc -p tsconfig.e2e.json --noEmit`
- [x] 1.8 Group gate. — verify: `npm run lint`, then `npx vitest run`

## 2. Store seam: `create` and an opaque loaded state

Blocked by: none

- [x] 2.1 Change `SessionStore` (design D2): `get` returns `{ session, loaded }`, `save(session, loaded)`, new `create(session)`; add the `LoadedState` class. Both existing stores implement it on the blob, with unchanged behavior. — verify: `npx tsc --noEmit`; `npx vitest run src/lib/session-store.spec.ts src/lib/session-store-contract.spec.ts`
- [x] 2.2 Thread `loaded` through `run-edit-command.ts`, `run-opponent-command.ts`, `join-utils.ts` (`JoinContext`), `join-vote-post.ts`, `join-vote-get.ts`, `join-register-post.tsx`; `match-post.ts` calls `create`. — verify: `npx vitest run src/routes`
- [x] 2.3 Sweep the spec call sites of `store.save` and `store.get`. — verify: `npm run lint`, then `npx vitest run`

## 3. Specs on the real store

Blocked by: 2

- [x] 3.1 `SqliteSessionStore`: accept `:memory:` (Node client) and an already-open client; memoize one migration promise that `get`, `create` and `save` await (design D10, D11). — verify: `npx vitest run src/lib/session-store.spec.ts` runs its cases on an in-memory store without calling `migrate()` first
- [x] 3.2 `createApp()` defaults to an in-memory `SqliteSessionStore`; the error handler in `src/build-app.tsx` passes `buildApp`'s own `sessionStore` in place of `new MemorySessionStore()` (design D11). — verify: `npx vitest run src/build-app.spec.ts src/app-handler.spec.ts src/app-render.spec.tsx src/routes`
- [x] 3.3 Move the contract spec's cases into `session-store.spec.ts`; delete `MemorySessionStore` and `session-store-contract.spec.ts`; `seedStaleRow` becomes a spec helper that inserts a raw `sessions` row. — verify: `npx vitest run src/lib`; `grep -rn "MemorySessionStore" src worker.ts` finds nothing
- [x] 3.4 arc42 §8 (concepts): one store, in-memory SQLite in specs; §4 and §5 no longer name `MemorySessionStore`. Record the duration of `npx vitest run` before and after this group in the commit message. — verify: `grep -n "MemorySessionStore" docs/arc42/*.md` finds nothing
- [x] 3.5 Group gate. — verify: `npm run lint`, then `npx vitest run`

## 4. Schema steps and the new tables

Blocked by: 3

- [x] 4.1 `SCHEMA_STEPS` and the `schema_migration` runner in `migrate()`; step 1 is today's `sessions` DDL (design D10). — verify: `npx vitest run src/lib/session-store.spec.ts` covers a fresh database, a database with the pre-version `sessions` shape, a second `migrate()` that changes nothing, and a step whose marker already exists
- [x] 4.2 Step 2: the DDL of design D1, with the `CHECK` lists generated from the closed sets in `models.ts`. — verify: a schema spec shows each constraint refusing a violating row (both vote foreign keys, one Vote per Participant per date, one name key per team, every `CHECK`, the confirmed-date reference), cascades from `player`, `proposed_date` and `postponement`, and `conflict_guard` aborting a batch that then leaves no trace
- [x] 4.3 `scripts/worker-local.sh smoke`: assert against `turso dev` that a foreign-key violation is refused, a failed guard rolls the batch back, and the error `code` starts with `SQLITE_CONSTRAINT`. — verify: `npm run worker:smoke`
- [x] 4.4 arc42 §7 (deployment view): the tables and the step runner replace the single-table description. — verify: the section names all six tables and `schema_migration`'s role
- [x] 4.5 Group gate. — verify: `npm run lint`, then `npx vitest run`

## 5. New Postponements live in tables

Blocked by: 1, 4

Until group 6, Postponements still stored as blobs are not found. That is acceptable on the integration branch only.

- [x] 5.1 Row mappers in both directions (design D1 notes): optional field ↔ `NULL`, team identity all or none, JSON columns, `sessionId` from `postponement_id`, `name_key` from `playerNameKey`. — verify: `npx vitest run src/lib/session-store.spec.ts` round-trips a fixture with every optional field set and one with every optional field absent (`toEqual`), and a guard assertion fails when `Postponement` gains a key the full fixture lacks; the existing cases "keeps a date checked for only the home team / only the away team as it is" stay green on the tables (the other side stays absent)
- [x] 5.2 `create` inserts a Postponement and its parts in one batch; `get` reads with one batch of five `SELECT`s and parses with `PostponementSchema` (design D3). — verify: the "Storage round-trip" and "Optional values stay absent" scenarios of specs/postponement pass against the store
- [x] 5.3 `save` diffs `loaded` against the new aggregate and writes one batch (design D4), with the coarse guard on `revision` (design D5, last paragraph). — verify: one spec case per kind of difference (insert, update, delete in each collection; a root column), a lost race throwing `ConflictError` with nothing saved, and an unchanged aggregate issuing no statement and bumping no counter
- [x] 5.4 Map constraint errors to `ConflictError` with `cause` and a `warn` log (design D6). — verify: a spec forces a unique and a foreign-key violation through `save` and asserts the error type, its `cause`, and the logged operation, Postponement id, message and `extendedCode` (absent over HTTP, so the message must name the constraint)
- [x] 5.5 arc42 §2, §3, §4, §5: rows per entity behind the `SessionStore` seam, the new seam signature. — verify: `grep -n -i "json blob\|JSON-blob" docs/arc42/*.md` finds only the legacy import
- [x] 5.6 Group gate. — verify: `npm run lint`, then `npx vitest run`

## 6. Existing Postponements move on first read

Blocked by: 5

- [x] 6.1 `get` falls back to `sessions`, runs `migrateStoredData`, inserts the rows and leaves the blob untouched; remove the write-back of migrated blobs (design D9). — verify: the legacy-shape cases of `session-store.spec.ts` now assert: first read returns the migrated Postponement, the second read comes from the tables, the `sessions` row is byte-identical; covers "An Organizer returns to an existing Postponement" of specs/postponement
- [x] 6.2 Import repairs with a `warn` log each: suffix duplicate names (Votes stay with their Player), drop a Vote without Player or Proposed Date, keep the last of duplicate Votes, drop a confirmed-date id without its Proposed Date, keep the first of duplicate Venue numbers; `fetchVenues` keeps the first of duplicate Venue numbers too (design D9). — verify: spec cases for each repair, including "An existing Postponement holds two Players with one name"
- [x] 6.3 Two simultaneous first reads of one blob. — verify: a spec starts two `get` calls with `Promise.all` and both resolve to the same Postponement, with one set of rows
- [x] 6.4 Dry run: `scripts/import-dry-run.ts` and the npm script `db:import-dry-run`. It reads every `sessions` row of `APP_DB_URL` without writing to it, imports each into a fresh in-memory store, prints failures and repairs, and exits non-zero on a failure. Add it to the `app-npm-scripts` skill. — verify: a spec runs it over a database seeded with one clean, one repairable and one unimportable row and asserts the report and the exit code
- [x] 6.5 Group gate. — verify: `npm run lint`, then `npx vitest run`

## 7. Three conflict tiers

Blocked by: 5

- [x] 7.1 Replace the coarse guard with the table of design D5: root `version` for child-only saves, root `revision` for saves that change the `postponement` row, row `version` for an updated `proposed_date` or `vote`. — verify: `session-store.spec.ts` has one case per scenario of specs/concurrent-changes, named after it, each as an interleaved `get`, `get`, `save`, `save`
- [x] 7.2 Handler level: a refused change answers HTTP 409 with the notice and saves nothing. — verify: route specs cover "One of several Votes cannot be saved", "Two visitors enter the same new name" (specs/join-page) and "Picking an existing name while the Organizer confirms"
- [x] 7.3 arc42 §8 (concepts): the three tiers and the single error for a lost race. — verify: the section states which saves check `version`, which `revision`, and which a row version
- [x] 7.4 Strict root guard for a deleted Proposed Date; Check Times alone move `revision` only, and the root update writes only changed columns (design D5, user decision 2026-12-23). — verify: `session-store.spec.ts` covers the scenarios of "Deleting a Proposed Date tolerates no simultaneous change" and "A schedule check does not block Votes and joins", and two checks of different sources that keep both Check Times
- [x] 7.5 Group gate. — verify: `npm run lint`, then `npx vitest run`

## 8. "Game" becomes "match" in the code

Blocked by: none

- [x] 8.1 Rename the types, functions, variables, comments and test names of design D12 in `src/` and `e2e-tests/`. — verify: `npx tsc --noEmit`; `npx tsc -p tsconfig.e2e.json --noEmit`; `npx vitest run src/lib src/routes`
- [x] 8.2 Rename the translation keys `game_line` and `game_line_untimed` in both locale files and their callers; the texts stay. — verify: `npx vitest run src/locales`
- [x] 8.3 Update arc42 §3 and §5 and the `package.json` description. — verify: `git grep -niE "game" -- src e2e-tests docs/arc42 package.json ':!src/lib/__fixtures__' ':!src/public/assets/vendor'` finds only `game-scheduler` and the User-Agent quoted in arc42 §11
- [x] 8.4 Group gate. — verify: `npm run lint`, then `npx vitest run`; no assertion on a UI text changed

## 9. Integration

Blocked by: 6, 7, 8

- [x] 9.1 ADR-0033: status Accepted with the date; the status lines of ADR-0028 and ADR-0014 cite it. — verify: `grep -n "0033" docs/adr/0014-sqlite-session-store.md docs/adr/0028-session-store-versioning-and-optimistic-locking.md` finds both
- [ ] 9.2 Regenerate screenshot baselines with `npm run e2e-baseline`, review the image diffs and keep only those whose change is the roster order. Then run the full gate once. — verify: `npm run verify`
- [x] 9.3 Have the `ux-reviewer` agent review the taken-name message on both captain pages, in German and English, and the roster order. — verify: the reviewer reports no blocking finding
- [ ] 9.5 Keep `#error-container` in view while it holds a message (`position: sticky` in `style.css`; UX review finding, user decision 2026-12-23). — verify: `stale-tab-refusal.e2e.ts` asserts the alert is in the viewport at 390 px on both captain pages
- [ ] 9.4 arc42: bump the "last verified" line per the `app-arc42-docs` skill. — verify: the line names the integration commit

## Workflow follow-up

- On staging: open Postponements created before the change and read the `warn` log for import repairs.
- Before the release tag: run `npm run db:import-dry-run` against a copy of the production database; it must report no failed import.
- Archive the change with `openspec-archive-change` once it is merged to `main`.
- Open the follow-up change that sweeps the remaining blobs and drops `sessions`, `normalize()` and the import.
