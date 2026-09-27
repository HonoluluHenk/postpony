# 08: Open Organizer actions and reach Add Proposed Date

**What to build:** Let the Organizer open a mobile action overlay and jump to the existing Add Proposed Date form from a long edit page.

**Blocked by:** None (can start immediately).

**Status:** done

- [x] At 390 CSS px with 20 Proposed Dates in Voting, a separate row above the Proposed Dates section contains a clearly named **Organizer actions** entry point.
- [x] The entry point opens a keyboard- and screen-reader-operable overlay with an Add Proposed Date destination.
- [x] Choosing Add Proposed Date closes the overlay, moves to the existing form, and moves focus to its context.
- [x] The overlay may temporarily cover date cards while open but does not persistently obstruct them; the page has no horizontal overflow and date controls remain usable after it closes.
- [x] The entry point remains available after an HTMX update, and its user-facing labels follow the existing locale policy.
- [x] E2E coverage verifies the entry point and Add destination at 390 CSS px with 20 Proposed Dates in Voting.

## Comments

- Commits: `b3e1601`, `fb09c3f`, `d479acd` — Added the accessible Organizer actions overlay and Add Proposed Date shortcut with 390px E2E coverage.
