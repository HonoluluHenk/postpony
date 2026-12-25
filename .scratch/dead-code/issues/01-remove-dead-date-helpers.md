# 01: Remove the dead date helpers

Status: done

**What to build:** The code base no longer carries date code that nothing uses. Nothing a user sees changes. Two groups go, each with its tests:

- The three range helpers `doRangesOverlap`, `intersectRanges` and `intersectDateTimeRanges`, with the `DateTimeRange` type and the `ComparisonResult` alias that only they use. Their only callers are each other and their spec.
- The `shortDisplay` field of a Proposed Date row on the Organizer page, which is computed and never read, with `formatProposedDateDisplayShort`, whose only caller computes that field.

**Blocked by:** None (can start immediately).

- [x] None of the seven names occurs anywhere in the repository.
- [x] The type check and the unit suite pass without them: the final proof that they were dead.
- [x] The helpers that other code still uses (`weekdayLabel`, `formatLocalizedDateTime`, `parseIsoToPlainDateTime`) are untouched.
- [x] The e2e suite and the screenshot baselines pass unchanged.
- [x] `npm run verify` passes; coverage stays at or above 95% for all metrics.

## Comments

- Found by the architecture review of 2026-12-24 and checked on 2026-12-25: a whole-word search over all source, test, script and doc files, no namespace import of the date utilities, no row object spread onto an element, and the CodeGraph caller lists agree. Not yet done: deleting the code and running the gate.
- The `shortDisplay` part edits Organizer page files that the captain command ticket (`.scratch/captain-command/issues/01-one-captain-command-module.md`) may also touch. Neither blocks the other; whoever lands second rebases.
- Done on 2026-12-25: deletions only. Outside this ticket none of the seven names occurs any more. Lint, build, the unit and browser suites (coverage at least 98.7% for every metric) and the e2e suite pass, with the screenshot baselines unchanged.
