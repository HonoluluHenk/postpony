## Context

See proposal.md — Why. Current state constraining the approach:

- `SessionStore` seam: `get(id): Postponement | undefined`, `save(session)`. Two impls behind one interface: `MemorySessionStore` (tests) and `SqliteSessionStore` (dev/prod, `@libsql/client`, Turso in prod, `file:` locally). Both already run the read path through `normalize()` (session-store.ts:18) to map legacy blob shapes onto the current model.
- Every mutation is load-whole → one immutable `PostponementRules` operation → save-whole. No-op operations return the *same* object reference, and the two central pipelines already save conditionally (`if (updated !== session)`): `run-edit-command.ts:59` and `run-opponent-command.ts:54`.
- Writers outside the two pipelines: `join-vote-post.ts`, `join-vote-get.ts` (the one-click upsert), `join-register-post.tsx`, and `create/scrape/match-post.ts` (new sessions). `join-utils.ts` centralizes the join load in `requireSessionAndToken`, which returns `JoinContext`.
- `onError` in `build-app.tsx:96` classifies errors: `ClickTTError` → a translated key, `AppError` → its own `status`+`message`. Partials render an out-of-band `#error-container` swap. So a 409 `AppError` surfaces visually without new plumbing.
- postponement spec requirement 3: the Postponement and its nested entities must "fit the session store unchanged" — so neither rail may leak into the domain object or its JSON.

## Goals / Non-Goals

**Goals:**
- Detect concurrent read-modify-write races at the store boundary and fail loudly instead of silently clobbering.
- Move schema-drift handling from "reinterpret every read" to "migrate once, then parse straight".
- Keep `version` and `schema_version` as pure storage concerns: `data` remains the bare Postponement JSON; `PostponementRules`, handlers, views, and locales otherwise untouched.

**Non-Goals:**
- No table normalization, FK constraints, cross-session queries, or partial writes.
- No auto-replay/merge of conflicting edits in v1 (ADR-0028; upgrade path documented).
- No change to `normalize()`'s mapping semantics — it becomes the v0 → current migration step verbatim.

## Decisions

### 1. Seam: `get` returns `{ session, version }`; `save` is guarded

```ts
export interface SessionStore {
  migrate(): Promise<void>;
  get(id: string): Promise<{ session: Postponement; version: number } | undefined>;
  save(session: Postponement, version: number): Promise<void>; // throws ConflictError
}
```

- `save(session, version)` runs a guarded upsert: on the update branch the row is only overwritten when its stored `version` equals the caller's, and `version` increments on success. 0 affected rows → `throw new ConflictError(...)`.
- `create/scrape/match-post.ts` passes `version: 0` (a fresh id can never collide on insert).
- Read-only callers (`edit-id-get`, `opponent-get`, `ical-get`) destructure `{session}`.
- `requireSessionAndToken` gains `version` on `JoinContext` so the join writers can pass it through.

Rationale: the version must travel with the exact object `get` returned — no singleton "id → last version" map on the side. Changing the seam is mechanical; storing a version *inside* the domain object would pollute the postponement spec's "fit unchanged" contract.

### 2. Concurrent-writer UX: `ConflictError` (409) through the existing error path

New `ConflictError extends AppError` (status 409) in `errors.ts`. Following the `ClickTTError` pattern, `classifyError` maps it to the translated key `conflict_reload` (added to `en.json` + `de.json`, informal du) instead of echoing the store's English message. Partials automatically render it OOB into `#error-container`; full-page requests get the 409 error page. No auto-reload, no retry loop in v1 — the notice tells the user to reload and resubmit.

Rationale: the store has no locale; translation belongs in `classifyError`, where `ClickTTError` already does exactly this.

### 3. `schema_version` column + migrate-once on read

`sessions` gains **two** integer columns in one `migrate()`:

```
sessions (id TEXT PRIMARY KEY, club_id TEXT NOT NULL,
          version INTEGER NOT NULL DEFAULT 0,
          schema_version INTEGER NOT NULL DEFAULT <CURRENT>,
          data TEXT NOT NULL)
```

Existing tables get `ALTER TABLE ... ADD COLUMN` (both `NOT NULL DEFAULT`); new-table DDL includes them. Old code's explicit-column INSERT (`id, club_id, data`) still works after this change — rollback-safe.

- New saves always write `schema_version = CURRENT_SCHEMA_VERSION`.
- `get`: parse `data`; if `schema_version < CURRENT_SCHEMA_VERSION`, run the forward migrations, serialize the migrated blob, persist it back with a **guarded** `UPDATE ... WHERE id = ? AND schema_version = ?` (only when the row is still stale), then hand the migrated object to the caller. A concurrent writer who saved in between wrote `CURRENT` anyway, so the guard never clobbers and the migrated in-memory copy for this request is used regardless.
- `normalize()` becomes the v0 → CURRENT migration step, applied exactly when a too-old `schema_version` is read. Its current "default if absent" branches are the migration.
- `MemorySessionStore` keeps a per-id `{session, version, schemaVersion}` and runs the same migrate-once get path, so both stores behave identically.

Rationale: one guarded `UPDATE` per stale row, once, forever; afterwards reads parse straight. `data` stays pure Postponement JSON — the version columns carry the shape metadata.

### 4. No-op writes still skip the lock

Keep the existing `if (updated !== session)` guard. A no-op neither bumps `version` nor forces the concurrent writer to reload. No logic change beyond the seam signatures.

### 5. Migration write is not a lock bump

The migrate-once persist does not touch `version` — it is read-path normalization of data that any write path already serializes in current form. Bumping `version` there would fake a domain mutation.

## Risks / Trade-offs

- **libSQL result reporting for guarded writes** → Mitigation: the guarded UPDATE's affected-row count decides conflict. Verify which field (`rowsAffected` vs `rowCount`) the node and web clients each expose during implementation, and cover both stores' conflict path in `session-store.spec.ts`.
- **Rollout clobber risk during migrate-once** → Mitigation: the migration UPDATE is guarded on `schema_version`, so a concurrent current-shape write is never overwritten by a stale reader. A stale row that loses the guard race is simply re-migrated on its next read.
- **Seam ripple** → Mitigation: mechanical — destructure `{session}` at ~4 read-only sites, thread `version` through the two runners + `JoinContext` + 3 join writers + create. ~40 spec `save()` call sites gain the version arg (tests then exercise the guard for free).
- **`ConflictError` for a stale-create race** → Mitigation: create passes version 0; an INSERT only conflicts on an already-present id, which is not a normal create path and would surface as a 409 notice rather than a silent overwrite.