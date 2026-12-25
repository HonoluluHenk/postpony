# 01: One captain command module for both captains

Status: ready-for-agent

**What to build:** Replace `runEditCommand` and `runOpponentCommand` with one captain command module in `src/routes/captain/`, set up per captain role, as decided in `.scratch/captain-command/spec.md`. Read the spec first; it holds every decision and the user stories.

**Blocked by:** None.

- [ ] One command module and one guard live in `src/routes/captain/`; `run-edit-command.ts` and `run-opponent-command.ts` are deleted.
- [ ] Each feature supplies its role set-up (`organizerCaptain`, `opponentCaptain`): Captain Password, wrong-password wording, Confirmed-lock wording, page renderer.
- [ ] An operation returns a *changed* or a *refused* outcome. No handler returns a raw `Response` from its operation, and no handler passes its outcome through a `let` variable.
- [ ] Every *refused* outcome answers 400. The five generator refusals that answer 200 today (no time filled in, From before the first day, To not after From, To after the last day, nothing new generated) answer 400.
- [ ] Every captain POST answers with the rendered page: partial for an HTMX request, full page for a plain one. `redirectTo`, `alwaysRender` and the redirect branch are gone.
- [ ] The guard serves the command module, both page GETs and the opponent iCal Export. The Organizer's iCal Export and the join pages are untouched.
- [ ] One spec covers the module and the guard through their interface, with a spec-only role and no `vi.mock`; the two old command specs are deleted; the password-reader and guard cases of `edit-auth.spec.ts` and `opponent-utils.spec.ts` move into it.
- [ ] The handler specs assert the rendered page where they asserted a redirect, and keep one unknown-id and one wrong-password case per real role.
- [ ] Apart from those five statuses, every HTMX response is the same as before: the existing e2e suite and screenshot baselines pass unchanged.
- [ ] ADR-0026 has a dated "names changed" note; arc42 sections 05, 06, 08 and 11 name the new module and the guard; "Package by feature" in `CODING_STANDARDS.md` covers route code shared by two features.
- [ ] `npm run verify` passes; coverage stays at or above 95% for all metrics.

## Comments

- From the architecture review of 2026-12-24 (candidate 2). The first Schedule Check ticket (`.scratch/schedule-check/issues/01-schedule-check-operation-for-the-organizer.md`) waits for this one.
