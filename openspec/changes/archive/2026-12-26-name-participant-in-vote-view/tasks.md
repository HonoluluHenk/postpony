# Tasks

## 1. The heading names the Participant, Switch Participant beside it

Blocked by: none

- [x] 1.1 The heading takes the Participant's stored name, Switch Participant follows it before the vote region — verify: Vitest `unit` specs in `vote-view.spec.tsx` cover both languages, the order, the HTMX answer, the view without dates, a name with markup and `$`, and the Confirmed view
- [x] 1.2 Heading and control share a line where both fit; a long name wraps or breaks — verify: e2e tests in `join-voting.e2e.ts` at 390 px in English and German, and at 1280 px
- [x] 1.3 The join journeys name the Participant (picked, entered in another letter case, after a save, after a switch, stored on the device, without JavaScript) — verify: e2e tests in `join-voting.e2e.ts`; no new page state, so no new accessibility scan

## 2. Integration check

Blocked by: 1

- [x] 2.1 Run the gate — verify: `npm run verify:fast` is green, coverage is at least 95% for all metrics, and the changed e2e spec files pass
- [ ] 2.2 Run the full gate once on the integration branch; the change is complete only when it is green — verify: `npm run verify` (lint → test → build → e2e) is green and coverage is at least 95% for all metrics
