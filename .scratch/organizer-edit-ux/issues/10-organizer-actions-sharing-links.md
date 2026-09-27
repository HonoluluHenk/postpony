# 10: Reach sharing links from Organizer actions

**What to build:** Let the Organizer jump from the mobile Organizer actions overlay to the existing sharing links on the edit page.

**Blocked by:** 08: Open Organizer actions and reach Add Proposed Date.

**Status:** done

- [x] The Organizer actions overlay includes a clearly named Sharing links destination.
- [x] Choosing it closes the overlay, moves to the existing sharing-links block, and moves focus to its context.
- [x] The block keeps the Organizer team’s Participant join link distinct from the Opponent Captain link; it does not add the other team’s Participant join link.
- [x] Both links remain usable at 390 CSS px without horizontal page overflow.
- [x] E2E coverage verifies keyboard-accessible navigation to the existing links and their distinct accessible names.

## Comments

- Commits: `31662f1`, `ea9af8d`, `13b94f8` — Added localized Sharing links navigation to the existing Participant and Opponent Captain links, with keyboard, mobile, and away-Organizer coverage.
