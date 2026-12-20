# 01: Enable `exactOptionalPropertyTypes`

**What to build:** Turn on `exactOptionalPropertyTypes` in `tsconfig.json` (and `tsconfig.e2e.json` if it applies there), so an optional field (`x?: T`) no longer accepts an explicit `undefined`. Required data then cannot hide behind `?` (`CODING_STANDARDS.md`, *Change-proof types*).

**Blocked by:** None.

**Status:** ready-for-agent

- [ ] Enable the flag; on 2026-12-20 it raised 83 `tsc` errors (most in `src/routes/edit/id/proposed-dates-post.ts`, `src/routes/opponent/`, `src/routes/layouts/main.tsx`, `src/lib/session-store.ts`).
- [ ] Fix each site by omitting the property, widening the type to `T | undefined` where `undefined` is a real value, or making the field required.
- [ ] `npm run verify` green.

## Comments
