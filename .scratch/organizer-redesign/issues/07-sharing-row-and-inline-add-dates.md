# 07: Sharing row and inline "Add dates"

**What to build:** In Voting the Organizer finds the two sharing links as a compact row above the dates, and adds dates from a button at the "Proposed dates" heading that opens the forms inline. The "Organizer actions" dialog is gone.

**Blocked by:** 06.

**Status:** done

- [x] The Organizer team's Participant join link and the Opponent Captain link render as one compact row above the Proposed Dates, each named for whom it is for and paired with a copy button.
- [x] The other team's Participant join link is still not shown; the explanatory note under the links is removed.
- [x] An "Add dates" control next to the "Proposed dates" heading reveals the generator and the single-date form inline and can be closed again.
- [x] Opening "Add dates" moves focus into the revealed form; it works with the keyboard alone.
- [x] The "Organizer actions" entry point, its dialog, its jump links, its client script and its locale keys are removed.
- [x] "Export calendar" and "Refresh schedule check" are secondary buttons under the heading, above the dates.
- [x] The sort control for date or availability is kept.
- [x] E2E at 390×844 with twenty Proposed Dates reaches the add forms and the sharing links without scrolling through the list; tests for the removed dialog are deleted.
- [x] "Add dates" stays available after an HTMX update.

## Comments

- **Markup:** the sharing row is `section.edit-section.sharing-row` (h2 "Sharing links", kept per the 04 hand-off) with the two links; each copy button is named after its link ("Copy to clipboard · My team invitation link (…)", via `controlNameWithDate`). `organizer_join_note` deleted. On phones the row is a grid with the copy buttons in one right-hand column; on desktop one line.
- **"Add dates":** a disclosure button (`aria-expanded`, `aria-controls="add-dates-panel"`) in `.rail-head` next to the "Proposed dates" h2. The panel under the heading holds the generator (h3) and the single-date form (h3) plus the single-date success line; a hairline closes it, then list actions, sort, dates. `initDisclosureButtons` (`ui.js`, delegated on `document`) toggles `hidden` and focuses the first visible field (From). No `<details>`: a summary cannot sit on the heading's line while its content flows under it.
- **Open state across swaps:** server-rendered. Closed by default; open when `addDatesOpen` is set (every `proposed-dates-post.ts` response, success or error, so results stay visible and HTMX restores focus by id) or when no date is left (keeps 05's "Voting with 0 dates offers the add forms"; layout question still open). Other swaps (votable, sort, delete) render it closed; the button keeps working.
- **Removed:** Organizer actions button, dialog, jump links, `initOrganizerActionNavigation`, `initRedesignDisclosures` (players no longer collapse on phones; they are last now), `.organizer-actions*` CSS, the `side-details` class, keys `organizer_actions`/`organizer_join_note`, `organizer-actions-add-date.e2e.ts`. New `organizer-add-dates.e2e.ts` (20 dates at 390×844, keyboard, HTMX, add keeps open, failed Generate, German, Confirmed). `EditPage.addProposedDate` opens "Add dates" when closed; `openGenerateForm` replaced by `openAddDates`.
- **Copy:** `add_dates` en "Add dates", de "Termine hinzufügen" (ux-reviewer: "Termine vorschlagen" was one letter off the submit "Termin vorschlagen").
- **ux-reviewer, fixed:** panel end was unclear (hairline added); venue select in the generator wrapped its value at 1280 (field now fills the row, value ellipsized; also affects Draft, baseline within tolerance); copy buttons ragged on phones (grid); icon before "Proposed date added" dropped.
- **Open question for the user (ux-reviewer):** the toggle keeps the label "Add dates" when open and only the chevron flips (common disclosure practice; screen readers announce expanded/collapsed). Switch to "Close" when open? Reviewer also floated dropping the "Sharing links" h2; kept per the 04 hand-off.
- Without JS the panel can't be opened; the add forms already need JS (hx-post only).
- Baselines regenerated: `organizer-{voting,confirmed}-{phone,desktop}`, `edit-with-votes`.
- **Update (ticket 10):** "open when no date is left" is gone: deleting the last date now returns to Draft (ADR-0030), so the panel is open only for `addDatesOpen`.
