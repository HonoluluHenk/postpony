# Proposal

## Why

When a user follows a link or changes the sort order of the dates, and the connection is lost or no answer comes within 60 seconds, the page stays as it is and says nothing. After a failed sort the new order is selected above a list that still has the old one.

## What Changes

- A followed link or a new sort order that gets no answer shows an alert in the page's error area: "The page could not be loaded. Check your connection and try again." / "Die Seite konnte nicht geladen werden. Prüfe deine Verbindung und versuche es nochmals."
- After a failed sort the selected sort option is the order the list shows.
- The next page or sort order that loads removes the alert.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `ui-conventions`: a new requirement for a page or sort order without an answer.

## Non-goals

- The alert for a change that was not saved: it keeps its text.
- The place and the look of the error area.
- Links the browser follows itself, such as the calendar export.

## Impact

- **Code**: the page layout, the error container, the client script `ui.js`, both locale files.
- **Tests**: `ui.spec.js`, the layout spec, `interaction-timing.e2e.ts`.
- **ADRs**: ADR-0037 is updated and not contradicted.
- **Plan**: decided by the maintainer in `.scratch/htmx-4-follow-ups/issues/10-failed-link-says-nothing.md`; no `design.md` repeats it.
