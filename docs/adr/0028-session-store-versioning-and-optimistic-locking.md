# ADR 0028: Session Store Versioning and Optimistic Locking — Keep the Blob, Harden the Rails

## Status

Accepted. Amends ADR-0014. The "keep the blob" decision is superseded by ADR-0033 (normalized tables, row-level writes); the conflict notice stands.

## Context

ADR-0014 stores each Postponement as a single JSON blob in a `sessions` table
(`id`, `club_id`, `data`), read and written whole per request. Two pressures
accumulated on that shape:

1. **Lost updates.** Every mutation is load-whole → run one `PostponementRules`
   operation → save-whole. Two concurrent writers (organizer and opponent
   captain editing at the same time) each load the same blob, each save their
   own copy, and the later save silently wipes the earlier one's changes.
   Last-write-wins, nobody is told. Byte-for-byte write amplification is a
   non-problem (a postpone is a few KB); the error-prone part is the
   read-modify-write cycle colliding across writers.

2. **Read-time reinterpretation.** `normalize()` in `session-store.ts` maps
   legacy blob shapes to the current one on *every* read: a `ve toed`/`acceptable`
   flag pair, two retired password schemes, three retired `votableByOpponent`
   generations. Each released shape change grows another branch in one
   interpretation function, and every read pays the full legacy tax even after
   the old rows are long gone. The blob was chosen partly because it "avoids
   schema migrations for evolving session data" (ADR-0014 rationale); the
   cost of that choice migrated from the schema into `normalize()`, where it
   keeps compounding.

A fully normalized relational schema (sessions / players / venues /
proposed_dates / votes with real FKs) was considered but adds machinery the
app never uses: there are no list views, no cross-session queries, no partial
reads, and the Postponement is a single aggregate updated whole by one
`PostponementRules` operation per request. Normalization would fix neither
pressure above by itself — tables alone do not detect a concurrent overwrite,
and table splits still leave interplay between a JSON payload and the domain
replay loop. It also costs the `normalize` defaulting that keeps legacy rows
readable.

## Decision

Keep the JSON blob as the storage shape (ADR-0014 stands). Add two integer
columns of "honesty" to the `sessions` table; `data` stays the bare,
pure-Postponement JSON so the domain object and its nested entities continue to
fit the store unchanged (postponement spec requirement):

- **`version` — optimistic lock.** `sessions` gains `version INTEGER NOT
  DEFAULT 0`. `SessionStore.get` returns the loaded version alongside the
  session; `save` performs a guarded upsert:

  `UPDATE sessions SET data = ?, version = version + 1 WHERE id = ? AND version = ?`

  when 0 rows are affected, the write lost a race and `save` throws
  `ConflictError`. The v1 conflict UX is a friendly "another change landed
  meanwhile — reload and retry" notice swapped out-of-band into
  `#error-container`, reusing the established error path. There is **no**
  auto-replay or merge in v1.

  > Note (2026-12-21): the notice still lands in `#error-container`, but by
  > retarget, not out of band: the out-of-band-only answer was never shown
  > (the client cancelled its swap, and htmx 1.9.12 dropped the out-of-band
  > part with it). A partial request's error now answers with a plain
  > `#error-container` and `HX-Retarget: #error-container`,
  > `HX-Reswap: outerHTML`, `HX-Push-Url: false` (arc42 §8.1). The decision
  > above is unchanged.

  > Note (2026-12-26): htmx 1.9.12 and its dropped out-of-band part are gone,
  > and so is the client code that decided which error answers to swap. htmx 4
  > swaps them by default; the retarget headers stay (ADR-0036).

- **`schema_version` — migrate-once on read.** `sessions` gains
  `schema_version INTEGER` defaulting to the current schema version on new
  rows. On `get`, a row whose `schema_version` is older than the current
  version has its JSON blob passed through compact forward migrations *once*,
  the migrated blob is persisted back with the new `schema_version`, and every
  later read parses it straight. This replaces the ever-growing single
  `normalize()`: each future shape break appends one small migration step (the
  analogue of one `ALTER TABLE`) instead of adding a branch to one
  interpretation function. The migration step for v0 → current is today's
  `normalize()` behavior.

- **No-op writes skip the lock.** Because `PostponementRules` is immutable and
  returns the *same object reference* when nothing changed (e.g.
  `confirmDate` on a non-confirmable date, an unknown-id cascade delete), the
  edit pipeline saves only when `updated !== session`. A no-op neither bumps
  `version` nor forces a re-read on the concurrent writer.

The two rails stay independent: `version` is a storage-level lock that never
leaks into the domain, `schema_version` is payload hygiene. Neither touches
`PostponementRules`, the handlers, the JSX views, or the locales.

## Rationale

The app's real concurrency cases are two writers on one Postponement, rare and
disjoint (organizer edits rosters/dates, opponent captain accepts). An
optimistic lock turns the silent clobber into a detectable, retryable
conflict with ten lines of SQL and no domain change; an auto-merge of two
edits would be a product decision with no request behind it. `version` alone
is the smallest correct fix for last-write-wins.

Composition over forever-normalize: a `schema_version` + forward-migration
chain costs the same as the `normalize()` it replaces but converts the
"reinterpret on every read" tax into a single persisted transform. It matches
how a versioned schema already behaves even though the storage column stays a
blob — the honesty lives in the version columns, not the table layout.

`PostponementRules` purity is what makes both rails cheap: replaying a rule
against a fresh session is how a conflict retry would work, and reference
equality is a free "did anything change" signal.

## Consequences

- `SessionStore.get` becomes `{ session, version }`; `save` takes the version
  it was loaded from and can throw `ConflictError`. The seam change ripples
  mechanically through the edit/opponent command runners and ~40 spec `save()`
  call sites.
- `ConflictError` is added to `src/lib/errors.ts` as an `AppError` (409) and
  rendered through the existing out-of-band error container, so a conflict is
  user-visible behavior on dual-writer races.
- The existing `normalize()` legacy branches become the v0 → current migration
  step; the legacy-row tests become "v0 → v1, persists once, second read is
  straight" assertions.
- `migrate()` in `SqliteSessionStore` gains `ALTER TABLE ... ADD COLUMN
  version INTEGER NOT NULL DEFAULT 0` (and the new-table DDL includes it);
  `MemorySessionStore` tracks a per-id version counter. On an *existing* table
  the `schema_version` ALTER uses `DEFAULT 0`, not `DEFAULT <CURRENT>`, so
  pre-existing rows still trip the v0 → current migration on first read; only
  the fresh-table DDL (and every `save`) stamps `CURRENT`.
- No feature behavior changes; no normalization; no cross-session queries; no
  multi-tenancy; no partial writes. Those are explicit non-goals, and each
  would be a new decision, not an extension of this one.
- The auto-replay/merge retry loop is the marked upgrade path if conflicts
  ever outgrow "reload and retry".

## Alternatives considered

- **Full relational normalization (tables for players/venues/dates/votes).**
  Rejected: the app has no list views, no cross-session queries, no partial
  reads, and one dominant writer path. It fixes neither lost updates (tables
  don't detect a clobber) nor the `normalize()` tax (only moves where the
  drift is absorbed), at the cost of a repository layer and table migrations.
  The `SessionStore` seam keeps it a possible later swap, not a necessary one
  now.
- **Version in the payload instead of a column.** Rejected: the guarded
  compare would need `json_extract(data,'$.version')` in every UPDATE and
  would tangle the lock with payload migration; a real column is cheaper and
  stays out of the domain object.
- **Auto-merge concurrent edits in v1.** Rejected: disjoint as the writers
  are, a silently merged result is a correctness claim nobody has asked for;
  detect-and-notify is honest and small, and the replay loop is the
  documented upgrade path.
- **Keep a single forever-growing `normalize()`.** Rejected as the steady
  state: it pays the legacy tax on every read of every row and grows without
  bound; the migrate-once step is the same work done exactly once.