# 04: Extend the clock/random lint ban to every form

**What to build:** `no-restricted-properties` bans `Date.now`, `Math.random` and `crypto.randomUUID`. Extend the ban to `new Date()` without arguments, `Temporal.Now.*` and `webcrypto.randomUUID`/`getRandomValues`, with an override that exempts the seam files (`CODING_STANDARDS.md`, *Seams for system resources*).

**Blocked by:** None.

**Status:** resolved

- [x] Add `no-restricted-syntax` selectors for `new Date()` with zero arguments and `Temporal.Now` member access, plus `webcrypto` entries in `no-restricted-properties`.
- [x] Exempt the seams: `src/lib/postponement.ts` (`now()`), `src/lib/crypto-utils.ts`, `src/lib/temporal-utils.ts`; spec files where a test builds its own fixed date.
- [x] Resolve the remaining sites found on 2026-12-20: the footer year in `src/routes/layouts/main.tsx` and the `now` default in `src/lib/ical.ts`.
- [x] `npm run verify` green.

## Comments

- 2026-12-20, implementer: no spec file needed an exemption. The `new Date()` selector only matches calls with zero arguments, so a test that builds a fixed date (`new Date('2026-09-01T10:00:00Z')`) passes as is. The one spec that read the wall clock (`main.spec.tsx`) now injects a clock. `e2e-tests/proposed-date-generator.e2e.ts` keeps its `new Date()` behind an `eslint-disable-next-line` with a reason: the e2e server runs on the real clock. Also banned `crypto.getRandomValues` (same gap as the `webcrypto` entry).
- 2026-12-20 (merge into `organizer-redesign`): the clock seam is now `nowInstant()` in `src/lib/temporal-utils.ts` (pinned by `APP_FIXED_NOW`); the footer year and the `ical.ts` `now` default already read it, and `PostponementRules.now()` derives from it. For the clock, exempt only `temporal-utils.ts` (plus specs that build their own fixed date).
- 2026-12-20 (merge of `main` into `stricter-lint`): exemptions narrowed per the comment above. `temporal-utils.ts` is exempt from the clock ban only, `crypto-utils.ts` from the random/id ban only; `postponement.ts` is no longer exempt (`now()` reads `nowInstant()`). The lint messages name `nowInstant()`. The footer year (`App.view`) and the iCal `now` (the handlers, through `PostponementRules.now()`) derive from `nowInstant()`, so the `APP_FIXED_NOW` pin reaches them. The e2e `new Date()` disable is gone: the generator builds its dates from `E2E_FIXED_NOW`.
