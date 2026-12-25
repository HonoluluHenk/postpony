# schedule-check: one operation for the Schedule Check

Status: ready-for-agent

Decisions grilled with the maintainer on 2026-12-25 (architecture review of 2026-12-24, candidate 1). Checked against the code on 2026-12-25: every cell of the behaviour table below is what the three handlers do today.

## Problem Statement

A Schedule Check runs for three reasons: the Organizer proposes dates, the Organizer re-checks, the Opponent Captain re-checks. Each of the three request handlers must sequence up to six calls and read the outcome itself. Each knows which fetch function to call, how to tell "failed" from "nothing to check", when Venue Occupancy counts are kept, which apply or merge function follows, and which notice its page shows.

The rules are written down (the OpenSpec capabilities `clash-check`, `organizer-page` and `opponent-page`; ADR-0023, 0026, 0029 and 0035), but the code that encodes them is spread over two lib modules, a JSX partial and three handlers. Three rule changes on 2026-12-22 each edited four or five production files.

The sequencing has no spec of its own. The handler specs test it indirectly, through mocks of the scraper module.

## Solution

One operation runs a Schedule Check. It takes the Postponement, the reason for the check, the clock and a schedule source. It returns the Postponement and a report. The three handlers shrink to one call each.

This is a pure refactor: every notice, message, stored value, log line and request to click-tt stays as it is today.

## User Stories

Stories 1 to 29 describe behaviour that exists today and must survive. Stories 30 to 40 are what the refactor adds.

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
15. As an Organizer, I want a check that breaks for any reason, not only a Scrape Failure, reported as failed, so that I never take an unchecked date for a clear one.
16. As an Opponent Captain, I want to re-check my own team's schedule, so that I need not ask the Organizer.
17. As an Opponent Captain on the home side, I want my re-check to update Venue Occupancy too, so that I see whether our hall is free.
18. As an Opponent Captain on the home side, I want fresh Clashes of my team even when the home club's schedule cannot be fetched, so that the hall data does not cost me my own check.
19. As an Opponent Captain on the away side, I want my re-check to leave Venue Occupancy and its Check Time alone, so that I do not replace hall data I cannot fetch.
20. As an Opponent Captain, I want my re-check to leave the other team's Clashes alone, so that the Organizer's side keeps what it had.
21. As an Opponent Captain, I want my re-check never to change a `votable` switch, not even at a Venue Occupancy Limit, so that I cannot change the Organizer's decisions by accident.
22. As an Opponent Captain, I want a failed re-check to keep the earlier results and say so, and to say only that it failed when there are none, so that I read the page as the Organizer reads theirs.
23. As a captain, I want "Schedule check refreshed" shown only when something was fetched, so that the message is true.
24. As a captain, I want each Check Time to move only when its source was fetched, so that it tells me how old the data is.
25. As a captain, I want a Check Time to be the moment after the fetch, so that it does not date the data too early.
26. As a captain, I want a notice shown only in the answer to the check that caused it, so that a reload does not repeat an old failure.
27. As a captain, I want a check that fetched nothing to save nothing, so that a failed check leaves the Postponement as it was.
28. As a captain with a stale tab, I want a re-check of a Confirmed Postponement refused, so that a confirmed date does not change under the players.
29. As the maintainer, I want a check to send click-tt the same requests as today, so that the refactor adds no load on click-tt.
30. As a developer, I want one call per reason, so that a handler cannot get the sequence wrong.
31. As a developer, I want the operation to choose the notice, so that a notice rule changes in one place.
32. As a developer, I want the reason to be a closed type, so that a fourth reason is a compile error until it is handled.
33. As a developer, I want the report's type to rule out the pairs that cannot happen, such as "nothing fetched" with "counts kept", so that a handler cannot show them.
34. As a developer, I want the operation to enforce the Confirmed lock, so that no caller can forget it.
35. As a developer, I want to pass a fake schedule source, so that I can test every outcome without module mocks.
36. As a developer, I want the whole behaviour table covered by one spec file, so that I can read the rules in one place.
37. As a developer, I want the clashes module to hold only calculations, so that I know where a rule about a Postponement lives.
38. As a developer, I want the module named after the glossary's Schedule Check, so that code and domain language agree.
39. As a maintainer, I want failed fetches logged with the same operation names and fields as today, so that I can still diagnose click-tt outages.
40. As a maintainer, I want the docs that name the old functions updated in the same commit, so that they do not point at code that is gone.

## Implementation Decisions

- **Name**: the clash-check lib module is renamed to schedule-check, after the glossary's **Schedule Check**. The OpenSpec capability keeps its name `clash-check`. The UI text "Refresh schedule check" stays.
- **Where the code comes from**: today's pieces sit in three modules. The two fetching functions are in the clash-check module. The four functions that apply a result to a Postponement (`applyClashCheckResult`, `keepsVenueOccupancy`, `mergeOwnSideClashes`, `withVenueOccupancy`) are in the clashes module. The notice type and `failedRecheckNotice` are in the check-notice partial. All of them move into the schedule-check module. The clashes module keeps the calculations.
- **Reason**: the check is told why it runs, one of three: the Organizer proposed these dates (with their ids), the Organizer's re-check, the Opponent Captain's re-check. The operation works out the Opponent Captain's side itself, from the Postponement.
- **Report**: whether something was fetched, and the notice to show, if any (`check-failed`, `refresh-failed`, `occupancy-kept`).
  - The two belong together, as one discriminated union: a check that fetched has no notice or `occupancy-kept`; a check that fetched nothing has `check-failed`, `refresh-failed` or, for a hand-entered Match when dates are proposed, none.
  - The handlers show the "refreshed" message only when something was fetched. Proposing dates keeps its own message, whatever the report says.
  - The notice type moves from the check-notice partial into the lib module; the alert itself stays in the partial.
  - The narrower type `FailedRecheckNotice` goes. The opponent page takes the shared notice type; the operation never hands it `occupancy-kept`.
- **Unchanged means the same value**: a check that fetched nothing returns the very Postponement it was given. The captain command module saves only a Postponement that differs from the loaded one, so such a check writes nothing, as today.
- **Behaviour to keep**, by reason:

  | | Organizer proposed dates | Organizer's re-check | Opponent Captain's re-check |
  |---|---|---|---|
  | Fetches | both teams' schedules and the home club's schedule, at the same time | the same | own team's schedule; after it, the home club's when on the home side |
  | Success | Clashes and Venue Occupancy attached, Check Times set; the new dates that clash become non-votable (ADR-0023); a fetched count at or above its Venue Occupancy Limit makes a date non-votable (ADR-0029, ADR-0035) | the same, without the rule for new dates | own side's Clashes replaced, the other side's kept; Venue Occupancy replaced when fetched; Check Times of the fetched sources set; `votable` never changes (ADR-0026) |
  | A team schedule cannot be fetched | Postponement unchanged, notice `check-failed` | Postponement unchanged; notice `refresh-failed` when a Proposed Date has clash data, else `check-failed` | as the Organizer's re-check |
  | No team identity | Postponement unchanged, no notice | as a failed fetch | as a failed fetch |
  | Only the home club's schedule is missing | counts and that Check Time kept; notice `occupancy-kept` when a Proposed Date has a count | the same | counts and that Check Time kept, no notice |

  - "No team identity" means either team's for the Organizer's two reasons, and the own team's for the Opponent Captain. Nothing is fetched then.
  - "Cannot be fetched" covers every error the schedule source raises, a Scrape Failure or not. The operation catches it, logs it and reports it; it never throws it on.
  - "The home club's schedule is missing" covers a failed fetch and one that cannot run because the home club or the season is unknown. Today's code treats both alike.
  - On the home side, the Opponent Captain's re-check asks for the home club's schedule only after the own team's schedule arrived. A failed team fetch sends no second request.
- **Check Time**: the operation takes the clock, not an instant, and reads it once, after the fetches succeeded. Every source fetched in one check gets that one instant. That is what the handlers do today. An instant taken by the caller before the fetch would date the data too early by the length of the fetch.
- **Confirmed lock**: the operation refuses a Confirmed Postponement itself with `ConfirmedLockError`, before it fetches anything. The two re-check handlers drop their `requireChangesOpen`. The "a Confirmed Postponement only gets the snapshot" branch of `applyClashCheckResult`, which no production caller reaches, is deleted. Proposing dates keeps its own earlier refusal and its wording; it accepts only Draft and Voting, so the operation's lock never fires there.
- **Schedule source**: the operation takes its schedule source as an argument, with the real scraper as the default. The source answers two questions: a team's schedule by click-tt Team Identity, and the home club's home Matches of a season. Handlers pass nothing; the spec passes a fake. Two adapters, so the seam is real. The raw click-tt `Match` rows still cross it. Working out the season from the championship stays inside the operation.
- **Logging**: the operation logs each failed fetch as today, through `logScrapeFailure`: the operation names "Clash check", "Own-side re-check" and "Venue occupancy scrape"; the Postponement's id, the club id, the starts of the Proposed Dates and the Team Identities asked for; no secrets.
- **Interface shrinks**: `applyClashCheckResult`, `keepsVenueOccupancy`, `mergeOwnSideClashes`, `withVenueOccupancy`, `computeClashesForSession`, `computeOwnSideCheck` and `failedRecheckNotice` become private to the Schedule Check, and so do the result types only they use. `computeClashes`, `computeVenueOccupancy`, `scheduleResult`, `isDateClashing`, `oldestCheckTime` and `canCheckVenueOccupancy` stay exported: they are pure, and the views or other modules call them.
- **Callers**: with the captain command module of the `captain-command` spec in place, each caller returns the check's Postponement as a *changed* outcome, with the notice as a view extra.
- **Docs, in the same commit as the code**: ADR-0026 names `computeOwnSideCheck`, `mergeOwnSideClashes` and the old module, so it gets a dated "names changed" note. ADR-0023 names `computeClashes`, which stays. arc42 section 05 lists both lib modules and what each holds, section 06 describes the two re-checks with the old function names, and `CODING_STANDARDS.md` names the old module in its logging rule: all three name the new module. No new ADR.

## Testing Decisions

- A good test here states a Postponement, a reason and what click-tt answers, and asserts the returned Postponement and report. It never asserts which private function ran.
- **One seam**: the schedule source argument. The spec of the schedule-check module covers every cell of the table through the operation, with a fake schedule source, a fixed clock and no `vi.mock`. The module's spec exists already, with the `canCheckVenueOccupancy` cases only; it is renamed with the module and keeps them.
- What the fake was asked is behaviour at the seam, so the spec may assert it: nothing for a Confirmed Postponement, nothing without a team identity, no home club request after a failed team fetch.
- "Unchanged" is asserted as identity: the returned Postponement is the one passed in.
- One case per log line asserts the operation name and fields through a spy on the logger, as the scrape-errors spec does.
- Replace, do not layer: the direct tests of the now private functions in the clashes spec are rewritten against the operation. The pure functions that stay exported keep their specs.
- Each handler spec keeps one successful and one failed check per caller; the other scraper-mock cases move to the module's spec. Those kept cases still mock the scraper module, because a handler passes no schedule source.
- No new e2e test: nothing a user sees changes. The clash-checks e2e suite and the screenshot baselines pass unchanged.
- Prior art: the fixture builders, `fixedClock`, and the existing `applyClashCheckResult` and `mergeOwnSideClashes` cases, whose data can be reused.

## Out of Scope

- Injecting the schedule source app-wide like the store and the clock, and Matches with ISO starts instead of click-tt rows (candidate 7 of the review). The argument above is the upgrade path to it.
- Any change to what a captain sees, to what is stored, to what is logged or to what click-tt is asked.
- The validation and early exits of the propose-dates handler (candidate 3 of the review).
- A notice for the Opponent Captain when Venue Occupancy counts are kept. Today there is none.

## Further Notes

- Blocked by the last `captain-command` ticket (04), which gives the three callers a way to return an outcome. That module does not exist yet.
- Both changes edit ADR-0026, arc42 sections 05 and 06 and `CODING_STANDARDS.md`. This one comes second and builds on the first one's wording.
- The work is two tickets, one per code path: `issues/01-schedule-check-operation-for-the-organizer.md` (the full check), then `issues/02-opponent-captains-re-check.md` (the own-side check).
