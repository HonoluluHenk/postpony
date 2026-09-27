# Code Review — 07: Prevent date creation after confirmation

Fixed point: `5ea4a5bad3b5d6b1af8682cf1fc2d7fdd42ff5ce`
Reviewed commit: `b83821a ticket done: 07-prevent-date-creation-after-confirmation`

## Standards

- **Documented standard, intentionally deferred by ticket scope:** `AGENTS.md:157` requires matching arc42 updates and a `docs/arc42/README.md` commit bump for code changes. This ticket changes the edit view and handler but does not touch arc42 because the dispatch brief reserves it for integration ticket 01. Do not alter arc42 in ticket 07.
- **Duplicated Code — judgement call:** `src/routes/edit/id/proposed-dates-post.ts` repeated the `rules.proposeDate(...) ?? app.failure(...)` fallback in generator and single-date paths. Resolved by sharing it in `proposeDateOrFail`.

## Spec

No findings. Ticket requirements appear complete; no scope creep or incorrect behavior found.

Summary: Standards 1 deferred documented requirement and 1 judgement-call smell (resolved); Spec 0 findings.
