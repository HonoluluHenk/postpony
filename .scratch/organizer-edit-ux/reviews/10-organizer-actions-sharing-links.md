# Review: 10 Organizer actions sharing links

Fixed point: `411f29d2e390d59bc5fba04e6f497cfa4e97906a`

Reviewed commit: `31662f1` (`ticket done: 10-organizer-actions-sharing-links`)

Diff: `git diff 411f29d2e390d59bc5fba04e6f497cfa4e97906a...HEAD`

## Standards

- **Deferred by ticket boundary — arc42 documentation:** `AGENTS.md:157` normally requires updating matching arc42 sections and the verified-commit line. The dispatch explicitly forbids edits to `docs/arc42/` and assigns that work to ticket 01; keep this as a ticket 01 follow-up.
- **Judgment call — possible Duplicated Code, not actionable yet:** `e2e-tests/organizer-actions-add-date.e2e.ts` repeats the keyboard sequence for opening Organizer actions and selecting Sharing links. A small shared test helper could reduce the repeated choreography.

No other standards findings.

## Spec

- **Partial test coverage:** `e2e-tests/organizer-actions-add-date.e2e.ts` asserts the Participant link matches `session.homeHref`, but `EditPage.createSession` always makes the Organizer the home team. `spec.md:79` says, “The Organizer may manage either the home or away team; the Organizer team’s Participant join link is not necessarily the home-team link.” The rendered edit-page E2E does not verify the away-team case.

No scope creep or user-facing behavior issue found. The change targets the existing sharing-links heading and reuses existing links.

Summary: Standards has 1 deferred arc42 handoff and 1 non-blocking duplication judgment call; Spec has 1 partial-coverage finding. Ticket 01 owns the deferred arc42 update.

## Resolution

- The repeated keyboard traversal now uses `chooseSharingLinksFromMenu()`.
- The existing away-Organizer E2E flow now verifies the Participant link uses the Organizer team's away-side URL, the Opponent Captain link stays distinct, and no Opponent-team Participant link appears.
- arc42 remains deferred to ticket 01 as required by the ticket boundary.
