# 36: Tests never fetch external resources

**What to build:** User decision (binding): no test of any kind (unit, browser, e2e) ever fetches an external resource. Found in ticket 33 (see its `## Comments`): `src/build-app.spec.ts` hit live click-tt.ch for `/create/scrape` and failed on a self-signed-certificate network error. (1) Every test that reaches the network uses the existing click-tt fixtures or a stub instead. (2) A guard makes it fail if one ever tries again: in Vitest a setup file that blocks `fetch` and node sockets to non-loopback hosts, in Playwright a `context.route` that aborts and fails any request to a host other than the app's. No new dependency. (3) The rule is documented in `CODING_STANDARDS.md`, the `app-testing` skill and `AGENTS.md`. (4) The stale `edit-with-votes` baseline (June 2026 dates, passes only within tolerance; ticket 33's `## Comments`) is regenerated with the pinned clock; other baselines are checked for the same drift.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Every test that reached the network (Vitest unit/browser, e2e, Worker smoke) uses the click-tt fixtures or a stub.
- [ ] Vitest setup guard: a `fetch` or socket to a non-loopback host throws and fails the test, even if the code under test swallows the error; loopback stays allowed.
- [ ] Playwright fixture guard: a request to a non-app host is aborted and fails the test.
- [ ] One small self-check test proves the Vitest guard throws; pointing one spec at a real host shows the failure (manual check, not committed).
- [ ] The rule is in `CODING_STANDARDS.md`, the `app-testing` skill and `AGENTS.md` (Testing, one line).
- [ ] `edit-with-votes` baseline regenerated in the container with the pinned clock and looked at; every other baseline compared against a fresh render, stale ones reported.
- [ ] `npm run verify` green with the guards active.

## Comments
