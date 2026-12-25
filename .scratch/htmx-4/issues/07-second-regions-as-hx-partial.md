# 07: Second page regions as `<hx-partial>`

Status: ready-for-agent

**What to build:** Every element that an answer sends for a second region of the page is wrapped in `<hx-partial>` instead of carrying `hx-swap-oob`. A user sees no difference: the header title, the page heads, the workflow instructions, the status announcement and the error container of a page partial update as before. Read `.scratch/htmx-4/spec.md` first: *Second page regions* under Implementation Decisions and *Read from the source* 5.

**Blocked by:** 01 (PostPony runs on htmx 4 as before)

- [ ] No template and no answer carries `hx-swap-oob` any more. Today the attribute is on the header title, the error container, the Organizer's page head, the Opponent Captain's page head, the workflow instructions and the status announcement.
- [ ] Each such element is wrapped in `<hx-partial>` that names its target. The swap stays `outerHTML`: the element in the page is replaced as before.
- [ ] One typed component writes the wrapper. No template writes the tag by hand.
- [ ] A full page contains no `<hx-partial>`: the wrapper is rendered only where the out-of-band attribute is rendered today.
- [ ] Thrown errors are not touched. They reach the error container through the response headers of `ERROR_RETARGET_HEADERS`.
- [ ] The header title and the workflow instructions follow a Status change, and status messages ("Votes saved", "Schedule check refreshed") are announced, as today.
- [ ] The existing e2e tests pass unchanged.
- [ ] Specs that name the out-of-band attribute in an answer follow the new markup. Most of them go through the announcement helper in the test utilities.
- [ ] Code comments no longer say "out of band" where the code now uses a partial.
- [ ] `npm run verify` passes; coverage stays at or above 95% for all metrics.

## Comments

- Decided by the maintainer on 2026-12-25, after the review of the spec against the htmx 4 guidance, which prefers `<hx-partial>` over `hx-swap-oob`.
- Not measured. The prototype of 2026-12-25 ran with `hx-swap-oob`. Read from the htmx 4.0.2 source: htmx rewrites `<hx-partial>` to a `<template>` before it parses the answer, finds it anywhere in the answer, takes it out of the main content and swaps it after the main swap. Target: `hx-target`, else the element with the partial's own id. Swap: `hx-swap`, else the default swap.
- The number is late because the ticket was added after tickets 02 to 06 existed. Order on the integration branch: 01, 07, 02, 03, 04.
