# Proposal

## Why

A captain cannot see how old the Clash and Venue Occupancy data is: a schedule check from four weeks ago looks like one from today, although click-tt schedules change. The Postponement only remembers whether the last attempt failed (`clashDataStale`), which happened once in the last half year (measured 2026-12-22). And when only the home club's schedule cannot be fetched, the Organizer's check throws the previous Venue Occupancy counts away while the Opponent Captain's check keeps them, and neither says so.

## What Changes

- **A Postponement records a Check Time per source** (home team's schedule, away team's schedule, home club's schedule), set when that source is fetched successfully.
- **`clashDataStale` is removed.** A failed schedule check is reported once, in the response to the request that ran it. After a reload nothing says that an attempt failed; a date without data still shows "not checked".
- **The "Refresh schedule check" tooltip names the Check Time** on the Organizer page and the opponent page: the oldest one among the sources that page shows. The Organizer's tooltip has no time until both team schedules were fetched. No visible line, nothing on the vote page.
- **Each tooltip says what its button fetches**: both teams' schedules and Venue Occupancy on the Organizer page, the own team's schedule on the opponent page.
- **Every failed re-check says so**, on both captain pages, also without earlier clash data. Today the opponent page then shows nothing, and the Organizer can hear "Schedule check refreshed".
- **Focus stays on "Refresh schedule check"** after a re-check, so its description gives the new time.
- **A failed fetch of the home club's schedule keeps the previous Venue Occupancy counts**, on both captains' checks. Today the Organizer's check removes them.
- **A Venue Occupancy Limit makes a date non-votable only on a count that the current check fetched.** A kept count changes nothing.
- **The Organizer is told once when a count was kept**: "Couldn't refresh venue occupancy — the previous counts are kept."
- **Existing Postponements get their creation time** as the Check Time of every source they hold data from.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `clash-check`: Check Times; a failed fetch keeps data and Check Time; the limit acts only on a freshly fetched count; a failed check is reported once and not remembered; existing Postponements.
- `organizer-page`: the "Refresh schedule check" tooltip names the Check Time; the one-time notices after a failed or partly failed check.
- `opponent-page`: the re-check tooltip names the own team's schedule and its Check Time; a failed re-check without earlier clash data is reported; the scenario that names `clashDataStale` goes (the code never set it on this path).

## Non-goals

- **No retry of a failed fetch.** At one failure in half a year the manual re-check is the retry.
- **No automatic re-check** when a page opens, and **no warning above some age**. The app shows the Check Time and does nothing else with it.
- **No Check Time on the vote page.** Players cannot start a check.
- **No new text for "not checked".** The chip does not say why a date is unchecked, and the vote page still shows nothing for an unchecked Venue.
- **No Check Time per Proposed Date.** A full check recomputes every date; three times per Postponement are enough.
- **No change to what a schedule check fetches**, to the Clash window or to the Venue Occupancy count.

## Impact

**ADRs**

- **ADR-0035** (new, Proposed, already on `main`) records the decision.
- **ADR-0029** (Venue Occupancy Limit) is **amended, not contradicted**: the limit still acts on every successful organizer-side check, but only on a count that check fetched. Its consequence "when Venue Occupancy is unavailable, the date remains unchecked" now holds only for a date that never had a count.
- **ADR-0026** (opponent-triggered own-side refresh) is unchanged and is the reason for one Check Time per source.
- **ADR-0034** (request-scoped test clock): the Check Time is read from the request clock, so e2e tests pin it.
- **ADR-0033** (normalized storage, Proposed): its change `normalized-postponement-storage` is adjusted in the same planning pass: three time columns replace `clash_data_stale`. This change lands first, on today's storage.

**Code**

- `src/lib/models.ts`: `checkTimes` replaces `clashDataStale` on `Postponement`.
- `src/lib/clashes.ts`: `applyClashCheckResult`, `mergeOwnSideClashes` and `withVenueOccupancy` take the check's time; the keep rule and the limit rule.
- `src/lib/clash-check.ts`: the failure states of the check outcome are renamed (design D4); what the two check routines fetch stays.
- `src/public/assets/css/schedule.css`: the refresh tooltip's place and when it opens; the opponent page keeps its scroll position after an action.
- `src/lib/session-store.ts`: schema field, schema version 3, the default for existing rows in `normalize`.
- `src/lib/clock.ts`: one helper that turns a stored instant into the Swiss wall-clock time the pages format.
- `src/routes/edit/id/`: `proposed-dates-post.ts`, `refresh-clashes-post.ts`, `render-edit-partials.tsx`, `proposed-dates-section.tsx`.
- `src/routes/opponent/`: `refresh-clashes-post.ts`, `render-opponent.tsx`, `opponent.tsx`.
- `src/locales/en.json`, `src/locales/de.json`: three new texts, one key renamed with a new text, one tooltip text changed.

**Tests**: unit specs of the files above; one e2e journey for the tooltip on each captain page.

**Docs**: arc42 §5, §6, §8 and risk R7 in §11; the `.scratch/venue-occupancy-reliability` ticket is removed (this change replaces it).

**Dependencies and deploy shape**: none added, unchanged. Stored Postponements migrate on first read, as for every earlier shape change.
