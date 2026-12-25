# schedule-check: one operation for the Schedule Check

Status: ready-for-agent

Decisions grilled with the maintainer on 2026-12-25 (architecture review of 2026-12-24, candidate 1).

## Problem Statement

A Schedule Check runs for three reasons: the Organizer proposes dates, the Organizer re-checks, the Opponent Captain re-checks. Each of the three request handlers must sequence up to six calls and read the outcome itself. Each knows which fetch function to call, how to tell "failed" from "nothing to check", when Venue Occupancy counts are kept, which apply or merge function follows, and which notice its page shows.

The rules are written down (the OpenSpec capabilities `clash-check`, `organizer-page` and `opponent-page`; ADR-0023, 0026, 0029 and 0035), but the code that encodes them is spread over two lib modules, a JSX partial and three handlers. Three rule changes on 2026-12-22 each edited four or five production files.

The sequencing has no spec of its own. The handler specs test it indirectly, through mocks of the scraper module.

## Solution

One operation runs a Schedule Check. It takes the Postponement, the reason for the check, the clock and a schedule source. It returns the updated Postponement and a report. The three handlers shrink to one call each.

This is a pure refactor: every notice, message and stored value stays as it is today.

## User Stories

Stories 1 to 20 describe behaviour that exists today and must survive. Stories 21 to 28 are what the refactor adds.

1. As an Organizer, I want the dates I propose checked against both teams' schedules, so that I see Clashes at once.
2. As an Organizer, I want a newly proposed date with a Clash to become non-votable, so that nobody votes on a bad date by default.
3. As an Organizer, I want that rule to apply only to the dates I just proposed, so that a Clash found later does not undo my votable choices.
4. As an Organizer, I want a date to become non-votable when its freshly fetched Venue Occupancy reaches its Venue Occupancy Limit, so that a full hall is not put to the vote.
5. As an Organizer, I want a kept count to close no date, so that old data does not undo my choice.
6. As an Organizer, I want a lower count never to reopen a date, so that a date I closed stays closed.
7. As an Organizer, I want my proposed dates saved when click-tt is down, so that an outage does not cost me my input.
8. As an Organizer, I want to be told when the check of my proposed dates failed, so that I know they are not checked.
9. As an Organizer, I want to re-check all three sources on demand, so that I decide on current schedules.
10. As an Organizer, I want a failed re-check to keep the earlier results and say so, so that I do not take old data for new.
11. As an Organizer, I want a failed re-check without earlier results to say only that it failed, so that the page does not promise results it does not have.
12. As an Organizer, I want fresh Clashes even when only the home club's schedule cannot be fetched, so that one failing source does not cost me the other two.
13. As an Organizer, I want to be told when Venue Occupancy counts come from an earlier check, so that I can judge them.
14. As an Organizer of a hand-entered Match without team identities, I want to propose dates without a failure notice, so that I am not warned about a check that cannot run.
15. As an Opponent Captain, I want to re-check my own team's schedule, so that I need not ask the Organizer.
16. As an Opponent Captain on the home side, I want my re-check to update Venue Occupancy too, so that I see whether our hall is free.
17. As an Opponent Captain, I want my re-check to leave the other team's Clashes and every `votable` switch alone, so that I cannot change the Organizer's decisions by accident.
18. As a captain, I want "Schedule check refreshed" shown only when something was fetched, so that the message is true.
19. As a captain, I want each Check Time to move only when its source was fetched, so that it tells me how old the data is.
20. As a captain with a stale tab, I want a re-check of a Confirmed Postponement refused, so that a confirmed date does not change under the players.
21. As a developer, I want one call per reason, so that a handler cannot get the sequence wrong.
22. As a developer, I want the operation to choose the notice, so that a notice rule changes in one place.
23. As a developer, I want the reason to be a closed type, so that a fourth reason is a compile error until it is handled.
24. As a developer, I want the operation to enforce the Confirmed lock, so that no caller can forget it.
25. As a developer, I want to pass a fake schedule source, so that I can test every outcome without module mocks.
26. As a developer, I want the whole behaviour table covered by one spec file, so that I can read the rules in one place.
27. As a developer, I want the module named after the glossary's Schedule Check, so that code and domain language agree.
28. As a maintainer, I want failed fetches logged with the same fields as today, so that I can still diagnose click-tt outages.

## Implementation Decisions

- **Name**: the clash-check lib module is renamed to schedule-check, after the glossary's **Schedule Check**. The OpenSpec capability keeps its name `clash-check`. The UI text "Refresh schedule check" stays.
- **Reason**: the check is told why it runs, one of three: the Organizer proposed these dates (with their ids), the Organizer's re-check, the Opponent Captain's re-check.
- **Report**: the notice to show, if any (`check-failed`, `refresh-failed`, `occupancy-kept`), and whether something was fetched. The handlers show the "refreshed" message only when something was fetched. The notice type moves from the check-notice partial into the lib module; the alert itself stays in the partial.
- **Behaviour to keep**, by reason:

  | | Organizer proposed dates | Organizer's re-check | Opponent Captain's re-check |
  |---|---|---|---|
  | Fetches | both teams' schedules, the home club's schedule | the same | own team's schedule; the home club's when on the home side |
  | Success | Clashes and Venue Occupancy attached, Check Times set; the new dates that clash become non-votable (ADR-0023); a fetched count at or above its Venue Occupancy Limit makes a date non-votable (ADR-0029, ADR-0035) | the same, without the rule for new dates | own side's Clashes replaced, the other side's kept; Venue Occupancy replaced when fetched; Check Times of the fetched sources set; `votable` never changes (ADR-0026) |
  | A team schedule cannot be fetched | Postponement unchanged, notice `check-failed` | Postponement unchanged; notice `refresh-failed` when a Proposed Date has clash data, else `check-failed` | as the Organizer's re-check |
  | No team identity | Postponement unchanged, no notice | as a failed fetch | as a failed fetch |
  | Only the home club's schedule is missing | counts and that Check Time kept; notice `occupancy-kept` when a Proposed Date has a count | the same | counts and that Check Time kept, no notice |

  - "No team identity" means either team's for the Organizer's two reasons, and the own team's for the Opponent Captain.
  - "The home club's schedule is missing" covers a failed fetch and one that cannot run because the home club or the season is unknown. Today's code treats both alike.
- **Check Time**: the operation takes the clock, not an instant, and reads it once, after the fetches succeeded. That is what the handlers do today. An instant taken by the caller before the fetch would date the data too early by the length of the fetch.
- **Confirmed lock**: the operation refuses a Confirmed Postponement itself with `ConfirmedLockError`, before it fetches anything. The two re-check handlers drop their `requireChangesOpen`. The "a Confirmed Postponement only gets the snapshot" branch of `applyClashCheckResult`, which no production caller reaches, is deleted. Proposing dates keeps its own earlier refusal and its wording.
- **Schedule source**: the operation takes its schedule source as an argument, with the real scraper as the default: a team's schedule by click-tt Team Identity, and the home club's Matches of a season. Handlers pass nothing; the spec passes a fake. Two adapters, so the seam is real. The raw click-tt `Match` rows still cross it.
- **Interface shrinks**: `applyClashCheckResult`, `keepsVenueOccupancy`, `mergeOwnSideClashes`, `withVenueOccupancy`, `computeClashesForSession`, `computeOwnSideCheck` and `failedRecheckNotice` become private to the Schedule Check. `computeClashes`, `computeVenueOccupancy`, `scheduleResult`, `isDateClashing`, `oldestCheckTime` and `canCheckVenueOccupancy` stay exported: they are pure, and the views or other modules call them.
- **Callers**: with the captain command module of the `captain-command` spec in place, each caller returns the check's result as its outcome.
- **Docs, in the same commit as the code**: ADR-0026 names `computeOwnSideCheck`, `mergeOwnSideClashes` and the old module, so it gets a dated "names changed" note. ADR-0023 names `computeClashes`, which stays. arc42 sections 05 and 06 and `CODING_STANDARDS.md` name the new module. No new ADR.

## Testing Decisions

- A good test here states a Postponement, a reason and what click-tt answers, and asserts the returned Postponement and report. It never asserts which private function ran.
- **One seam**: the schedule source argument. A new spec for the schedule-check module covers every cell of the table through the operation, with a fake schedule source, a fixed clock and no `vi.mock`.
- Replace, do not layer: the direct tests of the now private functions in the clashes spec are rewritten against the operation. The pure functions that stay exported keep their specs.
- Each handler spec keeps one successful and one failed check per caller; the other scraper-mock cases move to the module's spec.
- No new e2e test: nothing a user sees changes. The clash-checks e2e suite and the screenshot baselines pass unchanged.
- Prior art: the fixture builders, `fixedClock`, and the existing `applyClashCheckResult` and `mergeOwnSideClashes` cases, whose data can be reused.

## Out of Scope

- Injecting the schedule source app-wide like the store and the clock, and Matches with ISO starts instead of click-tt rows (candidate 7 of the review). The argument above is the upgrade path to it.
- Any change to what a captain sees or to what is stored.
- The validation and early exits of the propose-dates handler (candidate 3 of the review).

## Further Notes

- Blocked by the `captain-command` ticket, which gives the three callers a way to return an outcome.
- The work is one ticket: `issues/01-one-schedule-check-operation.md`.
