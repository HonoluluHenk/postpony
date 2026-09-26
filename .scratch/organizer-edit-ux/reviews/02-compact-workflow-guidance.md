# Review: 02-compact-workflow-guidance

## Standards

- **Hard violation — test organization:** `e2e-tests/organizer-workflow-guidance.e2e.ts:5–39` declares a top-level `test(...)`. `.agents/skills/app-testing/SKILL.md` → Conventions says: “Put everything possible inside a top-level `describe`.” Wrap it in `test.describe(...)`. Not enforced by configured ESLint.
- **Judgement call — Duplicated Code:** `src/public/assets/js/ui.spec.js:1516–1532` repeats setup and execution for phone and desktop cases. Could table-drive the two cases.

Standards: 1 hard violation, 1 judgement-call finding. Worst: ungrouped E2E test.

## Spec

- Missing or partial requirements: none. The ticket’s “Proposed Dates heading is visible without scrolling” check uses the shared 390×844 phone viewport; the test opens the disclosure with Enter and verifies all five steps; it also checks that the bookmark reminder and copy action work.
- Scope creep: none found.
- Implemented incorrectly: none found.

No findings in `dbf515d...HEAD`.

Summary: Standards 2 findings (worst: ungrouped E2E test); Spec 0 findings (no issue).
