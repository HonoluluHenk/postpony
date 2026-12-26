# Proposal

## Why

The vote options stay usable while a Vote saves, but the page looks locked: the loading spinner fades it, and its card covers two labels at 390 px.

## What Changes

- While a Vote or "Set all" saves, the vote page shows "Saving…" with a small turning circle in the bar at the bottom of the screen. "Votes saved" then takes its place.
- The page is not faded, and the indicator does not cover the vote option in use.
- Links followed from the vote page, and every other page, keep the present spinner.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `join-page`: a new requirement for what shows while a Vote saves.

## Non-goals

- The message for a save that fails (`.scratch/htmx-4-follow-ups/issues/04-failed-save-shows-no-error.md`).
- The spinner of other pages and actions.

## Impact

- **Code**: the vote view, the client script `ui.js`, the scheduling stylesheet, one new UI text ("Saving…" / "Wird gespeichert…").
- **Tests**: the vote view spec, `ui.spec.js`, `join-voting.e2e.ts`.
- **ADRs**: builds on ADR-0037 (vote form) and contradicts none.
- **Plan**: decided by the maintainer in `.scratch/htmx-4-follow-ups/issues/09-smaller-spinner-on-the-vote-page.md`; no `design.md` repeats it.
