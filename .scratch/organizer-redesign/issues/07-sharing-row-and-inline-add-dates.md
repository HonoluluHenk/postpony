# 07: Sharing row and inline "Add dates"

**What to build:** In Voting the Organizer finds the two sharing links as a compact row above the dates, and adds dates from a button at the "Proposed dates" heading that opens the forms inline. The "Organizer actions" dialog is gone.

**Blocked by:** 06.

**Status:** ready-for-agent

- [ ] The Organizer team's Participant join link and the Opponent Captain link render as one compact row above the Proposed Dates, each named for whom it is for and paired with a copy button.
- [ ] The other team's Participant join link is still not shown; the explanatory note under the links is removed.
- [ ] An "Add dates" control next to the "Proposed dates" heading reveals the generator and the single-date form inline and can be closed again.
- [ ] Opening "Add dates" moves focus into the revealed form; it works with the keyboard alone.
- [ ] The "Organizer actions" entry point, its dialog, its jump links, its client script and its locale keys are removed.
- [ ] "Export calendar" and "Refresh schedule check" are secondary buttons under the heading, above the dates.
- [ ] The sort control for date or availability is kept.
- [ ] E2E at 390×844 with twenty Proposed Dates reaches the add forms and the sharing links without scrolling through the list; tests for the removed dialog are deleted.
- [ ] "Add dates" stays available after an HTMX update.
