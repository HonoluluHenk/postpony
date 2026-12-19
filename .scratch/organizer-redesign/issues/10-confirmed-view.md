# 10: Confirmed view

**What to build:** Once a date is confirmed, the Organizer's page leads with the result: the confirmed date is the heading and the main action is putting it in the calendar.

**Blocked by:** 09.

**Status:** done

- [x] In Confirmed the confirmed date is the `h1`; the match-up is on the line beneath it.
- [x] Calendar export is the only filled button; "Reopen" is a secondary button.
- [x] The other Proposed Dates and the votes sit in closed sections.
- [x] No add-date controls are rendered in Confirmed.
- [x] After a reopen the page shows that the Postponement was reopened and returns to the Voting view.
- [x] E2E covers confirming, the Confirmed page content and reopening; the Confirmed baselines at both widths are updated.

## Comments

- **Confirmed head:** the confirmed date is the `h1` (`datePartsLine`, the page's one date format; midnight stays "12:00 AM" by user decision), then the match-up (`p.edit-head-matchup`), the own team's vote dots for that date (same `VoteDots` disclosure as the rows), then "Originally <original date>" (new key `originally`; the label appears only in Confirmed, where two dates share one format), status and reopen count. If the confirmed date was deleted (only via a hand-made request), the match-up stays the `h1`. `confirmedProposedDateId` is now part of `EditPartialsData`; `confirmedRow()` resolves it.
- **Confirmed grid:** `div.confirmed-actions` first: "Export as calendar (.ics)" filled (`ExportCalendarLink primary`) and a bordered Reopen. The confirm-clash warning moved from the rail to just under them (the rail is closed in Confirmed). Then sharing links, a closed `details#proposed-dates-management` "Other proposed dates" (new key `other_proposed_dates`; rows without the confirmed date, no sort control, no schedule refresh, no export; left out when only the confirmed date exists), "Votes by player", "Players". The export icon is gone in every status (ux guideline: no icon beside text that says it), which changed the Voting baselines.
- **Focus:** the Confirmed grid carries `data-focus-heading="#edit-head h1"`; `initFocusManagement` uses it as the fallback, so focus lands on the confirmed date after confirming (it went to a heading inside a closed section).
- **Reopen:** returns to the Voting view through the existing OOB head/"How it works" re-send; the head shows "Reopened N time(s)" and the status announces "Postponement reopened". No row marks the formerly confirmed date.
- **User decisions applied:**
  - Back to Draft is a domain change: `deleteProposedDate` moves a Voting Postponement with no dates left to Draft (Confirmed keeps its status). Recorded in ADR-0030, GLOSSARY.md (operations and Status) and arc42 05/06. The Voting empty state ("No dates have been proposed yet." and the open-when-empty "Add dates" panel) is gone; tickets 05/07 have an update note, and `organizer-draft.e2e.ts` now checks the return to Draft without a reload.
  - A date only the Opponent Captain hid is dimmed (`date-row--hidden`), without the Organizer's "Hidden" mark; the row keeps "Opponent captain: hidden" as the text cue.
  - Venue Occupancy below its limit, or without one, gets no chip; only `count >= limit` shows the error chip. `.chip--warn` and the `--chip-warn-*` tokens were removed (also from the css-styling skill table). The e2e for a single date at a busy venue now checks there is no chip; the at-limit generator e2e still covers the chip.
  - Midnight original time: unchanged.
- **Tests:** component specs for the Confirmed head, actions, closed history, fallbacks, focus attribute; domain specs for back-to-Draft; handler spec for the delete-last partial (Draft view + OOB head); browser spec for the focus fallback. New `organizer-confirmed.e2e.ts` (confirm → h1 focused, "Originally", head dots, one filled button at 390 and 1280, closed history without the confirmed date, no add-date controls, axe; Reopen → Voting, reopened note and announcement, axe). `focus-management.e2e.ts` now expects the h1 after confirming. Baselines regenerated: `organizer-confirmed-{phone,desktop}` (now with two dates), `organizer-voting-{phone,desktop}`, `edit-with-votes`.
- **ux-reviewer, fixed:** sort/refresh in the history section, missing vote dots on the confirmed date, unlabelled second date, extra 16 px above the sharing row after the actions (a BeerCSS sibling margin; `.confirmed-actions + *` resets it), download icon.
- **ux-reviewer, left open:**
  - The calendar export in Confirmed still contains every votable date (the confirmed one as CONFIRMED, the others TENTATIVE), so the main action also puts unchosen dates in the calendar. `buildIcal` is shared with the participants' export and the spec says no API changes (exploration Gotcha 13), so I didn't change it. **Question for the user:** export only the confirmed date once Confirmed?
  - "Reopened 1 time(s)" plural wording: copy pass (11).
  - Questions for the user: keep "Add player" in Confirmed? Keep Hide/Delete on history rows (Hide still matters while the export includes votable dates)? Mark the formerly confirmed date after a reopen, or is the head note enough for story 63?
- Slop Cop (by the reviewer): 7 "Clean"; its `faq_accordion` flag on the disclosures is a false positive.
