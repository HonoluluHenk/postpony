# Proposal

## Why

Since the tables of ADR-0033 went live (2026-12-25), a Postponement moves out of its old JSON blob when someone first opens it. The code for that move (the import, its repairs, `normalize()`, the dry run) serves almost nobody: in the production dump of that day, 188 of 189 Postponements had no Proposed Date in the future. This change ends the move and removes the code.

## What Changes

- **BREAKING: Postponements that were not opened since the tables went live are deleted**, on production and on staging. Their links show the existing 404 page ("Session not found", "Sitzung nicht gefunden"). This is a one-time exception (user decision, 2026-12-25): the promise that a Postponement survives a change of its storage stays for every later change.
- **Postponements already in the tables keep working**, with nothing to do for captains or Players.
- The old table `sessions` is dropped by a numbered schema step, frozen blobs of moved Postponements included.
- The import on first read, its repairs, `normalize()` and `npm run db:import-dry-run` are removed.
- The backup command checks a dump by its Postponements instead of its `sessions` rows. Without that change every backup fails once `sessions` is gone.
- The restore command refuses a dump that holds only `sessions`: the app would drop what it restored on the next request.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `postponement`: the requirement "Postponements stored before this change keep working" is replaced by a lasting one, "A Postponement survives a change of its storage", which names the one-time exception.

## Non-goals

- Moving the remaining blobs before the drop.
- A grace period or a notice to captains.
- Deleting old Postponements that are already in the tables, or any retention rule.
- A new page or text for a deleted Postponement, or a new wording of the 404 text.
- A way to bring a deleted Postponement back from a dump.
- Removing `clubId`, or any other change to the tables of ADR-0033.

## Impact

- **ADRs**: ADR-0033 is amended (2026-12-25, on `main`): it announced this change and now says that it deletes instead of moving. The `schema_version` column and `normalize()` of ADR-0028 go with the blobs. No ADR is contradicted.
- **Data**: irreversible. A final backup of both databases before the drop is a release step.
- **Code**: `src/lib/session-store.ts`, `session-store-schema.ts` and `session-store-parse.ts` shrink; `session-store-legacy.ts`, `import-dry-run.ts` and `scripts/import-dry-run.ts` are deleted, with their specs.
- **Scripts**: `scripts/db-backup.sh`, `package.json`.
- **Docs**: arc42 sections 4, 5, 7 and 8, and the `app-npm-scripts` skill.
- **Dependencies, routes, UI text**: unchanged.
