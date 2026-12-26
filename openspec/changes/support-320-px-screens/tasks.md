# Tasks

## 1. The layout check

Blocked by: none

- [x] 1.1 A matcher, a spec for every page and Status, and a test for the pinned "Set all" — verify: e2e `layout.e2e.ts` fails on tickets 01 to 05
- [ ] 1.2 The spec opens a chip's popup at 320 px — verify: e2e `layout.e2e.ts`

## 2. The fixes

Blocked by: 1

- [x] 2.1 "Set all" covers the dates under it, a pinned alert included — verify: e2e `layout.e2e.ts`
- [x] 2.2 The tally wraps inside its card — verify: Vitest `unit` in `opponent-page.spec.tsx`, e2e `layout.e2e.ts`
- [x] 2.3 The vote summary fits its card — verify: e2e `layout.e2e.ts`
- [x] 2.4 The vote tooltips stay on the screen — verify: e2e `layout.e2e.ts`
- [ ] 2.5 "Skip to main content" shows its whole ring — verify: e2e `layout.e2e.ts`
- [ ] 2.6 The header row and the forms that add dates fit at 320 px — verify: e2e `layout.e2e.ts` and a header check at 320 px

## 3. Guidelines and replaced checks

Blocked by: 2

- [ ] 3.1 Remove the sideways-scroll assertions the matcher replaces — verify: `npm run lint`
- [ ] 3.2 The guidelines and the `ux-reviewer` agent name 320 px, "Tab through the page" and "scroll halfway" — verify: read
- [ ] 3.3 UX review of the built pages — verify: no open finding
- [ ] 3.4 `npm run verify` is green
