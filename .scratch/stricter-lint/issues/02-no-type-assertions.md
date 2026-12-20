# 02: Forbid `as` type assertions

**What to build:** Enable `@typescript-eslint/consistent-type-assertions` with `assertionStyle: 'never'`, so casts stop silencing the compiler (`CODING_STANDARDS.md`, *Change-proof types*). Allowed exceptions get an `eslint-disable-next-line` with a reason.

**Blocked by:** None.

**Status:** ready-for-agent

- [ ] Enable the rule; on 2026-12-20 it raised 128 errors (36 in `src/lib/session-store.ts`, the rest spread over specs and handlers).
- [ ] Replace casts with parsing at the boundary (Valibot for DB rows and form bodies), type guards, `satisfies`, or typed builders in specs.
- [ ] Decide whether spec files get a relaxed setting, as they do for the `no-unsafe-*` rules.
- [ ] `npm run verify` green.

## Comments

- 2026-12-20, maintainer decision: spec files are relaxed. Turn the rule off for `**/*.spec.ts`, `**/*.spec.tsx` and `e2e-tests/**`, next to the existing `no-unsafe-*` override. Production code uses `assertionStyle: 'never'`.
