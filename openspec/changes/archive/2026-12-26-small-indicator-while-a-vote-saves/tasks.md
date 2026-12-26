# Tasks

## 1. The indicator

Blocked by: none

- [x] 1.1 Both vote forms name the small indicator, which stands beside the status and is hidden from screen readers — verify: Vitest `unit` spec `vote-view.spec.tsx`
- [x] 1.2 The page spinner ignores these saves, also when a link is followed meanwhile, and the indicator moves off the focused control — verify: Vitest `browser` specs in `ui.spec.js`
- [x] 1.3 e2e tests in `join-voting.e2e.ts`: a slow save at 320, 390 and 1280 px, "Set all", reduced motion, a newer choice, every way a save fails, a link followed meanwhile — verify: the tests pass

## 2. Integration check

Blocked by: 1

- [x] 2.1 Run the gate of a ticket branch — verify: `npm run verify:fast` and the e2e files of the join page are green
