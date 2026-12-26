---
name: app-testing
description: Use when writing, updating, or debugging any test in this repo — unit, browser, e2e, or visual. Covers the test-first cycle, flaky or order-dependent tests, tests blocked for reaching the network, choosing unit vs browser level, a slow e2e suite or test, fixture builders and locations, e2e setup, locators and assertions, a11y checks, and the beer.css/heading gotchas.
---

# PostPony Testing

This skill captures the project's testing conventions and the non-obvious gotchas that cost time and are not discoverable from the code alone. For the commands that run the tests, see the `app-npm-scripts` skill.

## When to Use This Skill

Use this skill whenever you need to:

- Write or update a Vitest unit test for a route handler or library function.
- Construct model test data (sessions, players, votes, ...).
- Write or update a Playwright end-to-end or accessibility test.
- Debug a strict-mode selector failure or a `.check()` that won't toggle.
- Fix a flaky, retried or order-dependent test.
- Decide between a unit test and a browser/e2e test.
- Speed up the e2e suite or a single e2e test, or find out why one got slow.

## Test-first cycle

Every change to production code runs red → green → refactor (the `tdd` skill): one failing test for the next small behaviour, run it and see it fail for the expected reason; the minimal code that makes it pass; then refactor production and test code with the suite green. Run only the spec file covering the change per step; widen as the change settles (quality gates in `AGENTS.md`). Untested legacy code first gets a characterization test that pins today's behaviour.

## Stable tests

Red means broken, every time. A flaky test teaches everyone to re-run and ignore, so regressions ship behind it.

- **Deterministic**: same code, same result on every run, machine, order and in parallel. A test that could ever behave differently gets that reason removed before the commit.
- **Fix the cause, never mask it.** Retries, sleeps, wider timeouts, looser assertions, `.skip` and deletion hide the defect. Usual causes: shared state, the real clock, network, randomness, an unawaited promise, order dependence.
- **Determinism at the source**: fixed clock and ids through the seams (`CODING_STANDARDS.md`, *Seams*); fixed test data; no expectation derived from the real `now()` or a random value.
- **Await the condition, never time.** Auto-retrying assertions (`expect(locator)`, `expect.element()`) and explicit signals (`await`, `page.waitForURL`, `waitForIdle` from `e2e-tests/wait-for-idle.ts` before screenshots). `page.waitForTimeout`/`setTimeout` in a test is a defect.
- **One run is conclusive.** Prove a new or changed test by running it alone and in the full suite (`npx vitest run` shuffles the unit tests and prints the seed; `--sequence.seed=<seed>` repeats an order). Sole exception: a test whose subject is a race (the optimistic lock in `SessionStore.save`); there repetition is the method (`--repeat-each n`) and every iteration must pass.
- **Cause unknown**: a test that fails intermittently, or in the full suite but passes isolated, goes to the `app-debug-hard-problems` agent.

## Offline tests

Every test runs offline: unit, browser and e2e reach only loopback (the app, the Vitest server). click-tt.ch comes from the fixtures in `src/lib/__fixtures__`:

- Unit: a spec that needs click-tt pages builds the real port over a page source (ADR-0036) and stubs no global:
  - **The fixture pages**: the fixture source (`src/lib/click-tt-fixture-source.ts`). Under the port, `clickTTOver(fixturePageSource(join(__dirname, '../../../lib/__fixtures__')))`, then `createApp({ clickTT })` (`scrape-wizard.spec.ts`); through the built app, `buildApp(store, { pageSource: fixturePageSource(join(__dirname, 'lib/__fixtures__')) })` (`build-app.spec.ts`). Import it in the spec itself: lint refuses it in a `__test-utils__` helper.
  - **One page, an odd page or a failure**: an inline source, `clickTTOver(() => Promise.resolve(html))` or `clickTTOver(() => Promise.reject(error))` (`click-tt-scraper.spec.ts`, `scrape-wizard.spec.ts`).
  - Never write the fixtures directory or the time limit to the config at run time. Only two specs stub the global `fetch`, those of the modules that wrap it: `http-client.spec.ts` and `click-tt-http-source.spec.ts`.
- e2e: the server runs with `APP_CLICK_TT_FIXTURES_DIR`; assets are self-hosted.

Guards fail a test that tries the network, even when the code under test swallows the error:

- Vitest: the setup file `src/lib/__test-utils__/no-network.ts` (both projects) blocks `fetch` and every Node socket to a non-loopback host; the browser project's Chromium resolves only `localhost` (`vitest.config.ts`). Self-check: `no-network.spec.ts`.
- Playwright: the `context` fixture in `e2e-tests/fixtures.ts` aborts every request off the app's origin and fails the test with the blocked URLs. A second browser context (e.g. JavaScript off) comes from the `newContext` fixture, never `browser.newContext()`, which skips the guard (ESLint `no-restricted-syntax` rejects it).

A test that trips a guard gets a fixture or a stub; the guard stays as it is.

## Isolated tests

Each test passes alone (`.only`, `-t`) and in the suite. Before writing one, read the code under test and its fixtures for state that leaks between tests:

- `vitest.config.ts` restores every `vi.spyOn` before the next test (`restoreMocks`). Reset the rest yourself, in `afterEach`: fake timers (`vi.useRealTimers()`), stubbed globals (`vi.unstubAllGlobals()`), and in `beforeEach` the `vi.fn()`s of a `vi.mock` factory (`mockReset()`).
- Shared objects are created in `beforeEach` or inside the test, never at module level. Each test gets its own in-memory `SqliteSessionStore` (see *Route-handler unit tests*).
- Persistent state (SQLite files, env vars, module caches) is per test and cleaned up.

A fixture that interferes gets narrowed or reset; tests are never ordered around it.

## Behaviour, not implementation

- Drive through the public API: handler in, response and stored `Postponement` out. Assert outputs, state changes and observable effects, not which internal function ran.
- Verify an interaction ("logger called with …") only when the call *is* the behaviour, as for the swallowed-error log lines in `CODING_STANDARDS.md`.
- Sociable tests: real domain module, real `SqliteSessionStore` in memory, real translations; doubles only at slow or external boundaries (click-tt.ch fetch, clock).
- Name the test after the behaviour (`rejects a vote after the postponement is confirmed`), not the function.

## Cheapest level that gives the evidence

A browser test (e2e, Vitest browser project) costs orders of magnitude more than a unit test and its red only says "somewhere in the stack". If a unit test can provide the evidence, write the unit test.

- **Unit level**: business rules, validation, branching, edge cases, error mapping, formatting, status transitions, the error-path matrix.
- **Browser level** only for what needs a real browser or the full stack: one happy-path journey per feature and a few likely error paths (`AGENTS.md`), HTMX wiring, focus, layout, a11y, client-side JS.
- **Logic reachable only through the UI is a design smell**: extract it into a pure function and unit-test it. An existing browser test whose evidence a unit test can provide moves down.
- **"Nothing happens" is not a browser test.** Asserting an absence (no dialog, no request, no error) waits out a timeout on every green run and passes vacuously when the effect is merely late. Test the guard (`canChangeDatesAndPlayers`, the handler's rejection) in a unit test. If it must stay e2e, anchor to a positive signal that comes *after* (status message, re-rendered section), then assert the absence once, without a fixed wait or a raised timeout.

## e2e run time

The suite is CPU-bound in Chromium: 12 workers hold every core, so only less browser work shortens it. Under that load a page load costs about 0.2 s and an axe scan 0.7–0.8 s.

- **Preconditions by HTTP, the subject by UI.** State a test needs but does not test comes from `page.request` (`createSession`, _Page Object Model_). A setup step that many tests repeat in the browser moves there too.
- **The e2e container mounts the worktree.** While a run is going, leave that worktree's files and branch alone: no edit, merge or rebase. Who runs e2e and when: `AGENTS.md`.
- **Slow suite or slow test, or a plan to speed one up**: read `references/e2e-performance.md` first. It has the measuring script, what each sign in its output means, and the dead ends already measured.

## Fixture locations

| What                                 | Where                                                         |
|--------------------------------------|---------------------------------------------------------------|
| Model fixture builders               | `src/lib/__test-utils__/builders.ts` (+ `builders.spec.ts`)   |
| Mock `App`/`Context` for handlers    | `src/lib/__test-utils__/create-app.ts`                        |
| Fake click-tt for handlers           | `src/lib/__test-utils__/click-tt.ts` (`fakeClickTT`)          |
| HTML assertions shared by specs      | `src/lib/__test-utils__/` (`expectAnnounced`)                 |
| Helpers for one route folder's specs | `__test-utils__/` in that folder (`src/routes/captain/`)      |
| click-tt.ch HTML fixtures            | `src/lib/__fixtures__/` (refresh: `app-update-test-fixtures`) |
| e2e Page Objects and helpers         | `e2e-tests/pages/`, `e2e-tests/*.ts`                          |

New fixtures and builders go there; a stray you touch moves there. A fixture that fits none of these: ask the user and record the answer in this table.

## Fixture builders are the single source of truth

Model test data comes from the deep-merge partial builders in
`src/lib/__test-utils__/builders.ts`: `aSession`, `aPlayer`, `aProposedDate`,
`aVote`. Each returns a fully-populated, valid entity and accepts a deep-partial override.

- Prefer partial overrides over hand-built literals:

  ```ts
  const session = aSession({players: [aPlayer({teamId: 'away'})], proposedDates: [aProposedDate()]});
  ```

- **Defaults are complete, valid and deterministic**: fixed ids and dates, no `now()` or randomness.
- **Business cases get a named builder.** When a test needs a rule-driven state (a Confirmed postponement, a team that has voted on every date), add a function beside the base builder (`aConfirmedSession(overrides)`) that sets every field the domain rules tie together. A test that sets many fields by hand to reach a state signals a missing case. Each case function gets its own test in `builders.spec.ts`, so a changed rule fails there and not in dozens of consumers.
- A test shows only the fields it asserts on; the builder supplies the rest.
- **Any model change must update the builders in lockstep.**
  `builders.spec.ts` asserts every required field is present, so builder drift breaks compilation across every consumer. Update `builders.ts` (and its spec)
  in the same change as the model.

## Route-handler unit tests

Handlers take an `App` (see the `app-route-handlers` skill), so unit tests build a minimal mock `Context`, wrap it with `App.create`, and inject sessions into an in-memory `SqliteSessionStore`. This is the established pattern in
`src/routes/edit/id/players-post.spec.ts`:

```ts
const session = aSession();
const app = createApp({params: {id: session.id}, body: {playerName: 'Alice'}});
await app.store.create(session);           // inject into the in-memory store

await handleEditPlayersPost(app);
expect((await app.store.get(session.id))?.session.players[0]?.name)
    .toBe('Alice');
```

- Import `createApp` / `MockOptions` from `src/lib/__test-utils__/create-app.ts`, or the route folder's own wrapper around it (`editApp` in `src/routes/edit/id/__test-utils__/edit-app.ts`); it creates an in-memory `SqliteSessionStore`, mocks `param`, `query`, `header`, `parseBody`, `html`, and `redirect`, and returns `'en-US'` (or `'de-CH'`) for `LOCALE_KEY` so `app.t(...)` resolves real strings. If the handler/middleware reads cookies, the mock must also provide `req.raw: {headers: new Headers(...)}` — Hono's `getCookie` reads `c.req.raw.headers`, not `c.req.header()`.
- Assert error paths with `.rejects.toThrow(...)` — handlers signal failures by throwing `AppError`/`StateError` via `app.failure`/`app.notFound`.
- **click-tt answers come from a fake** (ADR-0036). Handlers read click-tt from `app.clickTT`; the mock `App` holds `fakeClickTT()` (`src/lib/__test-utils__/click-tt.ts`): the eight calls as `vi.fn()`. A call the spec did not answer rejects with an error that names it, so a handler that reaches click-tt by accident fails the test. Answer the calls the case needs, pass the fake, assert on it:

  ```ts
  const clickTT = fakeClickTT();
  clickTT.fetchMatches.mockResolvedValue([]);
  const app = editApp({params: {id: session.id}, clickTT});

  await handleRefreshClashesPost(app);
  expect(clickTT.fetchMatches).toHaveBeenCalledWith('MTTV 26/27', '219397', '1732195');
  ```

  Never `vi.mock` the scraper module. A Schedule Check catches every error and reports a failed check, so an unanswered call there does not fail the test: assert `not.toHaveBeenCalled()` where the case is "no scrape". A spec whose apps all need the same answers builds them in a spec-local helper (`clickTTWithNothing` in `match-post.spec.ts`).
- Each test gets its own in-memory `SqliteSessionStore` instance and its own fake click-tt (injected via `App.create(context, store, clickTT, clock)`), so tests are fully isolated from one another.

## Assertion style: `toMatchObject` vs `toEqual`

When asserting multiple fields of model objects (players, votes, proposedDates), prefer `.toMatchObject` directly on the array over a `.map()` projection + `.toEqual`:

```ts
expect(stored?.players)
    .toMatchObject([{name: 'Alice', teamId: 'away'}]);
```

not

```ts
expect(stored?.players.map((p) => ({name: p.name, teamId: p.teamId})))
    .toEqual([{name: 'Alice', teamId: 'away'}]);
```

- **`toMatchObject` enforces array length** (verified: `[1,2,3].toMatchObject([1,2])` fails), so it preserves the exact-count contract of `.toHaveLength(N)` while asserting only the fields you care about. Drop the adjacent individual field checks the `toMatchObject` now covers (`.toBe(name)`, `.toBe(teamId)`).
- **Keep `.toEqual` for**: builders drift tests (`builders.spec.ts` asserts every required field exhaustively), pure primitive arrays (e.g. arrays of ISO datetime strings), and reference arrays (`.toEqual([ref1, ref2])` where the elements are already-built entities).
- **`expect.objectContaining` / `expect.arrayContaining`** are the asymmetric variants, used inside `.toEqual` for partial matching where full-array exact-length semantics aren't wanted (see `click-tt-scraper.spec.ts`).

## Page Object Model

All Playwright tests use Page Object classes from `e2e-tests/pages/`:

| Class        | Page                     | Key methods / locators                                                                                                                                |
|--------------|--------------------------|-------------------------------------------------------------------------------------------------------------------------------------------------------|
| `StartPage`  | `/`                      | `goto()`, `scrapeLink`, `switchLanguage(locale)` (via the header `<select>`), `spinner`, `main`, `banner`, `contentinfo`                              |
| `CreatePage` | `/create`                | `goto()`, `nameInput`, `submitButton`, `create(name)` → `EditPage`                                                                                    |
| `EditPage`   | `/edit/:id`              | `addPlayer(name)`, `addProposedDate(dt)`, `toggleVotable(index)`, `homeTallySection()`, `awayTallySection()`, `status`, `ownerPassword`               |
| `JoinPage`   | `/join/:id/:team?token=` | `goto(href)`, `join(name)`, `castVote(index, vote)`, `setAllVotes(vote)`, `voteForm`, `voteSummarySection()`, `voteSummaryTable()`, `voteRadio(vote)` |
| `ScrapePage` | `/create/scrape`         | `goto()`, `pickLeague(name)`, `pickGroup(name)`, `pickTeam(name)`, `clickBack()`, `matchRow(filter)`                                                  |

**Cross-page workflows** use `EditPage.createSession(page, dates?)`: a static factory that mints a Postponement (fixture mode) and lands on `/edit/:id`; with dates it also returns the sharing links as `{session, editPage}`.

**e2e setup skips the wizard's screens.** `createSession` sends the wizard's own requests (`e2e-tests/seed-session.ts`: the Matches step's form, then the "Add proposed date" form, both read from the server's HTML) and renders only the edit page. Clicking through start page, league, group, team and match in every test was 43 % of the suite's time. The wizard's screens are the subject of `scraping-flow.e2e.ts`; no other test clicks through them. Each test creates its own Postponement and never reuses another test's; the server mints a unique id, so parallel tests never share data. Never seed the database.

**Manual instantiation** per test — no Playwright fixtures for page objects:

```ts
const editPage = new EditPage(page);
await editPage.addProposedDate('2026-03-05T20:00');
```

## Playwright / a11y tests

- Import `test`/`expect` from `./fixtures` (not `@playwright/test`) to get the `toBeAccessible` matcher: `await expect(page).toBeAccessible()` runs axe with the full WCAG 2.0/2.1/2.2 A+AA tag set and fails on any violation.
- **One scan per page state.** A scan costs about 0.7 s under load, so each distinct page state is scanned by exactly one test. A page state is the page plus everything that changes the DOM axe sees: the Status (Draft, Voting, Confirmed, reopened), with or without dates, players or votes; an open dialog, picker, tooltip, disclosure or panel; a visible error or status message; the viewport class (a CSS breakpoint band: phone, which `phoneSmall` shares, tablet, desktop); the locale; JavaScript off. More rows of the same kind, other names and other wording are the same state. Before adding a scan, grep the spec files for `toBeAccessible` and read whether a test already scans that state. A test that reaches a new state adds the scan; the test whose subject is the state owns it, and so does a screenshot test (*Screenshot tests*).
- Add `{page}` to the test's destructured parameters when you need a page for a page object or direct assertion. The matcher always receives the current page.
- Call `expect(page).toBeAccessible()` after all assertions have settled (modals closed, HTMX swaps complete, scroll done) — it captures whatever is on screen. The matcher waits for running CSS transitions and animations itself (a picker or tooltip fading in), so no test adds its own wait for them.
- **Nothing cut off: `await expect(page).toFitTheLayout()`** (`e2e-tests/layout-problems.ts`) fails when content reaches out of its card or the page column, or a focus ring is cut, and names the element and the pixels. `layout.e2e.ts` runs it on every page and Status: a new page or state gets its test there. Don't assert `scrollWidth <= innerWidth` on the page: `.container` clips, so it passes with content cut off.
- **Pick the width by the question** (*Screen widths* in `docs/ux-guidelines.md`). "Does it look right, does it work?": `phone` and `desktop`. "Does it break?" at `phoneSmall` or `tablet` belongs in `layout.e2e.ts`, not in a test of its own. Resize with `setViewport(page, name)`, a low window with `{ height }`; sizes come from `e2e-tests/viewports.ts`, and lint rejects others.
- **Locate and assert like a user or screen reader**: role and name first, CSS last. Any test that locates or asserts on DOM elements: read `references/ui-testing.md`.

### beer.css radio/checkbox gotcha

beer.css visually hides native radios/checkboxes, so `.check()` on the `radio`
role fails. Toggle the control via its **label text** instead, scoped to the form so it doesn't match a summary-table header:

```ts
const voteForm = page.getByRole('form', {name: 'Vote on Proposed Dates'});
await voteForm.getByText('Yes', {exact: true})
    .click();
```

### Disambiguating headings

The layout renders an `<h1>` brand/logo alongside page `<h2>`s, so
`getByRole('heading', {name})` hits strict-mode "2 elements" errors. Always pass `{level: 2}` for page headings. Note: the edit page uses the layout `<h1>` only (no duplicate `<h2>`), so its tests use `level: 1`.

### HTMX partial vs initial render

Any UI element rendered by an HTMX partial must also be rendered in the initial template — tests that load the page fresh hit the initial render, not the partial. Full rule and examples: see the `app-route-handlers` skill.

### Semantic HTML

Prefer writing semantic HTML instead of sprinkling `aria-*` attributes everywhere.'

### TypeScript validation

e2e files are type-checked separately under `tsconfig.e2e.json`; a full
`npm run lint` validates them (see the `app-npm-scripts` skill).

### Today in e2e (pinned clock)

- The e2e server's clock is pinned (`APP_FIXED_NOW`, set in `playwright.config.ts`) to `E2E_FIXED_NOW` from `e2e-tests/fixed-now.ts`: "today" is 20.12.2026 on every run. Use fixed dates from the fixtures; when a test needs "today", read `E2E_FIXED_NOW`, never `new Date()`. No masks or hide-styles for dates in baselines.
- **Another day: the test clock** (ADR-0034). When "today" must move between creating a Postponement and viewing it (an ended Planning Window, a half-year end, the Matches step on another day), call `setToday(page, '2027-02-11T08:00:00Z')` (`e2e-tests/test-clock.ts`) and reload, or create on another day with `EditPage.createSession(page, { today, match })` (`match`: a fixture Match by date, in the Selection Window that day). It sets a cookie for this browser context only, so parallel tests keep `E2E_FIXED_NOW`. A malformed instant answers 400. Never seed the database or add fixtures to move "today".
- Server code reads the time only through the request clock `app.clock()` (`AppClock` in `src/lib/clock.ts`: `now()`, `wallClock()`, `today()`); helpers take `today`/`now` as parameters. Unit specs pass a fixed clock: `createApp({ clock: zurichClockAt('2026-08-25T08:00') })` (`src/lib/__test-utils__/clock.ts`), or the value straight to a helper; never spy on `temporal-utils`.
- The browser clock stays real; don't add `page.clock.setFixedTime` (a frozen `Date` made HTMX tests flaky).

### Locale & `Accept-Language` in e2e

- Playwright navigations send `Accept-Language: en-US` by default, so pages default to `en-US` UI in tests — that is what most assertions expect.
- **Raw requests carry no `Accept-Language`.** `page.request.post(...)` (and
  `request.get`) send no `Accept-Language`, so locale resolution falls back to the server default (`de-CH`). A test that asserts English error text on a raw POST must set the header explicitly:
  `headers: {Accept: 'text/html', 'Accept-Language': 'en-US'}`.
- **A raw request that stands in for a form sends what HTMX sends**: `HX-Request: true` and `HX-Current-URL`. The edit forms have `hx-post` only, so no browser sends one without the header; a raw POST that does gets the full page at the POST's own URL instead of the `#edit-grid` fragment (`e2e-tests/seed-session.ts`).
- Date-input e2e values are locale-dependent: `EditPage.isoToLocaleTokens`
  mirrors the server formatter from `<html lang>`; use `addProposedDate('...')` /
  `createSession` with ISO values and let the page object convert.

### Coverage report gotcha

- The coverage gate is **>= 95% for all metrics** (statements, branches, functions, lines) on a full `npm run test`. When a change drops a metric below the gate, close the gap with tests for the changed code before committing — not by chasing unrelated legacy files.
- Judge per-file coverage from a **full** `npm run test` (v8/lcov/HTML report). The istanbul **text** reporter silently drops subdirectory groups that are fully covered in a single file (e.g. `src/lib/middleware/language.ts` at 100% vanished from the text table but shows in `coverage/lcov.info` and the HTML report). The `lcov` and `html` reporters are authoritative.
- A `--coverage` run limited to one spec reports a misleading global percentage (coverage `all` semantics) — don't infer per-file coverage from it.

### Positions and sizes

Measure with `boxOf(locator)` (`e2e-tests/box-of.ts`): it waits until the element stands still (lint bans `boundingBox()`). To compare before and after a click, `hover()` the control first and measure then: `click()` may scroll before it presses.

### Other browsers

The gate and CI run Chromium only. For a change to scrolling, focus, touch or history, or a bug seen in one browser, run the affected specs in Chromium, Firefox and WebKit on the host:

```bash
npm run e2e:browsers -- e2e-tests/back-button.e2e.ts
npm run e2e:browsers -- e2e-tests/back-button.e2e.ts --project webkit
```

- `npx playwright install firefox webkit` once per Playwright version.
- **Compare with `main`.** The suite is written for Chromium and is not green in the other two; a failure counts when the same test passes on `main` and fails again on a repeat (`--repeat-each 5`): some WebKit failures change from run to run.
- **A WebKit failure in a test that uses `page.route`** can come from the interception itself: confirm it with a real slow or failing server (a small proxy in front of the app) before you change the app.
- Screenshots are not compared: the baselines are Chromium's. Playwright's WebKit is close to Safari, not Safari.

## Screenshot (visual regression) tests

Visual regression via `toHaveScreenshot()` guards against unintended UI/CSS drift.

- **When to use**: adding or updating a visual regression assertion, or regenerating baselines after a deliberate visual change (CSS, BeerCSS, markup) or a base-image drift failure.
- **Pattern**: insert the assertion at the right state checkpoint in an existing test, after all HTMX swaps and `expect(page).toBeAccessible()` have settled:

  ```ts
  await expect(page).toBeAccessible();
  await expect(page).toHaveScreenshot('edit-with-dates.png', {fullPage: true});
  ```

- **Co-location**: assertions live in the existing behavioural test files (e.g. `postponement-editing.e2e.ts`), **not** in a separate `e2e-tests/screenshots/` directory.
- **Config**: `maxDiffPixelRatio: 0.02` in `playwright.config.ts` under `expect.toHaveScreenshot` — tune the tolerance in one place.
- **Baseline management**: baselines live in `e2e-tests/<file>.e2e.ts-snapshots/*.png`, are committed to git, and are the canonical E2E container's rendering (ADR-0031). `npm run e2e-baseline` builds the app and regenerates all of them in that container with Playwright's `--update-snapshots all`.
- **Naming convention**: `name` encodes page + state (e.g. `edit-empty`, `edit-with-dates`, `join`).
- **Full-page**: always pass `fullPage: true` to capture below-fold layout.
- **Update baselines after a deliberate visual change or base-image drift**: run `npm run e2e-baseline`, visually verify every PNG diff, then commit only intentional changes. A screenshot failure your diff does not explain is usually drift from the floating `node:26-bookworm` base: check the diff (in CI, the `Screenshots` artifact) before regenerating. `npm run e2e`, `npm run verify` and CI only compare; they never regenerate.
- **Host runs are for debugging only**: `npm run e2e:host` and `npm run e2e-baseline:host` render differently from the container and ignore HTTPS errors by default. Commit baselines only from `npm run e2e-baseline`.

## Conventions

- Place unit tests alongside the source as `*.spec.ts`; e2e tests live in
  `e2e-tests/` as `*.e2e.ts`.
- Put everything possible inside a top-level `describe`.
- Never weaken assertions, skip, or disable tests to make a run pass.
