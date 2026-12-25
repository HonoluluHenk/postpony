# ADR 0033: Normalized Postponement Storage with Row-Level Writes

## Status

Accepted (2026-12-23). Supersedes the "keep the blob" decision of [ADR 0028](0028-session-store-versioning-and-optimistic-locking.md) and amends [ADR 0014](0014-sqlite-session-store.md). The conflict notice of ADR-0028 stands. Planned by the OpenSpec change `normalized-postponement-storage`. Amended 2026-12-25: the end of the lazy migration (see Decision).

## Context

ADR-0028 kept each Postponement as one JSON blob and rejected relational tables, because the app had no need they would serve. Two needs have since become requirements (user decision, 2026-12-22):

1. **Partial writes.** Every save replaces the whole row under one optimistic lock, so any two concurrent writers on one Postponement conflict. The common case is harmless and still fails: two Players voting at the same moment, right after a captain shared the invitation link, and one of them is told to reload and retry.
2. **Integrity enforced by the database.** A Vote's Player and Proposed Date, and the confirmed date of a Postponement, are ids that only `PostponementRules` and a parse on read keep consistent. Nothing in the database refuses a dangling reference or a second Vote of one Participant on one date.

## Decision

**Five tables instead of one blob**, named in English and singular: `postponement`, `player`, `venue`, `proposed_date`, `vote`, plus `schema_migration`. Child tables carry the composite primary key `(id, postponement_id)` (`venue`: `(venue_number, postponement_id)`), and foreign keys reference those pairs, so a row can never point into another Postponement. Each child table has an index on `postponement_id`. Value objects stay with their owner: Match Format, both click-tt Team Identities and the date range are plain columns; the Clash and Venue Occupancy snapshots stay JSON text on `proposed_date`.

**Storage only.** `Postponement` stays one aggregate: handlers load it whole, run one `PostponementRules` operation, and hand the whole result back. The store compares it with the state it loaded and writes only the rows that were added, changed or removed, in one atomic batch.

**Conflicts in three tiers.**

- Writes to different rows both succeed.
- Two writes to the same row: the later one fails with `ConflictError`.
- The `postponement` row carries two counters. Every write bumps `revision`; only a change to the row itself bumps `version`, and a Check Time (ADR-0035) alone does not count as one. A write to child rows or Check Times requires `version` unchanged since load. A write that changes the `postponement` row otherwise, or deletes a Proposed Date, requires `revision` unchanged, so it fails if anything at all was saved since load, as every write did under ADR-0028.

A foreign-key or unique violation at save is the trace of a lost race and surfaces as `ConflictError` too.

**The database enforces** cascading foreign keys from every child to its Postponement and from `vote` to `player` and `proposed_date`; one Vote per Participant per Proposed Date; one Player name per team, ignoring case; the closed sets (Status, team, vote type, Venue Occupancy Limit); and the confirmed date's reference. `PostponementRules` stays the source of truth; the database is the second line. Cross-row rules (Accepted before confirm, the Confirmed lock) and a Proposed Date's venue number stay in code.

**Two rule changes follow from the schema.** Adding a Player whose name is already on that team is refused. Players are listed by name through one domain helper, sorted in memory with a locale-aware collator, because rows carry no order.

**Migration is lazy and roll-forward only.** A read looks in the tables first; on a miss it reads the blob from `sessions`, runs the existing `normalize()`, writes the rows and leaves the blob untouched as a frozen backup. Players that share a name within a team get a numeric suffix. Dropping `sessions`, `normalize()` and the blob read path is a later, separate change.

**The lazy migration ends by deletion** (amendment, user decision, 2026-12-25). The later change drops `sessions` as a numbered schema step and moves nothing first: a Postponement nobody opened since the tables went live is deleted, and its links answer "not found". In the production dump of that day, 188 of 189 Postponements had no Proposed Date in the future, so carrying the import code further, or running it once over all of them, would serve data nobody uses. The one with a future date is moved by opening it before the release. A dump that holds only `sessions` can no longer be restored into the app, because the next request would drop what it restored; the restore command refuses it.

**Schema changes are numbered SQL steps in code**, applied with the libSQL client's `migrate()` and tracked in `schema_migration`. No migration library.

**Tests use the real store** on in-memory SQLite. `MemorySessionStore` and the contract spec that kept two implementations aligned are removed.

## Rationale

The traffic is Votes and joins, on rows nobody else touches, so row-level writes remove the conflicts users actually meet. The operations that depend on the whole picture (confirm, reopen, the first Proposed Date, deleting one) are rare and keep the strict check: without it, a confirm could commit against a date that was hidden a moment earlier, and no row-level check would notice.

Keeping the aggregate means the change stays behind the `SessionStore` seam. The comparison is by stored column values, not by object identity, so a rule may rebuild an equal object without causing a write; Postponements are small enough for that to cost nothing noticeable.

Composite keys restate what the blob gave for free: everything in a Postponement belongs to that Postponement.

## Consequences

- `SessionStore.save` takes the loaded state instead of a version number. Call sites change type, not shape.
- A save that changes the `postponement` row still gets the "reload and try again" notice when anything else was saved meanwhile. A captain confirming while a Vote lands confirms on the tally they saw.
- A key that leads with `id` cannot serve a lookup by Postponement, hence the extra index per child table.
- A deployed version cannot be rolled back once Postponements have migrated: later writes exist only in tables. Fixes go forward.
- The blob read path and `normalize()` stay in the code until the follow-up change removes them.
- Rosters, vote dots and the "Votes by player" columns change from insertion order to name order.
- Version checks inside one batch need a statement that fails when the check fails, since a batch cannot branch.

## Alternatives considered

- **Keep the blob and retry on conflict** (the upgrade path ADR-0028 named): reload and re-run the rule when a save loses. Rejected: it hides conflicts instead of removing them and gives no database-enforced integrity.
- **Keep the blob and query it with SQLite's JSON functions.** Rejected: it serves reads, neither of the two needs.
- **Intent methods on the store** (`castVote`, `addPlayer`, ...). Rejected: it moves domain operations into the storage adapter and duplicates `PostponementRules`.
- **Dissolve the aggregate**, with handlers reading and writing single entities. Rejected: it rewrites every handler and rule for no additional gain.
- **One-shot migration in a deploy window.** Rejected: it needs a write freeze and deploy choreography that lazy migration avoids.
- **Dual-write blob and tables to allow rollback.** Rejected: it doubles every write path to cover a case a forward fix also covers.
- **A migration library** (Atlas, Drizzle Kit, Kysely). Rejected for now: the steps must run in specs on in-memory SQLite, on Node and in the Worker, which leaves Kysely or the client's own `migrate()`; Kysely adds two dependencies to replace about twenty lines. Atlas remains an option if declarative diffs are wanted later.
- **Keys led by `postponement_id`.** Considered: one index would serve both identity and the lookup by Postponement. The user chose `id` first.
- **A `position` column for roster order.** Rejected in favour of sorting by name.
