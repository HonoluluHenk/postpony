# Tasks

Gates for every group: `npm run lint` and `npx vitest run` green, coverage ≥ 95 % on every metric. No e2e run in a subagent; the full `npm run verify` runs once, in group 3.

No task runs a backup or restore against a deployed database. Those are release steps for the user (last section).

## 1. Backups work without `sessions`

Blocked by: none

- [ ] 1.1 `check_dump` in `scripts/db-backup.sh`: refuse a dump without the table `postponement` with a message of its own, count `postponement` instead of `sessions`, and print "N Postponements" (design D4). — verify: with a stand-in `turso` first on `PATH` that dumps a local SQLite file, `backup staging` accepts a database with both tables and one without `sessions`; `restore staging` refuses a hand-made dump that holds only `sessions` before it prompts and before `turso` is called; a truncated dump is still refused. Remove the dumps the check wrote. `shellcheck scripts/db-backup.sh` reports nothing new, if installed
- [ ] 1.2 Docs: the backup lines in `docs/arc42/07-deployment-view.md` (§7.2) and in the `app-npm-scripts` skill say that a restore refuses a dump from before the tables. — verify: `npx prettier --check docs/arc42 .agents/skills/app-npm-scripts`

## 2. The old table and its code go

Blocked by: none

- [ ] 2.1 Schema step 3 drops `sessions` (design D1); step 1 carries the literal `3`, and `missingVersionColumns` is deleted (design D2). — verify: unit cases in `session-store.spec.ts`, red first: from the state of the previous release (markers 1 and 2), a moved Postponement and one created in the tables read back unchanged and an unmoved one reads as absent; a fresh database, one from before the schema steps and one from before the version columns all end without `sessions` and with markers 1 to 3; a second `migrate()` changes nothing
- [ ] 2.2 Remove the import from `session-store.ts` and delete `session-store-legacy.ts`; un-export the schemas only it used in `session-store-parse.ts` (design D3). Delete the specs of `normalize()`, the import and the repairs; move the two parse-error cases to broken table rows (design D5). — verify: `npx vitest run src/lib/session-store.spec.ts src/lib/session-store-schema.spec.ts`; `grep -rnE "session-store-legacy|importBlob|normalize\(|schema_version" src scripts` finds only the DDL of step 1
- [ ] 2.3 Delete the dry run: `src/lib/import-dry-run.ts`, its spec, `scripts/import-dry-run.ts`, the npm script and its line in the `app-npm-scripts` skill. — verify: `grep -rn "import-dry-run" src scripts package.json .agents/skills docs/arc42` finds nothing
- [ ] 2.4 Route level: a Postponement that existed only in `sessions` answers 404 with "Session not found" on the Organizer, opponent and join links, and with "Sitzung nicht gefunden" in German. — verify: unit cases through `buildApp` with a store on a seeded client, covering "A Postponement nobody opened" of specs/postponement
- [ ] 2.5 arc42: §4 (no import in point 3), §5 (module table), §7.4 (three schema steps, no blob path, no dry run), §8.4 ("Old blobs" goes; every read comes from the tables). — verify: `grep -niE "blob|normalize\(|repairForTables|import-dry-run" docs/arc42/*.md` finds nothing about stored Postponements; `npx prettier --check docs/arc42`

## 3. Integration

Blocked by: 1, 2

- [ ] 3.1 The Worker applies three steps against `turso dev`. — verify: `npm run worker:smoke` is green and prints "the Worker applied 3 schema steps"
- [ ] 3.2 Run the full gate once on the integration branch. — verify: `npm run verify` is green, coverage ≥ 95 % on every metric, and no screenshot baseline changed

## Workflow follow-up

For the user, in this order (design, Migration Plan). **From step 2 on, data is deleted for good.**

1. Open any Postponement link on staging and on production, so both databases have the tables.
2. `npm run db-backup:backup-staging`, then push `main`: this deploys staging and deletes its unmoved Postponements.
3. `npm run db-backup:backup-prod`, then list what would be lost although it has a future Proposed Date (`<dump.sql>` is the file the backup printed):

   ```sh
   { cat <dump.sql>; echo "SELECT s.id FROM sessions s WHERE NOT EXISTS (SELECT 1 FROM postponement p WHERE p.id = s.id) AND EXISTS (SELECT 1 FROM json_each(s.data, '\$.proposedDates') WHERE json_extract(value, '\$.dateTimeRange.start') >= date('now'));"; } | sqlite3 -safe -bail :memory:
   ```

   Open `https://spielverlegung.date/join/<id>/home` for each id. The page refuses the visit, but the Postponement has moved.
4. Repeat step 3 until the list is empty. Keep the last dump: it is the only copy of what the release deletes.
5. Release: `npm run release`, then push the tag.
6. Open a moved Postponement and compare it, then run `npm run db-backup:backup-prod` once more: it must succeed.
7. Archive the change with `openspec-archive-change`.
