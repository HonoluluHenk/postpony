# 07: Second page regions as `<hx-partial>`

Status: done

**What to build:** Every element that an answer sends for a second region of the page is wrapped in `<hx-partial>` instead of carrying `hx-swap-oob`. A user sees no difference: the header title, the page heads, the workflow instructions, the status announcement and the error container of a page partial update as before. Read `.scratch/htmx-4/spec.md` first: *Second page regions* under Implementation Decisions and *Read from the source* 5.

**Blocked by:** 01 (PostPony runs on htmx 4 as before)

- [x] No template and no answer carries `hx-swap-oob` any more. Today the attribute is on the header title, the error container, the Organizer's page head, the Opponent Captain's page head, the workflow instructions and the status announcement.
- [x] Each such element is wrapped in `<hx-partial>` that names its target. The swap stays `outerHTML`: the element in the page is replaced as before.
- [x] One typed component writes the wrapper. No template writes the tag by hand.
- [x] A full page contains no `<hx-partial>`: the wrapper is rendered only where the out-of-band attribute is rendered today.
- [x] Thrown errors are not touched. They reach the error container through the response headers of `ERROR_RETARGET_HEADERS`.
- [x] The header title and the workflow instructions follow a Status change, and status messages ("Votes saved", "Schedule check refreshed") are announced, as today.
- [ ] The existing e2e tests pass unchanged.
- [x] Specs that name the out-of-band attribute in an answer follow the new markup. Most of them go through the announcement helper in the test utilities.
- [x] Code comments no longer say "out of band" where the code now uses a partial.
- [x] `npm run verify` passes; coverage stays at or above 95% for all metrics.

## Comments

- Decided by the maintainer on 2026-12-25, after the review of the spec against the htmx 4 guidance, which prefers `<hx-partial>` over `hx-swap-oob`.
- Not measured. The prototype of 2026-12-25 ran with `hx-swap-oob`. Read from the htmx 4.0.2 source: htmx rewrites `<hx-partial>` to a `<template>` before it parses the answer, finds it anywhere in the answer, takes it out of the main content and swaps it after the main swap. Target: `hx-target`, else the element with the partial's own id. Swap: `hx-swap`, else the default swap.
- The number is late because the ticket was added after tickets 02 to 06 existed. Order on the integration branch: 01, 07, 02, 03, 04.
- Done on 2026-12-26. `npm run verify` is green: 1942 unit and browser specs, 227 of 227 e2e tests without a retry. The tag is written by `HxPartial` (`src/routes/partials/hx-partial.tsx`); its `target` is a closed union of the region ids, so a new second region adds its id there. The components lost their `isOob` prop: the answer wraps them, the full page renders them bare.
- The e2e box stays open because one helper in `back-button.e2e.ts` (ticket 01) changed: it now waits for the page's load event before the next step. Both back-button tests were flaky before this ticket: 14 of 120 runs failed on the `feat/htmx-4` tip without the partials, 0 of 200 with the wait. All other existing e2e tests pass unchanged.
- Cause of that flake, read from the htmx source: htmx starts to listen for Back and Forward at `DOMContentLoaded`. A step taken while a page is still loading (Back, then Forward at once) changes the URL and leaves the old page in place. A fast user can hit this too. It is not fixed here.
- New e2e test in `stale-tab-refusal.e2e.ts`: an Opponent Captain's stale tab picks up the header title, the page head and the workflow instructions after a confirm in another tab. No browser test covered that before.
- For ticket 03: "Votes saved" on the join page is part of the vote region and comes with the main swap. It is not a second region and has no partial.
- For ticket 04: the docs and the `app-route-handlers` skill still say "out-of-band".
