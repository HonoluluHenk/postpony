# Proposal

## Why

Every save replaces the whole Postponement under one optimistic lock, so any two people changing one Postponement at the same moment conflict, even when they touch unrelated things: two Players voting right after a captain shared the invitation link, and one of them is told to reload and try again. And the references inside a Postponement (a Vote's Player and Proposed Date, the confirmed date) are ids that only application code keeps consistent; the database refuses nothing. ADR-0028 kept the JSON blob because neither point was a requirement. Both are now (user decision, 2026-12-22).

## What Changes

- **Storage moves from one JSON blob per Postponement to five tables** (`postponement`, `player`, `venue`, `proposed_date`, `vote`) with composite keys, cascading foreign keys, and `CHECK` and unique constraints. The `Postponement` aggregate, the handlers and `PostponementRules` keep loading and saving it whole; the store writes only the rows that changed.
- **Simultaneous changes to different parts of a Postponement are both kept.** Votes, joins and roster edits no longer block each other.
- **Two changes to the same Proposed Date or the same Vote**: the later one is refused with the existing "Another change was saved in the meantime" notice.
- **A change to the Postponement itself** (its Status, its confirmed date) is refused when anything else was saved meanwhile, as every change is today. Confirm, reopen, the first Proposed Date and deleting a Proposed Date keep the strict check. A schedule check blocks no Vote or join.
- **Player names become unique within a team, ignoring case.** "Add player" refuses a name already on that team, on the Organizer page and the opponent page. A roster scraped with the same name twice, and an existing Postponement that holds such duplicates, keep every Player and Vote: the second and later ones get a numeric suffix ("Anna (2)").
- **A team's Players are listed by name** everywhere (rosters, the join page's name list, vote dots, "Votes by player"), no longer in the order they were added. Screenshot baselines that show a roster change.
- **Existing Postponements move on first read.** The blob in `sessions` is read once, written as rows, and left untouched as a backup.
- **BREAKING (operations): roll-forward only.** Once a Postponement has moved, later changes exist only in the tables. The previous release cannot be redeployed without losing them.
- **BREAKING (internal seam):** `SessionStore.save` takes the state it loaded instead of a version number, and creation gets its own method. `MemorySessionStore` and the two-store contract spec are removed; specs run against the real store on in-memory SQLite.
- **Schema changes become numbered SQL steps in code**, applied with the libSQL client's `migrate()` and tracked in a `schema_migration` table. No migration library.
- **The code says "match", never "game"** (GLOSSARY.md, Match; user decision, 2026-12-22): types, functions, variables, translation keys, comments and test names are renamed. No behavior, UI text or stored field changes.

## Capabilities

### New Capabilities

- `concurrent-changes`: what happens when two people change one Postponement at the same moment: which changes are both kept, which one is refused, and that a refused change saves nothing.

### Modified Capabilities

- `postponement`: the storage requirement no longer names the two stores; new requirements for unique Player names within a team, Players listed by name, and existing Postponements surviving the storage change.
- `organizer-page`: "Add player" refuses a name already on that team.
- `opponent-page`: "Add player" refuses a name already on the team.
- `join-page`: entering a name that is on the roster joins as that Player, including when two visitors enter the same new name at the same moment.

`ui-conventions` is unchanged: its "Concurrent save conflict" scenario and the notice text stay as they are.

## Non-goals

- **No queries across Postponements**: no list views, statistics or admin pages. The tables make them possible; this change builds none.
- **No dissolving of the aggregate.** Handlers do not read or write single Players, dates or Votes.
- **No automatic retry or merge** of a refused change. The user reloads and repeats it, as today.
- **No removal of `sessions`, `normalize()` or the blob read path.** That is a later change, once every live Postponement has moved.
- **No rollback path** and no dual-write of blob and tables.
- **No security change.** The four password hashes and three share-link plaintexts move as plain columns (ADR-0002, ADR-0025 unchanged).
- **No migration library or ORM.**
- **No rename of the hostname `game-scheduler.localhost`** or of the click-tt fixtures: the first is local setup on every developer's machine, the second is third-party markup.
- **No ordering change in the match-finding wizard**, whose roster preview shows scraped Players before a Postponement exists.

## Impact

**ADRs**

- **ADR-0033** (new, Proposed, already on `main`) records the decision. It **contradicts ADR-0028**, which rejected "full relational normalization" and listed normalization and partial writes as non-goals; ADR-0033 supersedes that part. ADR-0028's conflict notice and its migrate-once idea stand.
- **ADR-0014** is amended: SQLite via libSQL/Turso stays, the single JSON column goes.
- ADR-0030 (Confirmed lock) and ADR-0013 (Participant identity) are untouched.

**Code**

- `src/lib/session-store.ts`: new schema steps, row mapping, diffing `save`, `create`, lazy import from `sessions`; `MemorySessionStore` removed.
- `src/lib/postponement.ts`: one roster helper that returns a team's Players by name; the shared "same name" rule; `addPlayer` and `create` enforce unique names.
- Store call sites: `src/routes/edit/id/run-edit-command.ts`, `src/routes/opponent/run-opponent-command.ts`, `src/routes/join/join-utils.ts`, `join-vote-post.ts`, `join-vote-get.ts`, `join-register-post.tsx`, `src/routes/create/scrape/match-post.ts`.
- Player-adding handlers: `src/routes/edit/id/players-post.ts`, `src/routes/opponent/players-post.ts`.
- Roster views: `src/routes/edit/id/team-section.tsx`, `src/routes/opponent/render-opponent.tsx`, `src/routes/join/join-get.tsx`, `join-register-post.tsx`.
- `src/build-app.tsx`, `src/lib/__test-utils__/create-app.ts`: no fake store. The error handler passes the app's own store; `createApp` defaults to in-memory SQLite.
- `src/locales/en.json`, `src/locales/de.json`: one new message.
- `src/lib/clashes.ts`, `src/lib/venue-occupancy.ts`, `src/routes/partials/match-line.ts`, `src/routes/partials/schedule-chip.tsx`, both locale files and their specs: "game" becomes "match" in names and comments (design D12).
- `scripts/worker-local.sh` (`npm run worker:smoke`): asserts that foreign keys are enforced on the Turso-like database.

**Tests**: about 19 spec files obtain their store through `createApp`; `session-store-contract.spec.ts` folds into `session-store.spec.ts`. E2E screenshot baselines with a roster are regenerated.

**Docs**: arc42 sections 2, 3, 4, 5, 7 and 8 describe the blob and the fake store.

**Order**: nothing blocks the start. `schedule-check-times` (the Check Times of design D1) and `short-chips-with-details` (the chips and line helpers the rename touches) are both archived. The rename (task group 8) and the storage groups do not depend on each other.

**Dependencies and deploy shape**: none added, unchanged. `migrate()` still runs at startup on Node and in the Worker.
