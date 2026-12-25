# 02: Vote form on htmx attributes, "Set all" applied by the server

Status: ready-for-agent

**What to build:** The vote form saves through htmx attributes instead of hand-written timers, guards and focus records. "Set all" becomes its own form, and the server applies its value to every listed date. A Participant sees today's behaviour with two differences: the vote options stay usable while a save runs, and "Set all" works without JavaScript. Read `.scratch/htmx-4/spec.md` first: *Vote form* under Implementation Decisions and the measured facts it rests on.

**Blocked by:** 01 (Core migration to htmx 4.0.2)

- [ ] An OpenSpec change adds one scenario to the join-page spec, requirement *Set all*: WHEN a Participant without JavaScript chooses "Set all: No", THEN every listed date is saved as "No" and shown so on the returned page. The change is archived when this ticket is done.
- [ ] The vote form carries `hx-trigger="change delay:400ms, submit"` and `hx-sync="this:replace"`. It keeps `hx-post`, `hx-target="#vote-region"`, `hx-swap="outerHTML"`, `autocomplete="off"` and the "Save votes" button inside `<noscript>`.
- [ ] Every vote option (radio) has a stable, unique `id`. After a save htmx puts focus back on the option used, without scrolling the page. No application code restores that focus.
- [ ] "Set all" is a separate `<form>` inside `#vote-region`, not inside the vote form. It posts to the same action with `hx-post`, `hx-target="#vote-region"` and `hx-swap="outerHTML"`. Its three buttons are submit buttons named `setAll` with the vote value; each has a stable `id`, its full accessible name ("Set all: Yes") and its tooltip as today.
- [ ] Server: when the vote POST carries `setAll`, every date of the team's poll gets that value and any `vote-*` field is ignored. The value is parsed into the closed vote type; an unknown value is refused with 400 through the existing validation path. A Confirmed Postponement answers as it does for a vote today.
- [ ] The POST with `setAll` answers an HTMX request with the vote region and a plain request with the full page, as the vote POST does.
- [ ] Deleted from `ui.js`: the debounce timer, the in-flight guard (`pendingForms`), the disabling of controls, `aria-busy` on the form, `rememberVoteFocus`, `restoreVoteFocus`, the `postpony-vote-focus` record in `sessionStorage`, the "Set all" click handler, and the vote form's own htmx listeners.
- [ ] Kept, as one small helper: on `pagehide` a choice that differs from the server's rendering (`checked !== defaultChecked`) is sent with `navigator.sendBeacon`; on `DOMContentLoaded` such a choice is submitted through the form. A `// ponytail:` comment says that htmx 4 offers no hook for a save still waiting in a trigger delay.
- [ ] A choice made while a save is running ends saved and shown: the newer request replaces the running one.
- [ ] Enter on a vote option never changes another date.
- [ ] Escape-dismissed tooltips stay dismissed on the option that keeps focus across a save, as today.
- [ ] Tests: the handler spec covers `setAll` for an HTMX and a plain request, the unknown value, and the Confirmed lock. One e2e test saves "Set all: No" without JavaScript (model: the two no-JS tests in `e2e-tests/join-voting.e2e.ts`). One e2e test covers a choice made during a delayed save. One e2e test covers Enter on a vote option. Specs of deleted code are deleted with it.
- [ ] The `ux-reviewer` agent has reviewed the vote view.
- [ ] `npm run verify` passes; coverage stays at or above 95% for all metrics.

## Comments

- Decisions grilled with the maintainer on 2026-12-25.
- Known and accepted: a replaced save may already have reached the server. The newer save can then lose the optimistic-lock race and show the "reload" message (409). It needs two choices within one network round trip after the 400 ms pause.
