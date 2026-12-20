# 03: Limit nested callbacks

**What to build:** Decide on `max-nested-callbacks` (the notebook suggests 3). On 2026-12-20 it raised 94 errors, all from `describe`/`it` nesting in tests (53 in `src/routes/edit/id/edit-handlers.spec.ts`). Production code has none.

**Blocked by:** None.

**Status:** resolved

- [x] Choose: enable for production code only, enable with a higher limit for `*.spec.ts`/`*.e2e.ts`, or drop the rule.
- [x] Flatten the deepest test suites if the chosen limit requires it. (n/a: specs are exempt)
- [x] `npm run verify` green.

## Comments

- 2026-12-20, maintainer decision: **production code only**. Set `max-nested-callbacks` to 3 for non-test code. Spec files (`**/*.spec.ts(x)`) and `e2e-tests/**` are exempt, so no test suite gets flattened.
