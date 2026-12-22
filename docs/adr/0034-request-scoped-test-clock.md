# ADR 0034: Request-Scoped Test Clock for E2E

## Status

Accepted (2026-12-22). Extends the pinned e2e clock (`APP_FIXED_NOW`, arc42 §8.9); ADR-0005 (Playwright) and ADR-0031 (containerized e2e) stay as they are.

## Context

The e2e server's clock is one value for the whole run: `APP_FIXED_NOW` pins "today" to 20.12.2026, and a Postponement can only be created by scraping a fixture Match on that day. Every state that needs "today" to move between creating a Postponement and looking at it was unreachable in e2e: an ended Planning Window, the half-year end seen on its last day, the Matches step on another day. The ended-window e2e test was deleted for this reason (only the handler specs covered it). Playwright runs `fullyParallel`, so one test cannot change a server-wide clock without changing it for the tests next to it.

## Decision

**Every request reads its own clock.** Handlers and views read "now" and "today" through `app.clock()`, an `AppClock` (`src/lib/clock.ts`) with `now()` (the instant), `wallClock()` (Zurich wall-clock time) and `today()` (Zurich calendar day). `buildApp(store, { clockFor })` picks the clock per request in middleware; without `clockFor` every request reads `serverClock`, which wraps the existing `nowInstant()` seam, so `APP_FIXED_NOW` still pins it. Helpers that read the clock implicitly now take `today` or `now` as a required parameter, so the compiler finds every caller.

**The e2e suite moves "today" per browser context with a cookie.** With `APP_TEST_CLOCK=true`, `src/index.ts` passes `testClockFor` (`src/test-clock.ts`): a request carrying the `postpony-test-now` cookie reads a fixed clock at the cookie's instant; without it, the server clock. The cookie is parsed strictly with `Temporal.Instant.from`; a value that is no ISO instant answers 400 instead of being ignored, so a typo in a test fails loudly. The e2e helper `setToday(page, instant)` (`e2e-tests/test-clock.ts`) sets the cookie for one context, and `EditPage.createSession(page, { today, match })` creates a Postponement on another day or for another fixture Match. Cookies belong to one browser context, so parallel tests never see each other's clock.

**Fences keep the test clock out of production.**

- Config refuses `test-clock` without `use-fixtures`: the test clock never runs against live click-tt.ch. Playwright's webServer sets both.
- Only the Node entry wires it. Lint (`no-restricted-imports`) lets no file under `src/` other than `src/index.ts`, and not `worker.ts`, import `src/test-clock.ts`, so the Worker bundle cannot contain it.
- `npm run worker:smoke` (run in CI before every deploy) checks that the built Worker answers 200 to a request carrying a malformed test-clock cookie (a wired test clock would answer 400) and that the bundle never contains the cookie name.

## Consequences

- E2E tests can reach any state that depends on "today": create a Postponement on one day, then `setToday` and reload.
- Unit specs pass a fixed clock (`createApp({ clock })`, `zurichClockAt`) instead of spying on `temporal-utils`.
- The pinned `APP_FIXED_NOW` stays the default for every test that does not set the cookie, so the existing tests and screenshot baselines are unchanged.
- A test that moves "today" must reload or navigate after `setToday`: a page already rendered keeps the "today" it was rendered with. The browser clock stays real (§8.9).
- On a Node server started with `APP_TEST_CLOCK=true`, any visitor can choose "today". That is why it needs the fixtures and is never set outside e2e and local testing.

## Alternatives considered

- **A clock endpoint that sets the server's "today"** (`POST /__test/now`). Simple, but the clock stays global: under `fullyParallel` one test's "today" leaks into every test running at the same time. Rejected.
- **Seed Postponements straight into the database** with a chosen `createdAt` and state. The scrape wizard is the only place a Postponement is minted (ADR-0024); seeding would test states the app itself can never produce, and still cannot move "today" when the page is viewed. Rejected.
- **More click-tt fixtures** with other dates. Fixtures change which Matches exist, not what day it is: an ended Planning Window still needs "today" to pass the window's last day after creation. Rejected.
- **Several e2e servers, each with its own `APP_FIXED_NOW`.** Works, but every extra "today" costs another server, port and startup, and still cannot move "today" within one test. Rejected.
