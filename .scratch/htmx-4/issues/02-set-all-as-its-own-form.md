# 02: "Set all" as its own form, applied by the server

Status: ready-for-agent

**What to build:** A Participant sets every listed date with one "Set all" button, with and without JavaScript. The server applies the value; no script checks the options any more. Enter on a vote option can never trigger "Set all". The auto-save of a single vote option keeps its hand-written code here; ticket 03 replaces it. Read `.scratch/htmx-4/spec.md` first: *"Set all"* under Implementation Decisions and *Measured facts* 4.

**Blocked by:** 01 (PostPony runs on htmx 4 as before)

- [ ] An OpenSpec change adds one scenario to the join-page spec, requirement *Set all*: WHEN a Participant without JavaScript chooses "Set all: No", THEN every listed date is saved as "No" and shown so on the returned page. The change is archived when this ticket is done.
- [ ] "Set all" is a separate form beside the vote form, inside the region a save replaces, not inside the vote form. It posts to the vote endpoint and replaces the same region as a vote save.
- [ ] Its three buttons are submit buttons that carry the vote value under the name `setAll`. Each has a stable id, its full accessible name ("Set all: Yes") and its tooltip as today.
- [ ] Server: when the vote POST carries `setAll`, every date of the team's poll gets that value and any single-date field in the same request is ignored. The value is parsed into the closed vote type; an unknown value is refused with 400 through the existing validation path. A Confirmed Postponement answers as it does for a Vote today.
- [ ] The POST with `setAll` answers an HTMX request with the vote region and a plain request with the full page, as the vote POST does.
- [ ] After "Set all", every date shows the value, "Votes saved" is announced, and focus is on the button used.
- [ ] The "Set all" click handler in the client script is deleted. The auto-save of a single vote option works as before.
- [ ] Enter on a vote option changes no other date.
- [ ] The vote view looks as before: the screenshot baselines pass unchanged, and the three buttons fit on one line at 390 px in English and German.
- [ ] Tests: the handler spec covers `setAll` for an HTMX and a plain request, the unknown value and the Confirmed lock. One e2e test saves "Set all: No" without JavaScript (model: the two no-JS tests among the join voting tests). One e2e test covers Enter on a vote option.
- [ ] The `ux-reviewer` agent has reviewed the vote view.
- [ ] `npm run verify` passes; coverage stays at or above 95% for all metrics.

## Comments

- Decisions grilled with the maintainer on 2026-12-25.
- Split from the former ticket "Vote form on htmx attributes" on 2026-12-25.
- Measured on 2026-12-25 in Chromium, Firefox and WebKit: with "Set all" as submit buttons inside the vote form, Enter on a vote option submits through the form's first submit button and overwrites every date. A named submit button's value arrives in the request (`setAll=No`).
