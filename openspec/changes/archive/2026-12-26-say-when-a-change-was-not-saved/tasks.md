# Tasks

## 1. The message

Blocked by: none

- [x] 1.1 Every page carries the text, and a change without an answer shows it — verify: Vitest specs in `main.spec.tsx` and `ui.spec.js`
- [x] 1.2 A successful vote save clears the error area, and choosing the option of a failed save again saves it — verify: Vitest specs in `join-vote-post.spec.ts` and `ui.spec.js`
- [x] 1.3 e2e tests in `interaction-timing.e2e.ts`: a lost connection and a timeout during a Vote, a lost connection on the Organizer page (with the accessibility scan of each state) — verify: the tests pass

## 2. Integration check

Blocked by: 1

- [x] 2.1 Run the gate of a ticket branch — verify: `npm run verify:fast` and the touched e2e files are green
