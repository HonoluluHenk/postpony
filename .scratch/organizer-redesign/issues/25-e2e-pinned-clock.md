# 25: e2e tests independent of today's date

**What to build:** An open point of tickets 23, 24 and 31 (see their `## Comments`), approved by the user: make the e2e tests independent of today's date. The suite adds fixed dates from the click-tt fixture pages (the fixture matches carry fixed dates, so the tests can't use relative dates). Today it breaks on 12.01.2027 (the earliest fixed date it adds, 11.01.2027, is then in the past) and on 12.02.2027 (the default match's Planning Window ends). Pin the clock during e2e to one fixed instant that suits the fixtures instead: every server-side "now/today" goes through one seam, set from one env var (`APP_FIXED_NOW`, an ISO instant) that only the e2e server sets and that is validated at startup (convict in `src/config.ts`); production never sets it. If client JS reads the date in a way that affects assertions, the shared e2e fixture pins the browser clock to the same instant (Playwright `clock`). Remove the workarounds the pinned clock makes unnecessary (e.g. `e2e-tests/hide-clock-dependent.css`, the masked From/To in baselines) where that's cheap and the baselines stay stable. No new dependency.

**Blocked by:** None

**Status:** done

- [x] Every server-side "now/today" reads one clock seam; `APP_FIXED_NOW` (ISO instant, validated at startup) pins it; production never sets it.
- [x] The e2e server (Playwright `webServer`, the e2e container) runs with the pinned instant; the browser clock is pinned to the same instant where client JS reads the date.
- [x] e2e workarounds for the moving clock are removed where cheap (or kept with the reason in `## Comments`).
- [x] A unit test for the seam and the config validation; the e2e suite passes with the pinned instant, and the ticket documents that a later system date no longer breaks it.
- [x] `.env-template`, the app-testing / app-npm-scripts skills (where they describe the e2e setup) and arc42 (§7/§8) document the env var.

## Comments

2026-12-20 (implementation):
- **One seam:** `nowInstant()` in `src/lib/temporal-utils.ts`. `nowPlainDateTimeIso` (generator, single-date bounds, Planning Window, matches page), `PostponementRules.now()` (`createdAt`), the iCal `DTSTAMP` default and the footer year (it was in every screenshot baseline, so it would have broken them on 01.01.2027) all read it. No other `new Date()`/`Date.now()`/`Temporal.Now` is left in server code.
- **Env var:** `APP_FIXED_NOW` → convict key `fixed-now` (default `''` = real clock). Startup refuses anything but an ISO instant with `Z` or an offset (`Temporal.Instant.from`). Only `playwright.config.ts` sets it, on its webServer. The value is `E2E_FIXED_NOW` in `e2e-tests/fixed-now.ts`: `2026-12-20T08:00:00Z` (09:00 Zurich, before every date the tests add, inside the default match's window). `scripts/docker-e2e.sh` needs no change: the container runs the same Playwright config. No new dependency.
- **Browser clock: not pinned (deviation from the "if needed" part).** No assertion reads the browser's date: pickers get today, min and max from the server, and the only `new Date()` in `ui.js` sets the 20:00 default time. I tried `context.clock.setFixedTime` in the shared fixture. With a frozen `Date`, 7–8 HTMX tests went flaky (adds lost, a stale status text). Without it: 183 passed, 0 flaky. The reason is noted in `fixed-now.ts`, the app-testing skill and arc42 §8.9.
- **Workarounds removed:** `e2e-tests/hide-clock-dependent.css` (the matches step's "Too late" chips are now in both baselines) and the masked From/To in the Organizer page baselines (they now show 12/20/2026 and 02/11/2027). The 8 baselines were regenerated in the container and checked by eye. `proposed-date-generator.e2e.ts` builds its relative dates from `E2E_FIXED_NOW`, not `new Date()`. Comments that hedged about the wall clock are reworded.
- **Proof of date-independence** (no `faketime` on this machine, so I used a temporary `Date` shim that I didn't commit): `Date` was moved 500 days ahead (→ May 2028) in the app server and the Playwright runner (`NODE_OPTIONS=--import`), and in every browser page (an init script).
  - With the pin: **183 passed**. The server logs showed 2028 timestamps.
  - Control, same shift with `APP_FIXED_NOW` emptied: **143 failed**.
  - Without the shift (real date): 183 passed, and `npm run verify` is green.
- **Tests:** `config.spec.ts` (default empty, accepts an instant, refuses a zone-less datetime), `temporal-utils.spec.ts` (pinned → `nowInstant`/`nowPlainDateTimeIso`, including the CET offset; unpinned → real clock), `postponement.spec.ts` (`now()` reads the pin).
- **Docs:** `.env-template`, the app-testing skill (new "Today in e2e" section), the app-npm-scripts skill, arc42 §7.3 (config table) and §8.9 ("Pinned clock"). The arc42 "last verified" commit isn't bumped (left to the integration branch, like the other tickets).
- **Open point (not in scope):** unit specs that don't spy on the clock still read the real date. That's not e2e, so I left it.
