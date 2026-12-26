# Proposal

## Why

"Votes saved" appears above the vote options. The first one after a page load moves the options down by 40 px, so a second tap can hit the wrong place. A Participant who votes on a later date of a long list does not see the message at all.

## What Changes

- "Votes saved" shows in a small bar at the bottom of the screen. It stays in view while the Participant scrolls, and goes away after a few seconds.
- The message moves nothing on the page and does not cover the control in use.
- A screen reader announces every save, the second and later ones included.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `join-page`: the requirement "Votes save at once" says where the message shows and what it must not do.

## Non-goals

- The message for a save that fails (`.scratch/htmx-4-follow-ups/issues/04-failed-save-shows-no-error.md`).
- The loading indicator during a save (`.scratch/htmx-4-follow-ups/issues/09-smaller-spinner-on-the-vote-page.md`).
- The announcements of other pages, and any change to UI text.

## Impact

- **Code**: the vote view and its answer to a save, the client script `ui.js`, the scheduling stylesheet.
- **Tests**: the join handler and view specs, `ui.spec.js`, `join-voting.e2e.ts`.
- **ADRs**: builds on ADR-0037 (second page regions) and contradicts none.
- **Plan**: decided by the maintainer in `.scratch/htmx-4-follow-ups/issues/08-votes-saved-moves-the-options.md`; no `design.md` repeats it.
