# 01: One guard opens a Postponement as a captain

Status: done

**What to build:** "Load the Postponement, answer 404, check the Captain Password" is written once, in a new `captain` folder under the routes. Both captain pages, the Opponent Captain's iCal Export and both existing command modules open a Postponement through it. Nothing a captain sees changes. Read `.scratch/captain-command/spec.md` first; it holds every decision. This ticket is the prefactor: the decisions *Home*, *Guard*, *Captain Password of a request* and *Order*.

**Blocked by:** None (can start immediately).

- [x] The guard takes a captain role and answers with the Postponement and the loaded version that a save needs. An unknown id is a 404; a missing or wrong Captain Password is a 403 in the role's wording.
- [x] Each feature supplies the password part of its role set-up, named `organizerCaptain` and `opponentCaptain`: the request parameter, the stored hash, the wording of a wrong password.
- [x] One reader finds the Captain Password of a request: the request's own query parameter wins; without one, the page URL that HTMX forwards is read; an unreadable page URL counts as no password.
- [x] Both page GETs, the Opponent Captain's iCal Export, `runEditCommand` and `runOpponentCommand` open the Postponement through the guard. None of them loads it or checks a password itself.
- [x] The renderers and handlers that put a Captain Password into a URL read it through the same reader.
- [x] `requireOrganizerCaptain`, `requireOpponentCaptain` and the two "password from the request" functions are deleted. The two URL builders that append a Captain Password stay where they are.
- [x] The Organizer's iCal Export and the join pages are untouched.
- [x] A spec in the captain folder covers the guard through its interface with a spec-only role and no `vi.mock`: unknown id, missing password, wrong password, password from the request, password from the page URL, the request winning, an unreadable page URL.
- [x] The password-reader and guard cases of the two old guard specs move into that spec; the URL-builder cases stay.
- [x] The page GET specs and the Opponent Captain's iCal Export spec keep their 404 and 403 cases and pass unchanged.
- [x] arc42 sections 06, 08 and 11 name the guard where they name the old ones. "Package by feature" in `CODING_STANDARDS.md` has one sentence for route code that needs `App` and is shared by two features.
- [x] `npm run lint` and `npx vitest run` pass; coverage stays at or above 95% for all metrics. The e2e suite runs in ticket 04.

## Comments

- From the architecture review of 2026-12-24 (candidate 2).
- Split from the former single ticket "One captain command module for both captains" on 2026-12-25: the whole change did not fit one context window. The chain is 01, 02, 03, 04; each ticket lands green because an old command module stays until its last caller has moved.
- Done on 2026-12-25 in `fcafa0ac`.
