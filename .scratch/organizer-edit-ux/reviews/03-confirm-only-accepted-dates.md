# Review: 03-confirm-only-accepted-dates

Reviewed diff: `git diff bf0b04ef655486fe1d0b52ce49379a84a8af4094...HEAD`

Reviewed commit: `0e34fd0 ticket done: 03-confirm-only-accepted-dates`

## Standards

- **Arc42 documentation drift — deferred by caller scope.** The domain guard in `src/lib/postponement.ts` changes documented behavior. `AGENTS.md` requires updating the matching arc42 sections and the verified-commit marker. The dispatch explicitly reserves `docs/arc42/` for integration ticket 01, so this ticket does not edit those files. Integration must update the relevant sections and marker.
- **CSS-based E2E scoping — fixed in the review-fix step.** The two new visible-text assertions originally scoped through `EditPage.proposedDateRows` (`.date-row`), contrary to `AGENTS.md` and `app-testing` preference for accessible locators. They now use `page.getByText(confirmEligibilityMessage, {exact: true})` directly.
- **Possible duplicated eligibility logic — accepted judgement call.** The domain rule and edit view both represent the eligibility conditions. Keep both: server enforcement is a trust boundary; the view exposes the unavailable state to organizers. A shared predicate would add an abstraction for limited gain.

## Spec

- **Plain direct POST lacked an announcement — fixed in the review-fix step.** Before the fix, a non-HTMX ineligible confirmation returned a redirect with no feedback. It now renders the current edit page with the localized `role="status"` announcement on a no-op; valid plain requests retain redirect behavior. Tests verify unchanged storage and the announcement.
- **Issue 07 scope concern — not a conflict.** Parent spec lines 55 and 70 assign the Confirmed-state restriction on *new Proposed Date creation* to issue 07. Ticket 03 separately requires that Confirm Date is unavailable after confirmation, so the domain guard is in scope.
- No other missing ticket behavior, scope creep, or incorrect implementation found. The edit-page E2E checks unaccepted and opponent-closed dates are disabled with visible guidance, then confirms an accepted, votable date.

## Summary

Standards: 3 findings (one deferred to integration, one fixed, one accepted judgement call); worst remaining item is the arc42 update reserved for ticket 01. Spec: one issue fixed and one apparent scope conflict clarified; no remaining ticket finding.
