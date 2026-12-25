# Proposal

## Why

"Set all" does nothing for a Participant without JavaScript: the buttons are shown, but only the page's script gives them an effect. Such a Participant has to pick an option on every date.

## What Changes

- "Set all" works without JavaScript: it sets every listed date to the chosen value and returns the page with the saved Votes.
- With JavaScript nothing changes for the Participant.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `join-page`: the requirement "Set all" gains the scenario without JavaScript.

## Non-goals

- Any change to UI text or to the look of the vote view.
- The save of a single vote option.
- A Vote on a date that was not on the Participant's page.

## Impact

- **Code**: the vote view and the vote POST of the join routes, and the vote form's client script.
- **Tests**: the join handler and view specs, `ui.spec.js`, `join-voting.e2e.ts`.
- **ADRs**: builds on ADR-0028 (optimistic locking) and contradicts none. The ADR for the htmx 4 migration (`.scratch/htmx-4/issues/04-*.md`) records the decision.
- **Plan**: decided in `.scratch/htmx-4/spec.md`, section *"Set all"*; no `design.md` repeats it.
