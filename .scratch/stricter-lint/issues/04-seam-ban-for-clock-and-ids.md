# 04: Extend the clock/random lint ban to every form

**What to build:** `no-restricted-properties` bans `Date.now`, `Math.random` and `crypto.randomUUID`. Extend the ban to `new Date()` without arguments, `Temporal.Now.*` and `webcrypto.randomUUID`/`getRandomValues`, with an override that exempts the seam files (`CODING_STANDARDS.md`, *Seams for system resources*).

**Blocked by:** None.

**Status:** ready-for-agent

- [ ] Add `no-restricted-syntax` selectors for `new Date()` with zero arguments and `Temporal.Now` member access, plus `webcrypto` entries in `no-restricted-properties`.
- [ ] Exempt the seams: `src/lib/postponement.ts` (`now()`), `src/lib/crypto-utils.ts`, `src/lib/temporal-utils.ts`; spec files where a test builds its own fixed date.
- [ ] Resolve the remaining sites found on 2026-12-20: the footer year in `src/routes/layouts/main.tsx` and the `now` default in `src/lib/ical.ts`.
- [ ] `npm run verify` green.

## Comments
