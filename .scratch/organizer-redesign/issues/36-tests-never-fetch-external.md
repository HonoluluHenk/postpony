# 36: Tests never fetch external resources

**What to build:** User decision (binding): no test of any kind (unit, browser, e2e) ever fetches an external resource. Found in ticket 33 (see its `## Comments`): `src/build-app.spec.ts` hit live click-tt.ch for `/create/scrape` and failed on a self-signed-certificate network error. (1) Every test that reaches the network uses the existing click-tt fixtures or a stub instead. (2) A guard makes it fail if one ever tries again: in Vitest a setup file that blocks `fetch` and node sockets to non-loopback hosts, in Playwright a `context.route` that aborts and fails any request to a host other than the app's. No new dependency. (3) The rule is documented in `CODING_STANDARDS.md`, the `app-testing` skill and `AGENTS.md`. (4) The stale `edit-with-votes` baseline (June 2026 dates, passes only within tolerance; ticket 33's `## Comments`) is regenerated with the pinned clock; other baselines are checked for the same drift.

**Blocked by:** None

**Status:** done

- [x] Every test that reached the network (Vitest unit/browser, e2e, Worker smoke) uses the click-tt fixtures or a stub.
- [x] Vitest setup guard: a `fetch` or socket to a non-loopback host throws and fails the test, even if the code under test swallows the error; loopback stays allowed.
- [x] Playwright fixture guard: a request to a non-app host is aborted and fails the test.
- [x] One small self-check test proves the Vitest guard throws; pointing one spec at a real host shows the failure (manual check, not committed).
- [x] The rule is in `CODING_STANDARDS.md`, the `app-testing` skill and `AGENTS.md` (Testing, one line).
- [x] `edit-with-votes` baseline regenerated in the container with the pinned clock and looked at; every other baseline compared against a fresh render, stale ones reported.
- [x] `npm run verify` green with the guards active.

## Comments

2026-12-20 (implementation):
- **Who reached the network:** only `src/build-app.spec.ts` (`/create/scrape` in two tests went to live click-tt.ch). It now switches the scraper to fixture mode (`config.set('click-tt-fixtures-dir', …)`, reset in `afterEach`). Every other unit spec already stubbed `fetch` or used fixture mode; the browser specs, all 184 e2e tests and the Worker smoke test (`scripts/worker-local.sh smoke`: only `/`, robots, CSS, a 404, against a local `turso dev`) reach nothing external. Fonts and vendor CSS are self-hosted.
- **Vitest guard:** `src/lib/__test-utils__/no-network.ts`, setup file of both projects. It wraps `fetch` and, on Node, `net.Socket#connect` (covers node:http/https, undici and DB clients in one place). A non-loopback host (`localhost`, `*.localhost`, `127.*`, `::1` allowed; Unix sockets allowed) throws, and the attempt is recorded: a global `afterEach` fails the test even if the code under test swallowed the error (the scraper's error path and the clash check do). Self-check: `no-network.spec.ts`. Vitest keeps setup files out of coverage. The browser project's Chromium also gets `--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost`, so img/script/XHR to a named host fail too (checked with a temporary spec: an external image loads without the flag, fails with it). Ceiling, marked `ponytail:`: IP literals skip DNS; for `fetch` the guard covers them.
- **Playwright guard:** the `context` fixture in `e2e-tests/fixtures.ts` routes every URL off the app's origin (a regex, so app requests aren't intercepted), aborts it and fails the test in teardown with the blocked URLs.
- **Proof (not committed):** before the build-app fix, the full Vitest run failed exactly those two tests with "Test tried to reach the network: https://www.click-tt.ch/index.htm.de". A temporary e2e test that navigates to click-tt.ch and swallows the error failed with `external requests … Received ["https://www.click-tt.ch/index.htm"]`. Side note: Chromium fires no request at all for an `<img>` pointing at a `favicon.ico`, so that one can't be used as a probe.
- **Docs:** `CODING_STANDARDS.md` had no testing section; I added a short `## Testing` with the rule. The `app-testing` skill has a new *Offline tests* section (and a trigger in its description), `AGENTS.md` one line under Testing, arc42 §8.9 an *Offline* paragraph.
- **Baselines:** my first container regeneration (on 33/35) changed only `edit-with-votes` (June 2026 dates). Ticket 34 then regenerated it with the pinned clock (January 2027, checked), so I dropped my copy. After merging 34, a second `npm run e2e-baseline` (`--update-snapshots all` rewrites every image, also those inside tolerance) left every PNG byte-identical: no other baseline passes only by tolerance.
