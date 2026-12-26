# Tasks

## 1. The status bar

Blocked by: none

- [x] 1.1 The vote page carries an empty status, and a save fills it without replacing it — verify: Vitest `unit` specs in `vote-view.spec.tsx` and `join-handlers.spec.ts`
- [x] 1.2 A save empties the status at its start, and the bar moves off the focused control — verify: Vitest `browser` specs in `ui.spec.js`
- [x] 1.3 e2e tests in `join-voting.e2e.ts`: the first save moves nothing on phone and desktop, every save changes the status, a Vote at the bottom edge at 320 px in German (with the accessibility scan of that state), the message without JavaScript — verify: the tests pass

## 2. Integration check

Blocked by: 1

- [x] 2.1 Run the gate of a ticket branch — verify: `npm run verify:fast` and the e2e files of the join page are green
