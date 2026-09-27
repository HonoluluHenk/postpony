# 01: Reach organizer actions on mobile

**What to build:** Give the Organizer a mobile action entry point for Add Proposed Date, the Proposed Dates Generator, and the existing sharing links, without manually scrolling through the date list.

**Blocked by:** None (can start immediately).

**Status:** done

- [x] At 390 CSS px with 20 Proposed Dates in Voting, a separate row above the Proposed Dates section contains a clearly named **Organizer actions** entry point.
- [x] Opening the entry point shows an overlay menu that closes when a destination is selected. It may temporarily cover date cards while open, but does not persistently obscure them.
- [x] The menu jumps to the existing Add Proposed Date form, Proposed Dates Generator, and **Sharing links** block. It opens the Generator disclosure when needed and preserves the distinct labels for the Organizer team's Participant link and the Opponent Captain link.
- [x] After a shortcut is selected, keyboard and screen-reader focus moves to the destination context (its heading or disclosure summary, or the first control when there is no heading).
- [x] The entry point and menu work with keyboard and screen reader; at 390 CSS px there is no horizontal page overflow, and date cards and controls remain usable after the menu closes.
- [x] E2E coverage verifies the action entry point and all destinations from the visible page at 390 CSS px with 20 Proposed Dates in Voting.

## Comments

- Commits: `c862b9d`, `7aa1947` — Extended integrated Organizer actions coverage to all supported locales and updated arc42 documentation.
