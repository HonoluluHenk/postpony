# Tasks

## 1. "Set all" as its own form

Blocked by: none

- [x] 1.1 The vote POST applies `setAll` to the dates the form lists — verify: Vitest `unit` specs in `join-handlers.spec.ts` cover an HTMX and a plain request, an unlisted poll date, a listed date no longer in the poll, an unknown value and the Confirmed lock
- [x] 1.2 The vote view renders "Set all" as a form beside the vote form, and the client script no longer handles it — verify: Vitest specs in `vote-view.spec.tsx` and `ui.spec.js`
- [x] 1.3 e2e tests in `join-voting.e2e.ts`: "Set all: No" without JavaScript, Enter on a vote option, both orders of "Set all" and a single choice on a delayed answer; no new page state, so no new accessibility scan — verify: the tests pass, the two order tests repeatedly

## 2. Integration check

Blocked by: 1

- [x] 2.1 Run the full gate — verify: `npm run verify` is green and coverage is at least 95% for all metrics
