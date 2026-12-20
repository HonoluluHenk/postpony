# 25: e2e tests independent of today's date

**What to build:** An open point of tickets 23, 24 and 31 (see their `## Comments`), approved by the user: make the e2e tests independent of today's date. The suite adds fixed dates from the click-tt fixture pages (the fixture matches carry fixed dates, so the tests can't use relative dates). Today it breaks on 12.01.2027 (the earliest fixed date it adds, 11.01.2027, is then in the past) and on 12.02.2027 (the default match's Planning Window ends). Pin the clock during e2e to one fixed instant that suits the fixtures instead: every server-side "now/today" goes through one seam, set from one env var (`APP_FIXED_NOW`, an ISO instant) that only the e2e server sets and that is validated at startup (convict in `src/config.ts`); production never sets it. If client JS reads the date in a way that affects assertions, the shared e2e fixture pins the browser clock to the same instant (Playwright `clock`). Remove the workarounds the pinned clock makes unnecessary (e.g. `e2e-tests/hide-clock-dependent.css`, the masked From/To in baselines) where that's cheap and the baselines stay stable. No new dependency.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Every server-side "now/today" reads one clock seam; `APP_FIXED_NOW` (ISO instant, validated at startup) pins it; production never sets it.
- [ ] The e2e server (Playwright `webServer`, the e2e container) runs with the pinned instant; the browser clock is pinned to the same instant where client JS reads the date.
- [ ] e2e workarounds for the moving clock are removed where cheap (or kept with the reason in `## Comments`).
- [ ] A unit test for the seam and the config validation; the e2e suite passes with the pinned instant, and the ticket documents that a later system date no longer breaks it.
- [ ] `.env-template`, the app-testing / app-npm-scripts skills (where they describe the e2e setup) and arc42 (§7/§8) document the env var.
