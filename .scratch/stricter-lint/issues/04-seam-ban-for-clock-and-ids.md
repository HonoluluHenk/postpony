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
