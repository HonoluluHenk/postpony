# schedule-check: one operation for the Schedule Check

Status: ready — decisions grilled with the maintainer on 2026-12-25 (architecture review of 2026-12-24, candidate 1)

## Problem Statement

A caller of a Schedule Check must sequence up to six calls and read the outcome itself. Three callers do so:

- the Organizer proposes dates: `withClashCheck` in `src/routes/edit/id/proposed-dates-post.ts`
- the Organizer's re-check: `src/routes/edit/id/refresh-clashes-post.ts`
- the Opponent Captain's re-check: `src/routes/opponent/refresh-clashes-post.ts`

Each knows which fetch function to call, how to tell "failed" from "nothing to check", when to call `keepsVenueOccupancy`, which apply or merge function follows, and which notice its page shows. The rules behind that are in the specs (`openspec/specs/clash-check`, `organizer-page`, `opponent-page`) and in ADR-0023, 0026, 0029 and 0035, but the code that encodes them is spread over `src/lib/clash-check.ts`, `src/lib/clashes.ts`, a JSX partial (`failedRecheckNotice`) and three handlers. Three rule changes on 2026-12-22 each edited four or five production files.

The sequencing has no spec of its own: `clash-check.spec.ts` has 25 lines, and the two handler specs test it through 77 references to scraper mocks.

## Solution

One operation in `src/lib/schedule-check.ts` runs a Schedule Check. It takes the Postponement, the reason for the check, the current time and a schedule source. It returns the updated Postponement and a report. The three callers shrink to one call each.

A pure refactor: every notice, message and stored value stays as it is today.

## Implementation Decisions

- **Name**: the module is the glossary's **Schedule Check** (`GLOSSARY.md`). `src/lib/clash-check.ts` becomes `src/lib/schedule-check.ts`. The OpenSpec capability keeps its name `clash-check`. The UI text "Refresh schedule check" stays.
- **Reason**: the check is told why it runs, one of three: the Organizer proposed these dates (with their ids), the Organizer's re-check, the Opponent Captain's re-check.
- **Report**: the notice to show, if any (`check-failed`, `refresh-failed`, `occupancy-kept`), and whether something was fetched. The pages say "Schedule check refreshed" only when something was fetched. The notice type moves from `src/routes/partials/check-notice.tsx` into the lib module; the alert itself stays in the partial.
- **Behaviour to keep**, by reason:

  | | Organizer proposed dates | Organizer's re-check | Opponent Captain's re-check |
  |---|---|---|---|
  | Fetches | both teams' schedules, the home club's schedule | the same | own team's schedule; the home club's when on the home side |
  | Success | Clashes and Venue Occupancy attached, Check Times set; the new dates that clash become non-votable (ADR-0023); a fetched count at or above its Venue Occupancy Limit makes a date non-votable (ADR-0029, ADR-0035) | the same, without the rule for new dates | own side's Clashes replaced, the other side's kept; that side's Check Time set; `votable` never changes (ADR-0026) |
  | A team schedule cannot be fetched | Postponement unchanged, notice `check-failed` | Postponement unchanged; notice `refresh-failed` when a Proposed Date has clash data, else `check-failed` | as the Organizer's re-check |
  | No team identity | Postponement unchanged, no notice | as a failed fetch | as a failed fetch |
  | Only the home club's schedule cannot be fetched | counts and that Check Time kept; notice `occupancy-kept` when a Proposed Date has a count | the same | counts and that Check Time kept, no notice |

- **Confirmed lock**: the operation refuses a Confirmed Postponement itself with `ConfirmedLockError`. The two re-check handlers drop their `requireChangesOpen`, and the "a Confirmed Postponement only gets the snapshot" branch of `applyClashCheckResult`, which no production caller reaches, is deleted.
- **Schedule source**: the operation takes its schedule source as an argument, with the real scraper as the default: a team's schedule by click-tt Team Identity, and the home club's Matches of a season. Handlers pass nothing; the spec passes a fake. Two adapters, so the seam is real. The raw click-tt `Match` rows still cross it.
- **Interface shrinks**: `applyClashCheckResult`, `keepsVenueOccupancy`, `mergeOwnSideClashes`, `withVenueOccupancy`, `computeClashesForSession`, `computeOwnSideCheck` and `failedRecheckNotice` become private to the Schedule Check. `computeClashes`, `computeVenueOccupancy`, `scheduleResult`, `isDateClashing`, `oldestCheckTime` and `canCheckVenueOccupancy` stay exported: they are pure and the views call them.
- **Callers**: with the captain command module of `.scratch/captain-command/` in place, each caller returns the check's result as its outcome.

## Testing Decisions

- A new `schedule-check.spec.ts` covers the table above through the operation, with a fake schedule source and no `vi.mock`.
- Replace, do not layer: the direct tests of the now private functions in `clashes.spec.ts` are rewritten against the operation. The pure functions that stay exported keep their specs.
- Each handler spec keeps one successful and one failed check per caller; the other scraper-mock cases move to the module's spec.
- No new e2e test: nothing a user sees changes. `clash-checks.e2e.ts` and the screenshot baselines pass unchanged.

## Documentation

- ADR-0026 names `computeOwnSideCheck` and `mergeOwnSideClashes`: add a dated "names changed" note. ADR-0023 names `computeClashes`, which stays. No new ADR.
- Update `docs/arc42/05-building-block-view.md` and `docs/arc42/06-runtime-view.md` in the same commit as the code.

## Out of Scope

- Injecting the schedule source app-wide like the store and the clock, and Matches with ISO starts instead of click-tt rows (candidate 7 of the review). The argument above is the upgrade path to it.
- Any change to what a captain sees or to what is stored.
