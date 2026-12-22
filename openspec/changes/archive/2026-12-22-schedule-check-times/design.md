# Design

## Context

See proposal.md for the motivation. What shapes the approach:

- `Postponement.clashDataStale?: boolean` (`src/lib/models.ts`) is set by the two organizer-side paths when a team schedule cannot be fetched and cleared by their next good check (`withClashCheck` in `proposed-dates-post.ts`, `handleRefreshClashesPost`). The Opponent Captain's re-check neither reads nor writes it.
- `computeClashesForSession` (`src/lib/clash-check.ts`) fetches three sources in one pass. A failed or inapplicable home-club fetch already degrades on its own: the result's `venueOccupancy` is `undefined` and the check still counts as `ok`.
- `applyClashCheckResult` (`src/lib/clashes.ts`) strips every date's previous `venueOccupancy` before attaching the fresh one, so an absent result removes the counts. The Opponent Captain's path (`withVenueOccupancy`) keeps them.
- The domain takes time as an argument; handlers read it from `app.clock()` (ADR-0034). `createdAt` is stored as an ISO instant with millisecond precision.
- Stored Postponements are one JSON blob per row. A row whose `schema_version` is older than `CURRENT_SCHEMA_VERSION` (2) passes through `normalize()` once and is written back; `PostponementSchema` parses every read and drops unknown keys. `_schemaMatchesModel` breaks the build when schema and model differ.
- The in-progress change `normalized-postponement-storage` moves the blob into tables and plans a `clash_data_stale` column.

## Goals / Non-Goals

**Goals:**

- One stored fact per source: when it was last fetched successfully.
- One rule for a failed home-club fetch on both captains' checks: keep the count, and let a kept count close no date.
- No stored trace of a failed attempt.

**Non-Goals:**

- Changing what `computeClashesForSession` or `computeOwnSideCheck` fetch: their results already say which sources arrived. Only the failure states of the first are renamed (D4).
- A result type that tells "home club's schedule failed" from "not applicable" (no club id, no season window). Both keep what is there; a Postponement where the source never applies never had a count to keep.
- A relative time ("3 days ago") or a new date formatter.

## Decisions

### D1. Model: three optional times on the Postponement

```ts
/** A source of a schedule check: a team's schedule, or the home club's schedule that feeds Venue Occupancy. */
export const CHECK_SOURCES = ['home', 'away', 'venueOccupancy'] as const;
export type CheckSource = (typeof CHECK_SOURCES)[number];

/** Check Time per source, an ISO instant like `createdAt`; a source that was never fetched has no entry. */
export type CheckTimes = { readonly [S in CheckSource]?: string };

interface Postponement {
  // clashDataStale is removed
  checkTimes: CheckTimes; // required; {} when nothing was ever fetched
}
```

`checkTimes` is required so that no caller handles "absent object" next to "absent entry". `home` and `away` reuse the members of `Team`, so `checkTimes[side]` needs no mapping.

*Alternative: one time on each Proposed Date.* Rejected (user decision): three times per date, an "oldest of all dates" rule and a per-date migration, for a gain that only shows under the future storage (see Risks).

### D2. The check's time comes in as an argument

`applyClashCheckResult`, `mergeOwnSideClashes` and `withVenueOccupancy` gain a `checkedAt: Temporal.Instant` parameter and set the Check Times of the sources they attach. The four handlers pass `app.clock().now()`. No function in `src/lib/` reads a clock.

| Function | Sets |
|---|---|
| `applyClashCheckResult` | `home`, `away`; `venueOccupancy` only when the result carries occupancy |
| `mergeOwnSideClashes(session, side, …)` | `side` |
| `withVenueOccupancy` | `venueOccupancy` |

The time is taken after the fetch returned, in the handler, so it is the moment the data arrived.

### D3. Keep rule and limit rule in `applyClashCheckResult`

- The destructuring that drops the old `venueOccupancy` goes. A date gets the fresh count when the result has one for it, and keeps what it had otherwise. This is what `withVenueOccupancy` already does, so both paths share one rule.
- The limit test reads the result, not the merged date: `result.venueOccupancy?.[pd.id]` must exist and be at or above `pd.venueOccupancyLimit`. A kept count is therefore invisible to the limit.
- Old clash data is still replaced whole: `result.clashes` names every date.

### D4. One-time notices

`EditGridProps.refreshError?: boolean` and `EditPartialsData.clashDataStale: boolean` become one optional field with a closed set:

```ts
export type CheckNotice = 'check-failed' | 'refresh-failed' | 'occupancy-kept';

const CHECK_NOTICE_TEXT = {
  'check-failed': 'clash_check_failed',
  'refresh-failed': 'clash_check_refresh_failed',
  'occupancy-kept': 'venue_occupancy_refresh_failed',
} as const satisfies Record<CheckNotice, TranslationKey>;
```

It travels as an `extras` value of the response, like `refreshError` does today, and renders as the existing `role="alert"` paragraph. Nothing is saved for it.

| Path | Outcome | Notice | Status message |
|---|---|---|---|
| Add dates | team schedules failed | `check-failed` | "Proposed date added" (as today) |
| Add dates | `ok`, a count was kept | `occupancy-kept` | "Proposed date added" (as today) |
| Re-check | `ok`, a count was kept | `occupancy-kept` | "Schedule check refreshed" |
| Re-check | failed, some date has clash data | `refresh-failed` | none |
| Re-check | failed, no date has clash data | `check-failed` | none |

"Failed" covers every error, transient or not: both fetched nothing, and the captain can only try again. `ClashCheckOutcome` therefore has three states: `ok`, `failed` and `not-checkable` (no team identities). Adding dates to a hand-entered match is `not-checkable` and shows no notice. The re-check rows apply to `outcome.state !== 'ok'`. (Adding dates reports non-transient errors by user decision after the UX review of the built pages, 2026-12-22.)

`withClashCheck` returns the updated Postponement together with its notice instead of the Postponement alone. "A count was kept" is a pure predicate next to `applyClashCheckResult`: the result has no occupancy and some date has a count.

Two small corrections fall out of this table and are intended:

- A failed re-check without earlier clash data today announces "Schedule check refreshed" and shows the stale notice. It now shows the notice only.
- A transient failure no longer saves anything on the re-check path (it only set the flag), so the handler returns the loaded Postponement unchanged and `runEditCommand` skips the save.

The opponent page's `refreshError` boolean becomes the same optional notice, narrowed to `'check-failed' | 'refresh-failed'` and chosen by the same re-check rows. It has no `occupancy-kept`: the page never shows Venue Occupancy. Today a failed first check shows nothing there.

### D5. Tooltip

- `oldestCheckTime(checkTimes): string | undefined` is a pure function in `src/lib/clashes.ts`: the earliest entry among the sources that have one, compared as `Temporal.Instant`.
- The Organizer's data builder asks for it, but only once `home` and `away` both have a time: with one team never fetched, the other team's time would claim a check that did not happen. The opponent's reads `checkTimes[opponentTeam(session)]`.
- `src/lib/clock.ts` owns the time zone, so it gets the conversion: an instant to the Swiss wall-clock ISO string (`YYYY-MM-DDTHH:mm`) that `datePartsLine` already formats on both pages.
- Both views put the sentence inside the existing `<span role="tooltip">`, after the present text, so `aria-describedby` covers it. The present text changes to name what the button fetches; the opponent page gets its own key, because its check fetches one team only.
- Both buttons get an `id` (`edit-refresh-clashes`, `opponent-refresh-clashes`), so htmx returns focus to them after the swap and the description with the new time is at hand. The data builders feed the first render and every partial alike.

### D6. Storage: schema version 3

- `PostponementSchema`: `clashDataStale` goes; `checkTimes` is an object of three `v.exactOptional(v.pipe(v.string(), v.isoTimestamp()))`. A malformed stored time fails the parse with the field path, like every other stored field.
- `CURRENT_SCHEMA_VERSION` becomes 3. `normalize()` adds `checkTimes` when the blob has none: `createdAt` for `home` and `away` when any Proposed Date has `clashes`, for `venueOccupancy` when any has `venueOccupancy`; nothing when `createdAt` is empty. The old `clashDataStale` key is dropped by the schema. `normalize()` stays idempotent on a current-shape row.
- No DDL changes. The migration is the existing migrate-once read path.

### D7. Order with `normalized-postponement-storage`

This change lands first, on the blob. That change's `design.md` is adjusted in this planning pass: `home_checked_at`, `away_checked_at` and `venue_occupancy_checked_at` (`TEXT`, nullable) replace `clash_data_stale`, and its risk line about schedule checks is rewritten. Its import still runs `migrateStoredData`, so a version-2 blob gets its Check Times on import.

### D8. Test seams

| Seam | Covers |
|---|---|
| `clashes.spec.ts` (pure) | Check Times set per function; keep rule; limit only on a fresh count; `oldestCheckTime`; the kept-count predicate |
| `session-store.spec.ts` | version-2 blob to version 3: the four default cases; a malformed time is refused |
| Handler specs (`edit-handlers.spec.ts`, `opponent-handlers.spec.ts`) with `fixedClock` and the mocked scraper | each row of the D4 table; Check Times after each path; nothing saved on a failed re-check |
| View specs (`proposed-dates-section.spec.tsx`, `opponent-page.spec.tsx`) | tooltip with and without a time, in the first render; the button's `id`; each notice |
| e2e, one test per captain page | after a re-check the button still has focus and its description has "Last checked" with the pinned test clock; the state is new, so each test carries one accessibility scan |

No new seam is needed: the clock, the scraper mock and the store are all in place.

### UI text

| Key | en | de | Page and state |
|---|---|---|---|
| `clash_check_last_checked` (new) | `Last checked: <%= it.time %>.` | `Zuletzt geprüft: <%= it.time %>.` | Organizer page and opponent page, in the "Refresh schedule check" tooltip, when a Check Time exists |
| `clash_check_refresh_tooltip` (text changed) | `Re-check both teams' schedules and the venue occupancy on click-tt.ch.` | `Spielpläne beider Teams und Belegung am Austragungsort auf click-tt.ch erneut prüfen.` | Organizer page, first sentence of the tooltip |
| `clash_check_refresh_own_tooltip` (new) | `Re-check your team's schedule on click-tt.ch.` | `Spielplan deines Teams auf click-tt.ch erneut prüfen.` | Opponent page, first sentence of the tooltip |
| `venue_occupancy_refresh_failed` (new) | `Couldn't refresh venue occupancy — the previous counts are kept.` | `Belegung am Austragungsort konnte nicht aktualisiert werden — die bisherigen Werte bleiben erhalten.` | Organizer page, alert under the list actions, once after a check that kept a count |
| `clash_check_failed` (renamed from `clash_data_stale`, text changed) | `Schedule check failed. Try again with "Refresh schedule check".` | `Spielplanprüfung fehlgeschlagen. Versuche es mit «Spielplanprüfung aktualisieren» noch einmal.` | Alert under the list actions: Organizer page, once after a failed check while adding dates or a failed re-check with no earlier clash data; opponent page, once after a failed re-check with no earlier clash data |

The texts were redlined in the UX plan review (2026-12-22) and accepted by the user. A notice claims only what is true on every path that shows it: a re-check saves nothing, and a count below the limit is not on screen. No exclamation mark, no filler, sentence case; German uses "du".

### Decisions without an ADR

- ADR-0035 covers the one decision that meets the bar: Check Times instead of the stale mark, the keep rule and the limit rule.
- Not ADR-worthy, easy to reverse: the tooltip as the place for the time, the absolute date format, the notice set, the field and key names, the schema-version mechanics.

### Assumptions

- The Check Time is taken when the fetch has returned, not when the request started.
- "Has data" for the default of existing rows means: at least one Proposed Date carries the field. A Postponement whose dates were all deleted gets no default.
- The tooltip sentence uses the page's existing one-line date format ("Tu December 22 2:05 PM 2026"), not a shorter one.

## Risks / Trade-offs

- [An existing Postponement shows its creation time although it was checked later] → the time is never newer than the truth, so it errs towards "re-check"; the first successful check replaces it.
- [After a reload nothing says that the last attempt failed] → accepted (ADR-0035); dates without data show "not checked" and the Check Time has not moved.
- [On a phone there is no hover, so the Check Time is out of reach] → accepted (user decision): the captain presses the button, which answers the question better than a date. The tooltip opens on `:focus-visible`, not `:focus-within`: the UX review (task 4.6) found that a tapped-open tooltip covered the calendar export.
- [A click-tt page with status 200 but no recognisable schedule reads as an empty schedule, so the check counts as successful and moves the Check Times] → older than this change; tracked in `.scratch/unreadable-click-tt-page/`.
- [Under `normalized-postponement-storage`, every successful check changes the `postponement` row and is refused when another change was saved during its fetch] → rare (the fetch takes about a second), one repeated click, and no worse than today, where every save has this exposure. Written into that change's risks as well.
- [`v.isoTimestamp()` rejects a stored `createdAt`-shaped value] → the store spec round-trips a time written by the handler path; if it fails, the field falls back to `v.string()` as `createdAt` uses.

## Migration Plan

1. Deploy. Each stored Postponement gets its `checkTimes` on its first read and is written back at schema version 3.
2. No operator step, no DDL.
3. Rollback: the previous release reads a version-3 blob without trouble, because `PostponementSchema` drops the unknown `checkTimes` key; the stale mark is simply absent. Check Times written meanwhile are lost on the next save by the old release.
