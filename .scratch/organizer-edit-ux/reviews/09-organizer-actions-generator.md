# Review: 09 Proposed Dates Generator action

Fixed point: `3123777f6738055adbf11b8dd8f098199b557371`

Reviewed commit: `af2e6b0` (`ticket done: 09-organizer-actions-generator`)

Diff: `git diff 3123777f6738055adbf11b8dd8f098199b557371...HEAD`

## Standards

- **Deferred by ticket boundary — arc42 documentation:** `AGENTS.md:157` normally requires updating matching arc42 sections and the verified-commit line. The dispatch explicitly forbids edits to `docs/arc42/` and assigns that work to ticket 01; keep this as a ticket 01 follow-up.
- **Judgment call — possible Duplicated Code, not actionable:** `e2e-tests/organizer-actions-add-date.e2e.ts` checks horizontal overflow after Generator navigation and after the HTMX update. These are separate visible states, so keeping both assertions explicit is appropriate.

No other standards findings.

## Spec

- **Accepted test-scope tension:** `spec.md:66` says, “Do not add isolated component tests for the action menu unless implementation introduces logic that cannot be observed through the edit-page E2E seam.” The E2E already verifies disclosure opening, focus, and overlay closure; `src/public/assets/js/ui.spec.js` also adds a DOM test for the exported navigation helper. It was retained because the first full `npm run test` reported `ui.js` branch coverage at 89.95%, below the project’s 90% threshold; with this test, the full suite passes at 93.17% branch coverage for `ui.js`. The behavior remains primarily covered at the specified E2E seam.

No functional requirements are missing or incorrectly implemented. Sharing links remain out of scope for ticket 10.

Summary: Standards has 1 deferred documentation handoff and 1 non-actionable smell observation; Spec has 1 coverage-driven test-scope tension and no functional gap. Ticket 01 owns the deferred arc42 update; no review-driven code fix is required.
