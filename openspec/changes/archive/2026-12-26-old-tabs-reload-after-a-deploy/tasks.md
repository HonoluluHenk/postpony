# Tasks

## 1. The reload

Blocked by: none

- [x] 1.1 Every htmx request names the build of its page, and the server has a page of another build loaded anew — verify: Vitest specs `stale-page.spec.ts` and `main.spec.tsx`
- [x] 1.2 e2e tests for a sort order and a change from an older build — verify: `tab-from-older-build.e2e.ts` passes
- [x] 1.3 A page with htmx 1.9.12 recovers — verify: checked once by hand in Chromium, Firefox and WebKit

## 2. Integration check

Blocked by: 1

- [x] 2.1 Run the full gate — verify: `npm run verify` is green
