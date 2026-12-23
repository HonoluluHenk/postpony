# Design

## Context

See proposal.md for motivation and ADR-0033 for the decision and its alternatives. This document adds only what an implementer needs.

Current state (`src/lib/session-store.ts`):

- One table `sessions (id, club_id, version, schema_version, data)`; `data` is the whole `Postponement` as JSON.
- `SessionStore` has `migrate()`, `get(id)` returning `{ session, version }`, and `save(session, version)`, a guarded upsert that throws `ConflictError` on a lost race.
- Every read parses the blob through `PostponementSchema` (Valibot); a compile-time guard (`_schemaMatchesModel`) forces schema and model to match. Rows with an old `schema_version` pass through `normalize()` once.
- `MemorySessionStore` backs every route spec through `createApp()` (`src/lib/__test-utils__/create-app.ts`) as its default store. `App.create(c, store, clock)` requires a store; the error handler in `build-app.tsx` (`onError`) passes a fresh `MemorySessionStore`, because the error page reads none.
- Six production files save (`run-edit-command.ts`, `run-opponent-command.ts`, `join-vote-post.ts`, `join-vote-get.ts`, `join-register-post.tsx`, `match-post.ts`); the other callers only read.

Facts verified by probe against the installed `@libsql/client` 0.17 on a local database:

- Foreign keys are enforced by default; `ON DELETE CASCADE` works.
- A `batch()` that hits a failing statement rolls back whole.
- `client.migrate()` keeps an in-memory database alive; an interactive `transaction()` does not (the client reopens the connection and `:memory:` starts empty). Writes therefore use `batch()` only, which is also one round trip to Turso.
- An `INSTEAD OF INSERT` trigger on a view can `RAISE(ABORT)` and so abort a batch. The error arrives as `LibsqlError` with `code` `SQLITE_CONSTRAINT`; `extendedCode` tells trigger, foreign key, primary key and unique apart, on the Node client only: over HTTP (Turso, the Worker) it is `undefined`, and only the message names the constraint.

Probed over HTTP against `turso dev` during implementation (2026-12-23): foreign keys, `CHECK` and unique constraints refuse, a failed guard rolls the batch back, and every one of these errors has the `code` `SQLITE_CONSTRAINT`. Group 4 pins this in `npm run worker:smoke`.

## Goals / Non-Goals

**Goals:**

- The change stays behind the `SessionStore` seam; handlers and views keep their shape.
- One implementation of the store, exercised by every spec.
- A lost race, of any kind, is one error type (`ConflictError`) with its cause in the log.
- Each task group leaves a working app on the integration branch.

**Non-Goals:**

- Minimizing the number of SQL statements per save. Postponements are small.
- A general-purpose migration framework or query layer.
- Removing `sessions`, `normalize()` or `PostponementSchema`.

## Decisions

### D1. Schema

Step 1 is today's `sessions` DDL, unchanged and idempotent, so a fresh database still has the table the import reads from. Step 2 creates everything below.

```sql
CREATE TABLE postponement (
  id TEXT PRIMARY KEY,
  club_id TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 0,   -- bumped when this row changes
  revision INTEGER NOT NULL DEFAULT 0,  -- bumped on every save
  name TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('Draft', 'Voting', 'Confirmed')),
  organizer_team TEXT NOT NULL CHECK (organizer_team IN ('home', 'away')),
  reopen_count INTEGER NOT NULL,
  confirmed_proposed_date_id TEXT,
  home_checked_at TEXT,             -- Check Times (ADR-0035), ISO instants; NULL = never fetched
  away_checked_at TEXT,
  venue_occupancy_checked_at TEXT,
  home_team TEXT NOT NULL,
  guest_team TEXT NOT NULL,
  home_championship TEXT, home_group TEXT, home_teamtable TEXT,
  guest_championship TEXT, guest_group TEXT, guest_teamtable TEXT,
  match_format_name TEXT NOT NULL,
  match_format_min_players INTEGER NOT NULL,
  match_format_max_players INTEGER NOT NULL,
  organizer_captain_password_hash TEXT NOT NULL,
  opponent_captain_password_hash TEXT NOT NULL,
  home_player_password_hash TEXT NOT NULL,
  away_player_password_hash TEXT NOT NULL,
  opponent_captain_password TEXT NOT NULL,
  home_player_password TEXT NOT NULL,
  away_player_password TEXT NOT NULL,
  original_match_date_time TEXT,
  created_at TEXT NOT NULL,
  FOREIGN KEY (confirmed_proposed_date_id, id)
    REFERENCES proposed_date (id, postponement_id) DEFERRABLE INITIALLY DEFERRED
);

CREATE TABLE player (
  id TEXT NOT NULL,
  postponement_id TEXT NOT NULL REFERENCES postponement (id) ON DELETE CASCADE,
  team_id TEXT NOT NULL CHECK (team_id IN ('home', 'away')),
  name TEXT NOT NULL,
  name_key TEXT NOT NULL,
  PRIMARY KEY (id, postponement_id),
  UNIQUE (postponement_id, team_id, name_key)
);

CREATE TABLE venue (
  venue_number INTEGER NOT NULL,
  postponement_id TEXT NOT NULL REFERENCES postponement (id) ON DELETE CASCADE,
  name TEXT NOT NULL, short_name TEXT NOT NULL,
  address TEXT NOT NULL, postal_code TEXT NOT NULL, city TEXT NOT NULL,
  PRIMARY KEY (venue_number, postponement_id)
);
CREATE INDEX venue_postponement ON venue (postponement_id);

CREATE TABLE proposed_date (
  id TEXT NOT NULL,
  postponement_id TEXT NOT NULL REFERENCES postponement (id) ON DELETE CASCADE,
  version INTEGER NOT NULL DEFAULT 0,
  starts_at TEXT NOT NULL,
  ends_at TEXT NOT NULL,
  proposer_id TEXT NOT NULL,
  venue_number INTEGER,
  venue_occupancy_limit INTEGER CHECK (venue_occupancy_limit IN (1, 2, 3, 4)),
  votable INTEGER NOT NULL CHECK (votable IN (0, 1)),
  opponent_votable INTEGER NOT NULL CHECK (opponent_votable IN (0, 1)),
  accepted INTEGER NOT NULL CHECK (accepted IN (0, 1)),
  clashes TEXT,           -- JSON, replaced whole by each schedule check
  venue_occupancy TEXT,   -- JSON, same
  PRIMARY KEY (id, postponement_id)
);
CREATE INDEX proposed_date_postponement ON proposed_date (postponement_id);

CREATE TABLE vote (
  id TEXT NOT NULL,
  postponement_id TEXT NOT NULL REFERENCES postponement (id) ON DELETE CASCADE,
  version INTEGER NOT NULL DEFAULT 0,
  proposed_date_id TEXT NOT NULL,
  participant_id TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('Yes', 'No', 'IfNecessary')),
  PRIMARY KEY (id, postponement_id),
  UNIQUE (postponement_id, proposed_date_id, participant_id),
  FOREIGN KEY (proposed_date_id, postponement_id)
    REFERENCES proposed_date (id, postponement_id) ON DELETE CASCADE,
  FOREIGN KEY (participant_id, postponement_id)
    REFERENCES player (id, postponement_id) ON DELETE CASCADE
);
CREATE INDEX vote_participant ON vote (postponement_id, participant_id);

CREATE VIEW conflict_guard AS SELECT 0 AS expected, 0 AS actual;
CREATE TRIGGER conflict_guard_check INSTEAD OF INSERT ON conflict_guard
  WHEN NEW.expected IS NOT NEW.actual
  BEGIN SELECT RAISE(ABORT, 'conflict'); END;
```

Notes:

- The `CHECK` lists are generated from `POSTPONEMENT_STATUSES`, `TEAMS`, `VOTE_TYPES` and `VENUE_OCCUPANCY_LIMITS` in `models.ts`, so a new member of a closed set cannot be forgotten in the DDL of a later step.
- "One index on `postponement_id` per child table" (ADR-0033): `player` and `vote` already have a unique index that leads with `postponement_id`; only `venue` and `proposed_date` need their own.
- `ProposedDate.sessionId` is not stored: it is `postponement_id`, set by the row mapper on read.
- The confirmed-date reference has no `ON DELETE` action: `SET NULL` on a composite key would null the primary key. `PostponementRules.deleteProposedDate` already clears the id, and the deferred check lets one batch delete the date and clear the reference in any order.
- `clashes` holds each team's side only when that team was checked (`DateClashes.home` and `.away` are optional since 2026-12-23: an absent side means "never checked", an empty one "checked and clear"). The mapper writes and reads the JSON as it is and never fills in an empty side.
- An optional model field maps to a nullable column; the mapper omits the property on `NULL` (`exactOptionalPropertyTypes`). The three identity columns of a team are written all or none.

No ADR beyond ADR-0033: column names and the guard view are reversible details.

### D2. The seam

```ts
export interface SessionStore {
  migrate(): Promise<void>;
  get(id: string): Promise<StoredSession | undefined>; // { session, loaded }
  /** Inserts a new Postponement with all its parts. */
  create(session: Postponement): Promise<void>;
  /** Writes what differs between `loaded` and `session`; throws ConflictError on a lost race. */
  save(session: Postponement, loaded: LoadedState): Promise<void>;
}
```

`LoadedState` is opaque to callers: a class only the store constructs, holding the loaded `Postponement`, the root `version` and `revision`, and the versions of the loaded `proposed_date` and `vote` rows. Callers rename `version` to `loaded` and pass it back. `match-post.ts` calls `create` instead of `save(session, 0)`.

*Why not an optional second argument for "new"?* Required data is never optional (CODING_STANDARDS, Change-proof types), and creation has no guard to check.

### D3. Reading

`get` runs one read `batch()` of five `SELECT`s, maps rows to one plain object and parses it with the existing `PostponementSchema`. The parse stays the anti-corruption step for the two JSON columns and keeps `_schemaMatchesModel` as the compile-time guard against a model field the mapper forgot. Child rows are read in insertion order (`ORDER BY rowid`): the venue choice shows its options in list order and preselects the first one. Nothing else relies on row order (D8).

### D4. Writing: diff and one batch

`save` compares `loaded.session` with the new aggregate:

- Root: the mapped column values of both.
- Each collection, by id: present only in the new one is an insert, only in the old one a delete, in both with different mapped values an update. Comparing mapped values, not object identity, avoids writes when a rule rebuilt an equal object (schedule checks do).

No difference means no statement at all, so a request that changes nothing can neither conflict nor bump a counter (spec: "A request that changes nothing never conflicts").

Statement order in the batch: guards; deletes (`vote`, `proposed_date`, `player`); inserts (`player`, `proposed_date`, `vote`); updates; the `postponement` update with its counters. All in one `batch(…, 'write')`.

### D5. Conflict tiers

A guard is `INSERT INTO conflict_guard (expected, actual) VALUES (?, (<scalar subquery>))`. A stale value and a missing row (`NULL`) both abort the batch.

| What the save changes | Guard | Counters |
|---|---|---|
| Child rows or Check Times only | root `version` equals loaded | `revision + 1` |
| Any other column of the `postponement` row | root `revision` equals loaded | `version + 1`, `revision + 1` |
| A deleted `proposed_date` | root `revision` equals loaded | `revision + 1` |
| An updated `proposed_date` or `vote` row | that row's `version` equals loaded | row `version + 1` |

Deletes carry no row guard: a deleted Proposed Date takes the strict root guard, two removals of one Player agree, and an update racing a delete is caught by the updater's guard.

Two rows of the table were decided during implementation (user decision, 2026-12-23):

- Deleting a Proposed Date is strict. Whether the Postponement returns to Draft depends on every other date: two tabs that each deleted one of the last two dates left it `Voting` without a date, and a delete silently discarded an acceptance saved just before it.
- Check Times are no change of the Postponement itself, so a schedule check and a Vote or join are both kept. The root update writes only the changed columns, so two checks of different sources keep both Check Times.

Group 5 ships with one coarse rule (every save guards `revision`), which is exactly today's behavior on the new tables. Group 7 relaxes it to the table above. That keeps the storage move and the policy change in separate, reviewable steps.

*Alternative:* `UPDATE … WHERE version = ?` and inspect `rowsAffected`. Rejected: inside a batch the result arrives after commit, and an interactive transaction breaks in-memory databases and costs one round trip per statement.

### D6. One error for every lost race

`save`, `create` and the import catch a `LibsqlError` whose `code` starts with `SQLITE_CONSTRAINT`, log it at `warn` (operation, Postponement id, `extendedCode` where the client gives one, message; no secrets) and throw `ConflictError` with the original as `cause`. Everything else propagates.

A constraint violation caused by a bug would also read "reload and try again". Accepted: the log line names the constraint, and the alternative (telling trigger, foreign key and unique apart per call site) buys nothing for the user.

### D7. Player names

In `src/lib/postponement.ts`:

- `playerNameKey(name)`: `name.trim().toLowerCase()`. The one definition of "same name", used by `registerParticipant`, the taken-name check and the store's `name_key` column. Marked `// ponytail: no Unicode normalization; upgrade to NFKC plus locale-aware folding if a look-alike duplicate ever shows up`.
- `isPlayerNameTaken(session, team, name)`.
- `withUniquePlayerNames(players)`: keeps every first occurrence of a key per team, then renames later ones to the next free `"<name> (n)"`. First occurrences are reserved before any suffix is given, so a suffix never collides with a later original. Used by `create` (scraped rosters) and by the import (D9).
- `addPlayer` throws `InternalError` naming Postponement, team and name when the name is taken: handlers check first, so reaching it is an impossible state.

Handlers (`edit/id/players-post.ts`, `opponent/players-post.ts`) add the check to their Valibot schema inside `apply`, where the session is known, with the new key `player_name_taken`. The add path calls `requireChangesOpen(session)` before it validates: the roster form is not rendered in Confirmed, so a 400 from a stale tab would show no message, while the lock's 409 reaches the error area (UX plan review, 2026-12-23). It flows through `mapValidationToErrors` into the existing `playerError` slot, so the message, the invalid marking and the HTTP 400 match the blank-name case. The submit button in `add-player-form.tsx` gets the id `<inputId>-submit`, so htmx restores focus to it after the swap.

Why a `name_key` column instead of `COLLATE NOCASE`: SQLite folds ASCII only, so "Ägidius" and "ägidius" would pass the index but not the domain rule. Writing the domain's own key makes the two rules the same rule.

### D8. Roster order

`teamRoster(session, team): Player[]` in `postponement.ts` returns a team's Players sorted with `new Intl.Collator('de-CH', { numeric: true })`. It replaces every `session.players.filter((p) => p.teamId === team)`: four inside `postponement.ts` (including the ones that feed vote dots and "Votes by player") and those in `join-get.tsx`, `join-register-post.tsx`, `render-opponent.tsx` and `team-section.tsx` (via `edit.tsx`). One helper keeps a partial render and a reload in the same order, which a sort in SQL could not: handlers render the aggregate the rule just returned, where a new Player sits at the end.

Assumptions:

- One fixed collator for all four locales, so every viewer and every screenshot sees the same order. Swiss rosters sort the same in German, French and Italian for practical purposes.
- The wizard's roster preview (`create/scrape/matches.tsx`) keeps click-tt's order: no Postponement exists yet.

### D9. Import on first read

`get`, on a miss in `postponement`:

1. Read the row from `sessions`; none means `undefined`.
2. Run the existing `migrateStoredData` (`normalize()` for old shapes).
3. Repair what the new constraints would refuse, logging each repair at `warn` with the Postponement id: `withUniquePlayerNames`; drop a Vote whose Player or Proposed Date is missing; of several Votes by one Participant on one date keep the last; drop a `confirmedProposedDateId` whose Proposed Date is missing (every page already treats it as no confirmed date); of several Venues with one number keep the first (the one every lookup by number finds). `fetchVenues` applies the same Venue rule to a scraped page, so `create` cannot fail on a duplicate.
4. Insert through the same path as `create`.
5. A primary-key violation on `postponement` means another request imported it meanwhile: read the tables again.

The blob is never written again; the old write-back of a migrated blob is removed. `seedStaleRow` becomes a spec helper that inserts a raw `sessions` row.

Assumption, flagged for review: step 3 drops orphan and duplicate Votes. `PostponementRules` cascades both today (`removePlayer`, `deleteProposedDate`, `castVote`), so none are expected, but older releases are not checked; the dry run (Migration Plan) reports whether any exist before the release.

### D10. Schema steps

`SCHEMA_STEPS: readonly (readonly string[])[]` in `session-store-schema.ts`. `migrate()` creates `schema_migration (step INTEGER PRIMARY KEY)` if missing, reads the applied steps, and applies each missing one with `client.migrate(['INSERT INTO schema_migration (step) VALUES (n)', ...statements])`, so a step and its marker commit together. Two cold starts racing one step: the loser fails on the marker's primary key and rolls back; `migrate()` treats that as "already applied". The marker comes first, because a loser would otherwise fail on `CREATE TABLE` ("table already exists", not a constraint error) before it reached the marker. It is recognized as a `LibsqlBatchError` with `statementIndex` 0 and a `code` starting with `SQLITE_CONSTRAINT`, since `extendedCode` is missing over HTTP; any other error propagates. `npm run db:migrate` is unchanged.

`SqliteSessionStore` treats `:memory:` like `file:` (Node client). It memoizes one migration promise that `get`, `create` and `save` await, so `createApp()` stays synchronous and specs need no setup call.

### D11. Tests and seams

Existing seams, highest first; no new one:

- **`createApp()`** (route specs): gets `new SqliteSessionStore(':memory:')` by default. The error handler in `build-app.tsx` passes the `sessionStore` that `buildApp` already holds, in place of a fresh `MemorySessionStore`: the error page reads no store, so no throwing stand-in is needed.
- **`SessionStore`** (`session-store.spec.ts`): round trip, constraints, import and conflicts. A lost race needs no threads: `get` twice, `save` twice on one store is deterministic. The contract spec's cases move here. `SqliteSessionStore` also accepts an already-open libSQL client, so a spec can hand it an in-memory client and use the same client for raw SQL (seeding a `sessions` row, violating a constraint on purpose).
- **`PostponementRules`** with `FakePostponementRules`: name rules and roster order.
- **Guard for stored shape:** one round-trip spec over a fixture that sets every optional field, plus the same fixture with every optional field absent; a guard assertion fails when `Postponement` gains a key the fixture lacks (the `builders.spec.ts` pattern).
- **E2E:** taken name on both captain pages (with `toBeAccessible`), typing a roster name on the join page, roster order after an add. A real race is not reproducible in the shared e2e database (decided in the archived `session-store-version-and-lock` change); the conflict scenarios are covered at the store and handler seams.

### D12. "Game" becomes "match" in the code

A mechanical rename in its own commits, independent of the storage work:

| Now | New |
|---|---|
| `WindowedGame` | `WindowedMatch` |
| `gamesAroundProposedDate` | `matchesAroundProposedDate` |
| `gameLine` | `matchLine` |
| keys `game_line`, `game_line_untimed` | `match_line`, `match_line_untimed` |
| locals and parameters `game`, `games`, `homeGames`, `awayGames`, `gameYear` and the like | `match`, `matches`, `homeMatches`, `awayMatches`, `matchYear` |

In `venue-occupancy.ts` the names `homeMatches` and `matches` are taken, so its local `games` becomes `otherMatches`.

Comments, test names, arc42 prose and the `package.json` description follow. The stored clash data has no field named "game", so no stored value, schema step or import rule is affected.

Kept: the hostname `game-scheduler.localhost` (hosts files, certificates, the e2e image), click-tt fixtures, vendored files and third-party skills, the User-Agent quoted in arc42 §11 and in the `app-update-test-fixtures` skill (a literal that was sent), and accepted ADRs.

Where the names live on `main` since `short-chips-with-details` was archived (2026-12-23):

- `src/lib/clashes.ts`: `WindowedGame`, `gamesAroundProposedDate`, `homeGames`, `awayGames`, and the locals `game` and `games`.
- `src/lib/venue-occupancy.ts`: the import of `gamesAroundProposedDate` and the local `games`.
- `src/routes/partials/match-line.ts`: `gameLine`, its parameter `game` and both translation keys; `venueMatchLine` calls it. `src/routes/partials/schedule-chip.tsx` is the other caller.
- Specs: `clashes.spec.ts`, `edit-handlers.spec.ts` (`gameStartTime`, `gameYear`, `gameMonth`, `gameDay`), `proposed-dates-section.spec.tsx`. E2E comments: `clash-checks.e2e.ts`, `opponent-captain.e2e.ts`.

The `clash_line_*` keys are gone and the UI text already says "matches" ("No other matches"). `proposed-dates-section.tsx` holds no "game" any more. The grep in task 8.3 stays the final check.

## Risks / Trade-offs

- [A stored blob violates a constraint the import does not repair, and that Postponement answers 500] → the dry run imports every blob of a production copy into an in-memory database before the release and lists failures; the blob stays intact, so a forward fix can import it later.
- [Remote Turso differs from local libSQL in foreign-key enforcement, error codes or batch rollback] → `worker:smoke` asserts all three against `turso dev`; staging runs the change before production.
- [Roll-forward only] → staging soak, the dry run, and the untouched blobs as a last-resort source.
- [A schedule check scrapes for about a second, and a captain may change dates meanwhile] → the check is refused when a Proposed Date it updates was changed or deleted, or when the Postponement itself changed; the captain repeats it. Votes and roster edits no longer refuse it (user decision, 2026-12-23, replacing the one of 2026-12-22).
- [A bug that violates a constraint looks like a conflict to the user] → `warn` log with the constraint; see D6.
- [The spec suite slows down on SQLite] → in-memory, one tiny schema per store; measure in group 3 and report the before and after of `npm run test`.
- [A later non-idempotent schema step racing between two cold starts] → the marker commits with the step (D10).

## Migration Plan

1. Groups land on an integration branch; `main` (and with it staging) receives the change as a whole.
2. On staging: open existing Postponements, check the `warn` log for import repairs.
3. Before the release tag: run the dry-run script against a copy of the production database (`APP_DB_URL` and token of a Turso branch or dump). It must report zero failed imports; repairs are listed for review.
4. Release. Each Postponement moves on its first read.
5. Rollback: none. A defect is fixed forward; `sessions` still holds every Postponement as it was at release.
6. Follow-up change, once the import no longer fires: sweep the remaining blobs, drop `sessions`, `normalize()` and the import.

## Open Questions

- The dry run needs read access to production data. Who runs it, and against a Turso branch or a dump, can be settled at release time; it changes no code.
