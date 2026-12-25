# captain-command: one command module for both captains

Status: ready — decisions grilled with the maintainer on 2026-12-25 (architecture review of 2026-12-24, candidate 2)

## Problem Statement

`runEditCommand` (`src/routes/edit/id/run-edit-command.ts`) and `runOpponentCommand` (`src/routes/opponent/run-opponent-command.ts`) are two copies of one module: load the Postponement, 404, check the Captain Password, run one rule operation, reword the Confirmed lock, save when changed, answer. They differ in four values. `edit-auth.ts` and `opponent-utils.ts` are copies in the same way.

Neither copy can carry an operation's outcome. `apply` returns a Postponement or a raw `Response`, so five handlers pass their message and view extras out through seven `let` variables, and `proposed-dates-post.ts` uses the `Response` escape hatch thirteen times.

Both copies carry a redirect branch for plain (non-HTMX) requests, with `redirectTo`, `alwaysRender` and three spellings of the redirect URL. No page can send such a request: every captain form is `hx-post` only, without `action`.

"Load the Postponement, 404, check the Captain Password" is written five times: in both command modules, both page GETs and the opponent iCal Export.

## Solution

One captain command module in `src/routes/captain/`, set up per captain role. An operation returns its outcome together with the Postponement. Every captain POST answers with the rendered page. One guard opens a Postponement as a captain.

No behaviour changes for any request a page can send.

## Implementation Decisions

- **Home**: `src/routes/captain/` holds the command module and the guard. It cannot live in `src/lib/`: it needs `App`, and lib imports no route code.
- **Role**: the two roles are named after the glossary's Captain Passwords, `organizerCaptain` and `opponentCaptain`. Each feature keeps its own role set-up: which Captain Password it checks (request parameter and stored hash), the wording of a wrong password, the wording of the Confirmed lock, and the page renderer. Two adapters, so the seam is real.
- **Renderer**: the Organizer's renderer decides `statusChanged` and `dateOfferedChanged` from the Postponement as loaded and as saved, so a role's renderer receives both.
- **Outcome**: an operation returns one of two outcomes.
  - *changed*: the new Postponement, plus an optional message and optional view extras. The module saves it when it differs from the loaded one, then renders.
  - *refused*: nothing is saved; the module re-renders the loaded Postponement with the field errors and the form echo, status 400.
  - `confirmDate` on a date that is not eligible is a *changed* outcome with the unchanged Postponement and the "not accepted" message, as it renders today.
  - The `Response` escape hatch, the `Derived` helper and the seven `let` variables go.
- **Every POST renders**: an HTMX request gets the partial, a plain request the full page (what the two toggles do today). The redirect branch, `redirectTo`, `alwaysRender` and the handlers' own redirects on a failed validation are deleted.
- **Guard**: one "open this Postponement as this captain" (load, 404, Captain Password) serves the command module, `edit-id-get.tsx`, `opponent-get.ts` and `opponent/ical-get.ts`. It replaces `requireOrganizerCaptain`, `requireOpponentCaptain` and the two "password from the request" functions. Left alone on purpose: the Organizer's iCal Export, which needs no password (ticket 42), and the join pages, whose guard is team plus Player Password.
- **Confirmed lock**: the module keeps rewording `ConfirmedLockError` per role into a 409.
- **Add-player validation**: the two schemas in the `players-post.ts` handlers stay as they are. Revisit only when a third caller appears.
- **`proposed-dates-post.ts`**: its early exits stay (candidate 3 of the review is out of scope), but each returns a *refused* outcome instead of rendering or redirecting itself.

## Testing Decisions

- Replace, do not layer: one spec at the new module's interface (a small spec-only role, in-memory SQLite) covers load, 404, wrong password, save only when changed, both outcomes and the lock rewording. `run-edit-command.spec.ts` and `run-opponent-command.spec.ts` are deleted.
- The handler specs keep covering each real role. Their assertions on a redirect change to "answers with the rendered page".
- No new e2e test: nothing a user sees changes. The existing e2e suite and screenshot baselines pass unchanged.

## Documentation

- ADR-0026 names "the opponent command pipeline": add a dated "names changed" note. No new ADR; the refactor is easy to reverse.
- Update `docs/arc42/05-building-block-view.md`, `docs/arc42/06-runtime-view.md` and `CODING_STANDARDS.md` where they name the old modules, in the same commit as the code.

## Out of Scope

- Captain pages that work without JavaScript (forms with `action`). A feature of its own.
- One shared add-player operation.
- The Schedule Check (`.scratch/schedule-check/`), which builds on this change.
