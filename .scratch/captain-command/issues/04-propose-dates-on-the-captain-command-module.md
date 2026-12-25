# 04: Propose dates on the captain command module; the old Organizer command goes

Status: done

**What to build:** Proposing dates, by the single-date form and by the Proposed Dates Generator, runs on the captain command module. With that, no caller of `runEditCommand` is left and it is deleted. The Organizer sees no change. On the wire, five refusals of the generator answer 400 instead of 200. Read `.scratch/captain-command/spec.md` first; it holds every decision, in particular *Status of a refusal* and *Propose dates*.

**Blocked by:** 03 (The Organizer's six simple changes on the captain command module)

- [x] Both propose-dates paths run on the module. The thirteen early exits keep their order, their messages and their form echo; each returns a *refused* outcome instead of rendering or redirecting itself.
- [x] Every *refused* outcome answers 400. The five generator refusals that answer 200 today answer 400: no time filled in, From before the first day of the Planning Window, To not after From, To after the last day, nothing new generated.
- [x] Dates added are a *changed* outcome with the message (the number added for the generator), the form echo and the Schedule Check's notice.
- [x] Every propose-dates answer keeps "Add dates" open.
- [x] "Date creation closed" and "Planning Window ended" stay thrown 409s with their own wording.
- [x] The handler has no `let` variable for its outcome and no helper that builds a response or a redirect.
- [x] `runEditCommand` and its spec are deleted. `redirectTo`, `alwaysRender`, the `Derived` helper and the `Response` escape hatch exist nowhere.
- [x] The Organizer's handler spec asserts the rendered page where it asserted a redirect, and 400 for the five generator refusals.
- [x] Apart from those five statuses, every answer to an HTMX request has the status and the content it had before.
- [x] The Organizer's parts of arc42 sections 05 and 06 name the new module, the runtime diagram included.
- [x] `npm run verify` passes: the existing e2e suite and the screenshot baselines pass unchanged; coverage stays at or above 95% for all metrics.

## Comments

- Split from the former single ticket "One captain command module for both captains" on 2026-12-25.
- The Schedule Check ticket (`.scratch/schedule-check/issues/01-schedule-check-operation-for-the-organizer.md`) waits for this one.
- The validation and the early exits themselves are out of scope (candidate 3 of the review): only what each exit returns changes.
- Done on 2026-12-25 in `d42c195e`.
- Code review of the whole branch: fixes in `82b2e4f2`. The full gate passed on the integration branch after `main` was merged in: lint, build, 1933 unit and browser tests (coverage at least 98.77% for every metric) and 220 e2e tests, with the screenshot baselines unchanged.
- Left open by the review: a few spec helpers are duplicated (the spec-only role's password set-up in the two captain specs, the announcement assertion in the two handler specs). The `app-testing` skill names no place for such helpers.
