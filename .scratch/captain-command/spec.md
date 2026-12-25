# captain-command: one command module for both captains

Status: ready-for-agent

Decisions grilled with the maintainer on 2026-12-25 (architecture review of 2026-12-24, candidate 2).

## Problem Statement

Each captain changes a Postponement through POST requests: the Organizer through seven, the Opponent Captain through four. Every one of them does the same steps: load the Postponement, answer 404 when there is none, check the Captain Password, run one rule operation, reword the Confirmed lock, save when something changed, answer.

These steps are written twice, in `runEditCommand` and `runOpponentCommand`. The two differ in four values: which Captain Password they check, two wordings and the page they render. The two guards that check a Captain Password are copies in the same way.

Neither copy can carry an operation's outcome. An operation returns a Postponement or a raw `Response`, so five handlers pass their message and their view extras out through seven `let` variables. The propose-dates handler uses the `Response` escape hatch thirteen times.

Both copies carry a redirect branch for plain (non-HTMX) requests, with `redirectTo`, `alwaysRender` and three spellings of the redirect URL. No page can send such a request: every captain form and button posts through `hx-post` only.

"Load the Postponement, 404, check the Captain Password" is written five times: in both command modules, both page GETs and the Opponent Captain's iCal Export.

## Solution

One captain command module, set up per captain role. An operation returns its outcome together with the Postponement. Every captain POST answers with the rendered page. One guard opens a Postponement as a captain.

A captain sees no change. One thing changes on the wire: five refusals of the propose-dates form answer 400 instead of 200 (see Implementation Decisions, *Status of a refusal*).

## User Stories

Stories 1 to 27 describe behaviour that exists today and must survive. Stories 28 to 42 are what the refactor adds.

1. As an Organizer, I want each change I make (propose dates, show or hide a date, delete a date, confirm, reopen, add a Player, re-check) answered with the updated page, so that I see the result without a page load.
2. As an Opponent Captain, I want each change I make (add or remove a Player, switch a date's Opponent Votable, mark a date Accepted, re-check) answered with the updated view, so that I see the result without a page load.
3. As a captain, I want one polite announcement per action, so that my screen reader tells me what happened exactly once.
4. As a captain, I want a link with an unknown Postponement id answered with "not found" (404), so that I know the link is wrong.
5. As an Organizer, I want my page and every action on it to require the organizerCaptain password, so that nobody else can change my Postponement.
6. As an Opponent Captain, I want my page, every action on it and my iCal Export to require the opponentCaptain password, so that only I manage my team.
7. As a captain, I want a missing or wrong Captain Password refused (403) with a message that names my kind of password, so that I know which link I need.
8. As a captain, I want my Captain Password taken from the page I am on when an action's own URL carries none, so that every control on my page works.
9. As a captain, I want the password in the action's URL to win over the one of the page, so that a link I was given decides, not a stale tab.
10. As a captain, I want an action that changes nothing to save nothing, so that I do not cause a conflict for the other captain.
11. As a captain, I want my change saved against the version I loaded, so that I never overwrite the other captain's change without notice (ADR-0028).
12. As a captain with a stale tab, I want a change to a Confirmed Postponement refused (409) in my page's own wording, so that a confirmed date does not change under the Players.
13. As a captain, I want a refusal (403, 404, 409) shown in the error area of my page, so that I do not lose the page I was working on.
14. As an Organizer, I want a confirm of a date that cannot be confirmed answered with "not accepted" and nothing saved, so that I am not told a false "confirmed".
15. As an Organizer, I want a confirm of a date with a Clash to warn me, so that I know what I confirmed.
16. As an Organizer, I want an add-player form with a missing or taken name to show the message at its field and keep what I typed, with "Players" still open, so that I can correct the name.
17. As an Opponent Captain, I want my add-player form to do the same, so that I can correct the name.
18. As an Opponent Captain, I want a removal of a Player who is not on my team to change nothing, so that I cannot alter the Organizer's roster.
19. As an Organizer, I want a refused propose-dates form to show the message at its field, keep what I entered and leave "Add dates" open, so that I can correct it and go on.
20. As an Organizer, I want "Add dates" to stay open after dates were added, with the number added and the Schedule Check's notice, so that I can go on proposing.
21. As an Organizer, I want the workflow instructions sent again only when the Status changed or when the first date was offered or the last one withdrawn, so that a block I collapsed does not pop open.
22. As a captain, I want a failed re-check to save nothing and show its notice, and "Schedule check refreshed" only after a re-check that fetched something, so that the page tells the truth.
23. As a captain, I want my sort order kept in the answer to an action, so that the dates do not jump.
24. As an Opponent Captain, I want my iCal Export to exist only once Confirmed and to refuse like my page (unknown id 404, wrong password 403), so that the file holds the result and nobody else gets it.
25. As an Organizer, I want my iCal Export to keep working without a password, so that a calendar subscription does not break (ticket 42).
26. As a Player, I want my join page to keep asking for my team's Player Password only, so that a captain's refactor does not touch my access.
27. As a captain whose request reaches the server without HTMX, I want the full page as the answer, so that I still see the result.
28. As a developer, I want one command module for both captains, so that a fix to the steps lands once.
29. As a developer, I want a captain role to be one typed set-up, so that a forgotten part is a compile error.
30. As a developer, I want the roles named `organizerCaptain` and `opponentCaptain`, so that the code uses the glossary's names of the Captain Passwords.
31. As a developer, I want an operation to return its message and its view extras with the Postponement, so that no handler needs a `let` variable to pass them out.
32. As a developer, I want a *refused* outcome, so that no handler builds a `Response` itself.
33. As a developer, I want the outcome to be a closed type, so that a third kind of outcome is a compile error until the module handles it.
34. As a developer, I want each role's view extras typed against its own page, so that I cannot hand the Organizer's extras to the Opponent Captain's view.
35. As a developer, I want every captain POST to render, so that no redirect branch and no redirect URL is left to keep right.
36. As a developer, I want one guard that opens a Postponement as a captain, so that "load, 404, Captain Password" is written once.
37. As a developer, I want that guard to serve the page GETs and the Opponent Captain's iCal Export too, so that a page and its actions cannot disagree on who gets in.
38. As a developer, I want the module's rules covered by one spec with a spec-only role, so that I can read them without either page.
39. As a developer, I want each handler to read as "parse the request, call one rule, return the outcome", so that I can review it at a glance.
40. As a developer who builds the Schedule Check operation, I want a caller to return the check's Postponement and notice as its outcome, so that the three callers shrink to one call each.
41. As a maintainer, I want every refused form answered with 400, so that the status tells a refusal from a saved change.
42. As a maintainer, I want the arc42 sections and ADR-0026 to name the new module, so that the docs lead to code that exists.

## Implementation Decisions

- **Home**: a new `captain` folder under the routes, beside the edit and opponent features, holds the command module and the guard. It cannot live in the lib: it needs `App`, and the lib imports no route code.
- **Role**: the two roles are named after the glossary's Captain Passwords, `organizerCaptain` and `opponentCaptain`. Each feature keeps its own role set-up: which Captain Password it checks (the request parameter and the stored hash), the wording of a wrong password, the wording of the Confirmed lock, and the page renderer. Two adapters, so the seam is real.
- **View extras**: the module is generic in a role's view extras, so a handler's extras are checked against its own page's props.
- **Renderer**: a role's renderer receives the Postponement as loaded and as saved, the message and the view extras. The Organizer's renderer decides `statusChanged` and `dateOfferedChanged` from the two Postponements. A renderer answers an HTMX request with the partial and a plain request with the full page, as both renderers do today.
- **Outcome**: an operation returns one of two outcomes.
  - *changed*: the new Postponement, plus an optional message and optional view extras. The module saves it when it is not the very Postponement that was loaded, against the loaded version, and then renders it.
  - *refused*: the field errors and the form echo, as view extras. Nothing is saved. The module renders the loaded Postponement with them, status 400.
  - An operation builds its message and its extras from the Postponement it returns. The `Derived` helper, the `Response` escape hatch and the seven `let` variables go.
  - A *changed* outcome may carry the unchanged Postponement. `confirmDate` on a date that is not eligible does so, with the "not accepted" message; so does a failed re-check, with its notice, and the removal of a Player who is not on the Opponent Captain's team. Each renders as today.
- **Status of a refusal**: every *refused* outcome answers 400. Eight of the thirteen early exits of the propose-dates handler and both add-player refusals do so today. Five exits of the weekly generator answer 200 today and move to 400: no time filled in, From before the first day of the Planning Window, To not after From, To after the last day, and nothing new generated. The page does not change, see Further Notes.
- **Every POST renders**: the redirect branch, `redirectTo`, `alwaysRender` and the handlers' own redirects after a failed validation are deleted. So is the branch of the confirm handler that renders by itself for a plain request.
- **Guard**: one "open this Postponement as this captain": load, 404, Captain Password. It hands back the Postponement and the loaded version that a save needs. It serves the command module, both page GETs and the Opponent Captain's iCal Export. It replaces `requireOrganizerCaptain`, `requireOpponentCaptain` and the two "password from the request" functions.
- **Captain Password of a request**: one reader, told the role's parameter name. The request's own query parameter wins; without one, the page URL that HTMX forwards is read; an unreadable page URL counts as no password. The renderers that put the password into the page's URLs use the same reader.
- **Order**: load, 404, Captain Password (403), the operation. A request with a wrong password never reaches an operation or its validation.
- **Confirmed lock**: the module keeps rewording `ConfirmedLockError` per role into a 409. Every other error an operation throws passes through unchanged: "date creation closed" and "Planning Window ended" stay 409 with their own wording.
- **Add-player validation**: the two schemas in the add-player handlers stay as they are. Revisit only when a third caller appears.
- **Propose dates**: its early exits and their order stay (candidate 3 of the review is out of scope). Each returns a *refused* outcome instead of rendering or redirecting itself. Every propose-dates answer keeps "Add dates" open.
- **Docs, in the same commit as the code**:
  - ADR-0026 names "the opponent command pipeline": it gets a dated "names changed" note. No new ADR; the refactor is easy to reverse.
  - arc42 sections 05 and 06 name both command modules, and 06, 08 and 11 name the old guards: they name the new module and the guard.
  - `CODING_STANDARDS.md`, "Package by feature", sends code shared by two features to the lib. It gets one sentence for route code that needs `App`: such code lives in a shared route folder, as the partials, the layouts and now the captain folder do.

## Testing Decisions

- A good test here sends a request and asserts what comes back and what is stored: the status, the rendered text, the saved Postponement, the number of saves. It never asserts which private function ran.
- **Two seams, both existing kinds**: the module's interface, and the handler functions. No new e2e test.
- **Module spec**: one new spec at the captain command module's interface, with a small spec-only role (its own parameter name, wordings and a renderer whose output shows what it was given), on the shared `App` fake with its in-memory SQLite store. No `vi.mock`. It covers:
  - an unknown id (404); a missing and a wrong Captain Password (403, the role's wording); the password from the request, from the page URL, and the request winning;
  - a *changed* outcome: saved once against the loaded version, the renderer given both Postponements, the message and the extras;
  - a *changed* outcome with the unchanged Postponement: no save, still rendered;
  - a *refused* outcome: no save, status 400, the loaded Postponement rendered with the extras;
  - `ConfirmedLockError` reworded to the role's 409; another error passing through;
  - a plain request rendered, not redirected;
  - the guard used on its own, as a GET handler uses it.
- **Replace, do not layer**: the two old command specs are deleted. Their per-handler table (unknown id, wrong password, saves once, redirects) is not rebuilt per handler: the handler specs keep one unknown-id and one wrong-password case per real role, and their "saves and announces" cases per handler. The password-reader and guard cases of the two old guard specs move into the module spec; the cases of the two URL builders that append a Captain Password stay.
- **Handler specs**, per real role: every assertion on a redirect becomes "answers with the rendered page"; the five generator refusals assert 400. The page GET specs and the Opponent Captain's iCal Export spec keep their 404 and 403 cases, now through the guard.
- **e2e**: the existing suite and the screenshot baselines pass unchanged. No e2e test reads the status of a captain POST.
- Coverage stays at or above 95% for all metrics.
- Prior art: the two old command specs (their cases translate one to one), the shared `App` fake, the fixture builders, and the one precomputed password hash that the handler specs share.

## Out of Scope

- Captain pages that work without JavaScript (forms with `action`). A feature of its own.
- One shared add-player operation.
- The validation and the early exits of the propose-dates handler (candidate 3 of the review), beyond what each exit returns.
- The Schedule Check (the `schedule-check` spec), which builds on this change.
- The Organizer's iCal Export, which needs no password (ticket 42), and the join pages, whose guard is the team plus its Player Password.
- The two URL builders that append a Captain Password to a link. The views call them; they stay where they are.
- Any change to what a captain sees or to what is stored.

## Further Notes

- **Why 400 costs nothing on the client**: the vendored htmx (1.9.12) swaps only 2xx and 3xx answers by itself. The app has one global listener that also swaps an error answer with a body. Every thrown 403, 404 and 409 and today's ten 400 refusals already depend on it. Five more 400 answers need no new client code, and a 200 would not let the listener go.
- A plain POST is answered with the full page at the POST's own URL, not with a redirect. No page sends one; a reload of such an answer would ask to send the form again. Captain pages without JavaScript would bring the redirect back, as a feature of its own.
- The work is four tickets in a chain, each landing green because an old command module stays until its last caller has moved: `issues/01-one-guard-opens-a-postponement-as-a-captain.md` (the prefactor), `issues/02-captain-command-module-for-the-opponent-captain.md` (the module and the smaller role), `issues/03-organizers-six-simple-changes.md`, then `issues/04-propose-dates-on-the-captain-command-module.md` (the old Organizer command goes; the five statuses change here).
- The first `schedule-check` ticket waits for ticket 04. Both changes edit ADR-0026, arc42 sections 05 and 06 and `CODING_STANDARDS.md`; this one comes first.
