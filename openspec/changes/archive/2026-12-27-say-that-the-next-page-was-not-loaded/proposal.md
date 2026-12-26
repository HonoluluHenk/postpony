# Proposal

## Why

When "Select" in the create wizard gets no answer, the page says "Your change was not saved". The user only chose a Match and waits for the next page.

## What Changes

- A form whose answer is the next page shows "The page could not be loaded. …", as a followed link does.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `ui-conventions`: the requirement "A page or sort order without an answer says that it could not be loaded" covers such a form.

## Non-goals

- New texts, and the message of any other form or button. "Refresh schedule check" keeps its message.

## Impact

- **Code**: `initNoAnswerMessage` in `ui.js`.
- **Tests**: `ui.spec.js`, `interaction-timing.e2e.ts`.
- **ADRs**: ADR-0037 (a request that gets no answer); none is contradicted.
- **Plan**: `.scratch/htmx-4-follow-ups/issues/15-failed-match-choice-says-not-saved.md`; no `design.md` repeats it.
