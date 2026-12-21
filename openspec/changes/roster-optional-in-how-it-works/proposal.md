# Proposal

## Why

"How it works" on the opponent page opens with "Check your roster: add or remove players", which reads as a required first step. It is not one: a Player whose name is missing enters it on the join page and is added to the team ("New name" in join-page). Captains who believe they must type in the whole roster first may give up or delay sharing the invitation link. The organizer steps say nothing about it either, so the Organizer has the same doubt about their own team.

## What Changes

- Opponent page, "How it works" step 1: reworded to say that maintaining the roster is optional, because Players can add themselves via the invitation link; the roster section stays the place to add or remove Players in advance. Step stays first; still four steps.
- Organizer page, "How it works" step 2 ("Invite your team"): adds that Players missing from the list add themselves when they open the link. Still five steps.
- Both locales (en.json, de.json) change; fr-CH and it-CH reuse English (ADR-0016).

## Non-goals

- No change to the join page, the roster section, or how a new name is added.
- No change to the number, order, or open/closed behavior of the steps.
- No change to the confirmed note or the sort tip.
- No new step on the organizer page about the roster or the "Players" section.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `opponent-page`: new requirement "Roster step is optional on the opponent page": the roster step states it is optional and that Players can add themselves.
- `organizer-page`: new requirement "Invite step says Players add themselves": the invite-your-team step states that Players missing from the list add themselves.

## Impact

- `src/locales/en.json`, `src/locales/de.json`: `workflow_opponent_step1`, `workflow_organizer_step2`.
- No code path changes: `OrganizerWorkflowInstructions` and the opponent page's step list read the same keys.
- Screenshot baselines that show "How it works" open (organizer Draft desktop/phone) change and need regenerating.
- ADRs: ADR-0016 (locale fallback) applies unchanged; ADR-0013 (participant identity) unaffected. Contradicts none.
