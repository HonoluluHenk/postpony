## Why

The `SessionStore` seam stores each Postponement as one JSON blob in a `sessions` table, read and written whole per request (ADR-0014). Two pressures grew on that shape: (1) two concurrent writers (organizer and opponent captain editing at once) each save their full copy and the later save silently wipes the earlier one's changes — last-write-wins with no detection; and (2) `normalize()` in `session-store.ts` maps legacy blob shapes to the current one on **every** read, so each released shape change grows another branch of one interpretation function and every read pays the full legacy tax. Both are fixable without abandoning the blob: an optimistic lock at the store boundary, and a one-shot forward migration on read.

## What Changes

- `sessions` gains a `version INTEGER` column. `SessionStore.get` returns the loaded version beside the session; `save` becomes a guarded upsert that bumps `version` and throws `ConflictError` (new `AppError`, 409) when the row was modified since load.
- Saves become **conditional on the loaded version**: a save that loses a race raises instead of silently clobbering. The v1 conflict UX is a translated "another change landed meanwhile — reload and retry" notice out-of-band-swapped into `#error-container`; **no** auto-merge or replay in v1.
- Blob payloads carry a `schemaVersion` field. On read, a payload older than the current version passes through compact forward migrations **once** and is persisted back; later reads parse it straight. The existing `normalize()` legacy branches become the single v0 → current migration step.
- No-op operations skip the write entirely (the edit pipelines already save only when `updated !== session`), so they neither bump `version` nor force a reload on the concurrent writer.
- `SqliteSessionStore.migrate()` gains the `version` column (ALTER + new-table DDL); `MemorySessionStore` tracks a per-id version counter. The two stores stay behind the same `SessionStore` seam with identical conflict semantics.

## Capabilities

### New Capabilities

None. Both rails are storage-mechanics with no product-behavior requirement change the specs need to capture.

### Modified Capabilities

None. The `postponement` storage requirement ("plain, serializable objects that fit the session store unchanged") still holds — `version` lives in a real column and `schemaVersion` is a storage wrapper, not a field on `Postponement`; the domain model, handlers, views, and locales are untouched. This change sets `skip_specs: true` per the project rule (pure refactor of storage internals) rather than inventing a requirement to satisfy validation.

The one user-visible delta — the conflict notice on a dual-writer race — is recorded here and in `design.md`/`tasks.md` as testable behavior rather than a new capability.

## Non-goals

- **No table normalization.** The blob stays; players/venues/dates/votes are not split into relational tables. No FK constraints, no cross-session queries, no partial writes.
- **No auto-replay or merge of concurrent edits in v1.** The conflict is detected and surfaced, not reconciled. A retry/replay loop is the explicit upgrade path if conflicts grow.
- **No multi-tenancy work** (`clubId` stays forward-compatible only, ADR-0001 withdrawn).
- **No new external dependency** and no deploy-shape change.

## Impact

- `src/lib/session-store.ts` — `SessionStore` seam (`get` → `{ session, version }`, guarded `save` throwing `ConflictError`), `SqliteSessionStore` version column + guarded upsert, `MemorySessionStore` counterpart, migrate-once payload migration refactoring `normalize()`.
- `src/lib/errors.ts` — new `ConflictError` (`AppError`, 409).
- `src/routes/edit/id/run-edit-command.ts` and `src/routes/opponent/run-opponent-command.ts` — thread the loaded version into `save`; conflict surfaces through the existing error path.
- Spec ripple: ~40 `store.save(...)` call sites across specs gain the version argument (mechanical); `session-store.spec.ts` legacy-row tests re-home as v0 → v1 migrate-once assertions.
- ADRs: ADR-0014 is amended by new **ADR-0028** (Session Store Versioning and Optimistic Locking — keep the blob, harden the rails). The change is consistent with ADR-0014's sourcing, not a contradiction.