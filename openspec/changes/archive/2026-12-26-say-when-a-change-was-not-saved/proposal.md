# Proposal

## Why

When the connection is lost during a change, or no answer comes within 60 seconds, the page says nothing. It looks as if the change was saved. On the vote page a Participant believes that the Vote is in.

## What Changes

- A change that gets no answer shows an alert in the page's error area: "Your change was not saved. Check your connection and try again." / "Deine Änderung wurde nicht gespeichert. Prüfe deine Verbindung und versuche es nochmals."
- After a failed Vote save the option stays selected, and choosing it again saves it.
- The next successful change removes the alert, on the vote page too.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `ui-conventions`: a new requirement for a change without an answer.

## Non-goals

- A message for a link or a new sort order that gets no answer: neither is a change.
- The place and the look of the error area.

## Impact

- **Code**: the page layout, the error container, the vote answer, the client script `ui.js`, both locale files.
- **Tests**: `ui.spec.js`, the layout and vote handler specs, `interaction-timing.e2e.ts`, `join-voting.e2e.ts`.
- **ADRs**: ADR-0037 is updated and not contradicted.
- **Plan**: decided by the maintainer in `.scratch/htmx-4-follow-ups/issues/04-failed-save-shows-no-error.md`; no `design.md` repeats it.
