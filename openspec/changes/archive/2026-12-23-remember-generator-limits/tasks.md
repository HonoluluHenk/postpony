# Tasks

## 1. Remember the Venue Occupancy Limits

Blocked by: none

- [x] 1.1 Save the limits: on submit, `initGeneratorMemory` in `src/public/assets/js/ui.js` stores each chosen `venueOccupancyLimit[]` under `limits` by row index, whether or not the row has a time (design decisions 1 and 2); update the JSDoc shapes — verify: Vitest `browser` specs in `src/public/assets/js/ui.spec.js` cover a limit with a time, a limit without a time, "No limit" replacing a stored limit, and limits kept when every time is cleared
- [x] 1.2 Prefill the limits: `prefillGeneratorForm` sets a row's stored limit when the row shows "No limit" and offers that option (design decision 3) — verify: Vitest `browser` specs in `ui.spec.js` cover a prefilled limit, an echoed limit left alone, an entry without `limits`, a malformed `limits`, and a stored limit that is no option, with the times still prefilled in the last three
- [x] 1.3 Extend the e2e test "remembers the slate across reload, …" in `e2e-tests/proposed-date-generator.e2e.ts`: set a limit on Saturday (with a time) and on a weekday without a time, then check both through `generateVenueLimitSelects` after the reload, the Locale switch and the votable-toggle swap; no new page state, so no new accessibility scan — verify: the test passes in the e2e run of 2.1
- [x] 1.4 Name the limits in the generator memory descriptions of `docs/arc42/01-introduction.md` and `docs/arc42/05-building-block-view.md` — verify: both list weekday times, limits and Venue, and `npx prettier --check docs/arc42` is green

## 2. Integration check

Blocked by: 1

- [x] 2.1 Run the full gate once on the integration branch — verify: `npm run verify` is green and coverage is at least 95% for all metrics
