# 03: The Organizer's six simple changes on the captain command module

Status: done

**What to build:** Six of the Organizer's seven changes run on the captain command module: show or hide a date, delete a date, confirm, reopen, add a Player, re-check. The Organizer sees no change. Read `.scratch/captain-command/spec.md` first; it holds every decision. Proposing dates stays on `runEditCommand` until ticket 04.

**Blocked by:** 02 (Captain command module, with the Opponent Captain's four changes on it)

- [x] The `organizerCaptain` role set-up is complete: the wording of the Confirmed lock and the page renderer join the password part of ticket 01.
- [x] The Organizer's renderer decides `statusChanged` and `dateOfferedChanged` from the Postponement as loaded and as saved. The workflow instructions are sent again only then, as today.
- [x] The six handlers run on the module. None returns a `Response` from its operation, redirects, or passes its outcome through a `let` variable.
- [x] Confirm of a date that is not eligible is a *changed* outcome with the unchanged Postponement and the "not accepted" message; nothing is saved. Confirm of a date with a Clash keeps its warning. The handler's own branch for a plain request is deleted.
- [x] Add Player with a missing or taken name is a *refused* outcome: the message at the field of the right team, the typed name kept, "Players" open, status 400. A Player added keeps "Players" open.
- [x] A failed re-check is a *changed* outcome with the unchanged Postponement and its notice; "Schedule check refreshed" shows only after a re-check that fetched something.
- [x] `runEditCommand` still serves proposing dates and is otherwise unchanged. The cases of its spec that run one of the six handlers are removed; the rest stays until ticket 04.
- [x] The Organizer's handler spec asserts the rendered page where it asserted a redirect for these six, and keeps one unknown-id and one wrong-password case for the role.
- [x] Every answer to an HTMX request has the status and the content it had before.
- [x] `npm run lint` and `npx vitest run` pass; coverage stays at or above 95% for all metrics. The e2e suite runs in ticket 04.

## Comments

- Split from the former single ticket "One captain command module for both captains" on 2026-12-25.
- No arc42 edit here: the sections name `runEditCommand`, which still exists. Ticket 04 rewrites the Organizer's parts.
- Done on 2026-12-25 in `a15b8aa5`.
