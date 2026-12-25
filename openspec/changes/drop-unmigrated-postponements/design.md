# Design

## Context

See proposal.md for motivation and ADR-0033 (with its amendment of 2026-12-25) for the decision.

Current state:

- `SqliteSessionStore.get` reads the tables; on a miss `firstRead` calls `importBlob`, which reads `sessions`, normalizes, repairs and inserts (`session-store.ts`, `session-store-legacy.ts`).
- `SCHEMA_STEPS` (`session-store-schema.ts`) has two steps: `sessions`, then the tables of ADR-0033. The Worker applies missing steps on its first request; CI runs no migration.
- A push to `main` deploys staging; a `vX.Y.Z` tag deploys production.
- `check_dump` in `scripts/db-backup.sh` runs `SELECT count(*) FROM sessions` on every dump, for backup and restore alike.

Probed on a throwaway copy of the production dump (2026-12-25):

- Without `sessions`, today's dump check fails with "no such table: sessions". The same check on `postponement` passes on a dump with both tables and on one without `sessions`.
- Of 189 blobs, one unmoved Postponement had a Proposed Date in the future.

## Goals / Non-Goals

**Goals:**

- One way to read a Postponement: the tables.
- No backup gap: backups work before and after the drop.
- An old dump cannot be restored into silent deletion.

**Non-Goals:**

- A general tool for data clean-up.
- Squashing the schema steps.

## Decisions

### D1. Drop `sessions` in schema step 3

`SCHEMA_STEPS` gains a third step, `DROP TABLE sessions`. Deleting the unmoved Postponements needs no statement of its own: they exist only there.

*Alternatives:* a manual `DROP` on each database: rejected, it leaves staging, production and developer databases in different states. `DELETE` of the unmoved rows only: rejected, it keeps a table nothing reads.

### D2. Step 1 stays, its upgrade code goes

Applied steps never change, so step 1 still creates `sessions` on a fresh database and step 3 drops it. The default `CURRENT_SCHEMA_VERSION` in its SQL becomes the literal `3`, which leaves the SQL text as it is. `missingVersionColumns`, which adds two columns to a `sessions` table older than them, is deleted: step 1 is `CREATE TABLE IF NOT EXISTS`, and step 3 drops the old shape as well as the new one.

*Alternative:* start fresh databases at step 2. Rejected: it needs a rule for skipping steps, to save one empty table that lives for milliseconds.

### D3. The store loses the import

- `get` returns what `readPostponement` finds, or `undefined`.
- Deleted from `session-store.ts`: `importBlob`, `firstRead`, `ImportedPostponement`, and `'import'` as an operation of `conflictOf`.
- Deleted files: `session-store-legacy.ts`, `import-dry-run.ts`, `import-dry-run.spec.ts`, `scripts/import-dry-run.ts`, and the npm script `db:import-dry-run`.
- `session-store-parse.ts` stops exporting the five schemas only the legacy code used.
- Kept: `withUniquePlayerNames` (`PostponementRules.create`) and `withUniqueVenueNumbers` (`fetchVenues`).
- Kept: `PostponementSchema` on every read. It still guards the two JSON columns and ties the row mappers to the model.

### D4. Backup and restore look for `postponement`

`check_dump` counts `postponement` and prints "N Postponements". Before that it looks for the table in the loaded dump, so a dump from before the tables is refused with its own message: it holds only `sessions`, and the app would delete it. `restore` calls `check_dump` before it asks for confirmation or connects to anything, so a refusal changes nothing.

A dump that holds both tables restores as today. The next request drops its `sessions` again; its moved Postponements stay.

*Consequence:* a database that no request has reached since the tables went live cannot be backed up with the new script. Both deployed databases are opened before that (Migration Plan, step 1).

### D5. Tests and seams

Existing seams only:

- **`SessionStore`** (`session-store.spec.ts`): step 3 against a database with moved and unmoved Postponements. `SqliteSessionStore` accepts an open client, so a spec can build the state of the previous release with raw SQL: tables, `sessions` rows and the markers of steps 1 and 2.
- **`buildApp`** (route level): the 404 of a deleted Postponement, on the Organizer page, the opponent page and the join page.
- Two cases that used a broken blob to reach the parse error ("rejects a stored row that does not have the Postponement shape", "refuses a malformed stored time") write a broken table row instead. The behavior they protect stays.
- **`db-backup.sh`** has no spec. Its check is verified with hand-made dumps and a stand-in `turso` on `PATH`, never against a deployed database.
- **No new e2e test:** no page state is new, and the 404 page has its tests.

### Assumptions

- "Opened" means any request that loads the Postponement. The store reads it before the handler checks a password, so opening `/join/<id>/home` without a token moves it too.
- "In the future" is judged by the start of the latest Proposed Date.
- Staging follows the same rule, without a check for live Postponements: it holds test data.

No decision here needs an ADR of its own: the deletion is the amendment of ADR-0033, and the rest is reversible.

### UI text

None added or changed.

## Risks / Trade-offs

- [A Postponement someone still needs is deleted] → the release step lists unmoved Postponements with a future Proposed Date, and they are opened first. The final dump holds the rest.
- [The final dump becomes the only copy, and it holds personal data and share-link passwords] → it stays git-ignored and readable by its owner only; the user decides when to delete it.
- [While the new Worker rolls out, an instance of the old one still looks in `sessions` for an unknown id and answers 500] → short, and only for links that answer 404 a moment later. Postponements in the tables are not affected.
- [The new release is rolled back] → the old one reads the tables as before and answers 500 instead of 404 for unknown ids. Deleted Postponements do not come back.
- [Old dumps lose their use] → accepted. A dump from before the tables can still be read with `sqlite3`.

## Migration Plan

1. Staging and production run the release with the tables, and each has answered at least one request that reads the database.
2. Back up staging, then push `main`: staging drops its `sessions`.
3. Back up production. List unmoved Postponements with a future Proposed Date in that dump and open each one.
4. Back up production again. This is the final dump; the list must now be empty.
5. Push the release tag. The first request drops `sessions`.
6. Open a moved Postponement and check that it is unchanged. Run a backup: it must succeed without `sessions`.
