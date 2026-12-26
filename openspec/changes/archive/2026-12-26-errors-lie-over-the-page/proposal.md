# Proposal

## Why

An error message that comes while a page is in use pushes the content down. After a refused Vote the next tap then misses its vote option: always in WebKit, at the top of the page in Chromium too.

## What Changes

- An error that comes while the page is in use lies over the page and moves nothing.
- A press on it closes it, because it can cover the control to use again.
- An error the page arrives with, for example "not found", takes its own room as before.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `ui-conventions`: the requirement "Refused partial updates show their error" says that the alert moves nothing.

## Non-goals

- New texts, or a visible close button.
- Errors at a form field.

## Impact

- **Code**: the error container and its style, the page layout.
- **Tests**: `interaction-timing.e2e.ts`, `error-handling.e2e.ts`.
- **ADRs**: ADR-0037 (error answers) gets the reason; none is contradicted.
- **Plan**: decided by the maintainer in `.scratch/htmx-4-follow-ups/issues/06-webkit-tap-misses-after-refused-vote.md`; no `design.md` repeats it.
