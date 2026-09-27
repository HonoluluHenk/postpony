# 09: Reach Proposed Dates Generator from Organizer actions

**What to build:** Let the Organizer reach the existing Proposed Dates Generator from the mobile Organizer actions overlay.

**Blocked by:** 08: Open Organizer actions and reach Add Proposed Date.

**Status:** done

- [x] The Organizer actions overlay includes a clearly named Proposed Dates Generator destination.
- [x] Choosing it opens the mobile-collapsed Generator disclosure when needed, moves to the existing generator, and moves focus to its context.
- [x] Choosing the destination closes the overlay; the generator and date controls remain usable without horizontal page overflow.
- [x] The Generator shortcut remains available after an HTMX update, with localized user-facing labels.
- [x] E2E coverage verifies keyboard-accessible navigation to the Generator at 390 CSS px with 20 Proposed Dates in Voting and the disclosure initially closed.

## Comments

- Commits: `af2e6b0`, `e427c74` — Added localized Generator destination that opens and focuses its existing mobile disclosure and remains available after HTMX updates.
