# 02: "Set all" as its own form, applied by the server

Status: ready-for-agent

**What to build:** A Participant sets every listed date with one "Set all" button, with and without JavaScript. The server applies the value; no script checks the options any more. Enter on a vote option can never trigger "Set all". The auto-save of a single vote option keeps its hand-written code here; ticket 03 replaces it. Read `.scratch/htmx-4/spec.md` first: *"Set all"* under Implementation Decisions, *Measured facts* 4 and *Read from the source* 2 and 4.

**Blocked by:** 07 (Second page regions as `<hx-partial>`)

- [ ] An OpenSpec change adds one scenario to the join-page spec, requirement *Set all*: WHEN a Participant without JavaScript chooses "Set all: No", THEN every listed date is saved as "No" and shown so on the returned page. The change is archived when this ticket is done.
- [ ] "Set all" is a separate form beside the vote form, inside the region a save replaces, not inside the vote form. It posts to the vote endpoint and replaces the same region as a vote save.
- [ ] Its three buttons are submit buttons that carry the vote value under the name `setAll`. Each has a stable id, its full accessible name ("Set all: Yes") and its tooltip as today.
- [ ] The form names the dates the page lists in hidden fields.
- [ ] Server: when the vote POST carries `setAll`, each listed date that is still in the team's poll gets that value. A poll date the form did not list keeps its state. Any single-date vote value in the same request is ignored.
- [ ] The value is parsed into the closed vote type. An unknown value is dropped, as an unknown single Vote is today: no Vote changes and the POST answers like any vote POST. No 400, no new UI text.
- [ ] A Confirmed Postponement answers as it does for a Vote today.
- [ ] The POST with `setAll` answers an HTMX request with the vote region and a plain request with the full page, as the vote POST does.
- [ ] After "Set all", every date shows the value, "Votes saved" is announced, and focus is on the button used.
- [ ] The "Set all" click handler in the client script is deleted. The auto-save of a single vote option works as before.
- [ ] Enter on a vote option changes no other date.
- [ ] The two forms do not overtake each other: "Set all" on a delayed answer followed by a single choice, and a single choice on a delayed answer followed by "Set all", both end with the screen showing what a reload shows. First candidate from the spec: each form disables the other form's controls while its own request runs (`hx-disable`). The tests decide what stays.
- [ ] The vote view looks as before: the screenshot baselines pass unchanged, and the three buttons fit on one line at 390 px in English and German.
- [ ] Tests: the handler spec covers `setAll` for an HTMX and a plain request, a poll date the form did not list, a listed date that is no longer in the poll, the unknown value (no Vote changes) and the Confirmed lock. One e2e test saves "Set all: No" without JavaScript (model: the two no-JS tests among the join voting tests). One e2e test covers Enter on a vote option. Two e2e tests cover the two orders of "Set all" and a single choice on a delayed answer.
- [ ] The `ux-reviewer` agent has reviewed the vote view.
- [ ] `npm run verify` passes; coverage stays at or above 95% for all metrics.

## Comments

- Decisions grilled with the maintainer on 2026-12-25.
- Split from the former ticket "Vote form on htmx attributes" on 2026-12-25.
- Measured on 2026-12-25 in Chromium, Firefox and WebKit: with "Set all" as submit buttons inside the vote form, Enter on a vote option submits through the form's first submit button and overwrites every date. A named submit button's value arrives in the request (`setAll=No`).
- Decided by the maintainer on 2026-12-25, after the review: "Set all" covers the listed dates only, and an unknown value is dropped without a 400.
- Review of 2026-12-25: the race between the two forms is read from the htmx 4.0.2 source, not measured. Today the disabled controls prevent it.
