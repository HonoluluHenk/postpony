# 02: "Set all" as its own form, applied by the server

Status: done

**What to build:** A Participant sets every listed date with one "Set all" button, with and without JavaScript. The server applies the value; no script checks the options any more. Enter on a vote option can never trigger "Set all". The auto-save of a single vote option keeps its hand-written code here; ticket 03 replaces it. Read `.scratch/htmx-4/spec.md` first: *"Set all"* under Implementation Decisions, *Measured facts* 4 and *Read from the source* 2 and 4.

**Blocked by:** 07 (Second page regions as `<hx-partial>`)

- [x] An OpenSpec change adds one scenario to the join-page spec, requirement *Set all*: WHEN a Participant without JavaScript chooses "Set all: No", THEN every listed date is saved as "No" and shown so on the returned page. The change is archived when this ticket is done.
- [x] "Set all" is a separate form beside the vote form, inside the region a save replaces, not inside the vote form. It posts to the vote endpoint and replaces the same region as a vote save.
- [x] Its three buttons are submit buttons that carry the vote value under the name `setAll`. Each has a stable id, its full accessible name ("Set all: Yes") and its tooltip as today.
- [x] The form names the dates the page lists in hidden fields.
- [x] Server: when the vote POST carries `setAll`, each listed date that is still in the team's poll gets that value. A poll date the form did not list keeps its state. Any single-date vote value in the same request is ignored.
- [x] The value is parsed into the closed vote type. An unknown value is dropped, as an unknown single Vote is today: no Vote changes and the POST answers like any vote POST. No 400, no new UI text.
- [x] A Confirmed Postponement answers as it does for a Vote today.
- [x] The POST with `setAll` answers an HTMX request with the vote region and a plain request with the full page, as the vote POST does.
- [x] After "Set all", every date shows the value, "Votes saved" is announced, and focus is on the button used.
- [x] The "Set all" click handler in the client script is deleted. The auto-save of a single vote option works as before.
- [x] Enter on a vote option changes no other date.
- [x] The two forms do not overtake each other: "Set all" on a delayed answer followed by a single choice, and a single choice on a delayed answer followed by "Set all", both end with the screen showing what a reload shows. First candidate from the spec: each form disables the other form's controls while its own request runs (`hx-disable`). The tests decide what stays.
- [x] The vote view looks as before: the screenshot baselines pass unchanged, and the three buttons fit on one line at 390 px in English and German.
- [x] Tests: the handler spec covers `setAll` for an HTMX and a plain request, a poll date the form did not list, a listed date that is no longer in the poll, the unknown value (no Vote changes) and the Confirmed lock. One e2e test saves "Set all: No" without JavaScript (model: the two no-JS tests among the join voting tests). One e2e test covers Enter on a vote option. Two e2e tests cover the two orders of "Set all" and a single choice on a delayed answer.
- [x] The `ux-reviewer` agent has reviewed the vote view.
- [x] `npm run verify` passes; coverage stays at or above 95% for all metrics.

## Comments

- Decisions grilled with the maintainer on 2026-12-25.
- Split from the former ticket "Vote form on htmx attributes" on 2026-12-25.
- Measured on 2026-12-25 in Chromium, Firefox and WebKit: with "Set all" as submit buttons inside the vote form, Enter on a vote option submits through the form's first submit button and overwrites every date. A named submit button's value arrives in the request (`setAll=No`).
- Decided by the maintainer on 2026-12-25, after the review: "Set all" covers the listed dates only, and an unknown value is dropped without a 400.
- Review of 2026-12-25: the race between the two forms is read from the htmx 4.0.2 source, not measured. Today the disabled controls prevent it.
- Done on 2026-12-26. `npm run verify` is green: 233 of 233 e2e tests without a retry. The OpenSpec change is archived as `2026-12-26-set-all-without-javascript`.
- **The guard between the two forms** is the first candidate, `hx-disable`: the "Set all" form has `hx-disable="#vote-form input"`, the vote form `hx-disable="#set-all-form button"`. Without it both race tests are red: both requests reach the server, the first answer replaces the region, and the second answer is not swapped. With it they passed in every one of 45 repeated runs. The tests delay every save answer by one second and click with `force`, so the click also lands on a locked control and does nothing there.
- "Set all" also has `hx-sync="this:replace"`, which the ticket did not ask for. With the default (`queue first`) a second "Set all" during the first one is saved but not shown. A third e2e test covers it, red without the attribute.
- Both forms sit in one wrapper `<div>`, so the sticky bar keeps its range, and the "Set all" form is `display: contents`. Positions and full-page screenshots at 390 and 1280 px, English and German, are identical to before.
- `#vote-region` now has `overflow-anchor: none`. The UX review found that Chromium jumped to the end of the page after "Set all" on a scrolled page. An e2e test covers it, red without the rule. Keep the rule in ticket 03: there the vote options keep focus during a save too.
- For ticket 03: a choice still waiting when "Set all" is sent is dropped by a listener on `htmx:before:request` in `initVoteForm`. With `hx-trigger="change delay:400ms"` that listener goes, and the choice is sent without values during the "Set all" save (spec, *"Set all"*). It changes no Vote, but if the server handles it first, its answer shows the dates from before "Set all", and the "Set all" answer is not swapped. This is read from the code, not measured: ticket 03 needs a test for "choice, then Set all within 400 ms" whose first answer is the slower one.
- For ticket 03: the same listener drops an old focus record (`forgetVoteFocus`). It goes with the record.
- UX review of 2026-12-26, findings that existed before and are not fixed here. For ticket 03: after an arrow key and Enter within 400 ms the spinner stays until the next save; Enter on a vote option loses focus after the save, because the options have no id. Without a ticket: a save that fails on the network shows no error and leaves an earlier "Votes saved" on the page; without JavaScript "Save votes" starts 8 px to the right of the date cards.
