# 02: Captain command module, with the Opponent Captain's four changes on it

Status: done

**What to build:** The captain command module exists, and the Opponent Captain's four changes run on it: add or remove a Player, switch a date's Opponent Votable, mark a date Accepted, re-check. Each operation returns its outcome together with the Postponement. The Opponent Captain sees no change. Read `.scratch/captain-command/spec.md` first; it holds every decision. This ticket is the tracer bullet: it builds the whole module and proves both outcomes on the smaller of the two roles.

**Blocked by:** 01 (One guard opens a Postponement as a captain)

- [x] One command module lives in the captain folder. It opens the Postponement through the guard, runs one operation, saves, and renders through the role's renderer. It never redirects.
- [x] An operation returns a *changed* or a *refused* outcome, a closed type. The module is generic in the role's view extras.
- [x] *changed*: the module saves the Postponement when it is not the very one that was loaded, against the loaded version, then renders it with the message and the extras. An unchanged Postponement is rendered and not saved.
- [x] *refused*: nothing is saved; the loaded Postponement is rendered with the extras, status 400.
- [x] The module rewords `ConfirmedLockError` into a 409 in the role's wording. Every other error passes through unchanged.
- [x] The `opponentCaptain` role set-up is complete: the wording of the Confirmed lock and the page renderer join the password part of ticket 01. The renderer answers an HTMX request with the partial and a plain request with the full page.
- [x] The four opponent handlers run on the module. None returns a `Response` from its operation, redirects, or passes its outcome through a `let` variable.
- [x] Add Player with a missing or taken name is a *refused* outcome: the message at the field, the typed name kept, status 400.
- [x] The removal of a Player who is not on the Opponent Captain's team and a failed re-check are *changed* outcomes with the unchanged Postponement. Each renders as today: the failed re-check with its notice and without "Schedule check refreshed".
- [x] `runOpponentCommand` and its spec are deleted.
- [x] The captain folder's spec covers the module with a spec-only role (its own parameter name, wordings and a renderer whose output shows what it was given) and no `vi.mock`: every case the spec's *Module spec* list names.
- [x] The opponent handler spec asserts the rendered page where it asserted a redirect, and keeps one unknown-id and one wrong-password case for the role.
- [x] Every answer to an HTMX request has the status and the content it had before.
- [x] ADR-0026 has a dated "names changed" note for "the opponent command pipeline". The opponent's parts of arc42 sections 05 and 06 name the new module.
- [x] `npm run lint` and `npx vitest run` pass; coverage stays at or above 95% for all metrics. The e2e suite runs in ticket 04.

## Comments

- Split from the former single ticket "One captain command module for both captains" on 2026-12-25.
- `runEditCommand` is not touched here. The Organizer's changes move in tickets 03 and 04.
- Done on 2026-12-25 in `40277d28`.
