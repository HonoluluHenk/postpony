# 14: Confirmed view follow-ups

**What to build:** The user's answers to the questions ticket 10 left open. Once Confirmed, the Organizer's page only offers what still makes sense: the calendar export holds the result alone, and the history can no longer be edited by accident.

**Blocked by:** 10.

**Status:** done

- [x] In Confirmed, the Organizer's calendar export (`/edit/:id/calendar.ics`) contains only the confirmed Proposed Date. Participants' export behaviour stays unchanged unless it shares code that makes that impossible (then keep the change confined to the Organizer route and note it).
- [x] In Confirmed, "Add player" (the add-player forms) is not rendered; the player lists stay.
- [x] In Confirmed, the rows under "Other proposed dates" show no Hide/Show and no Delete.
- [x] After a reopen, the head note is enough: no marker on the formerly confirmed date (verify, likely nothing to do).
- [x] E2E covers the export content (or a handler test if e2e can't read the .ics cheaply), and the absence of add-player/Hide/Delete in Confirmed; component specs cover the branches.

## Comments

- **Export:** `buildIcal` is shared with the Participants' export, so the narrowing lives in `handleEditIcalGet` (Confirmed → only the confirmed date goes into `buildIcal`); `src/lib/ical.ts` and the Participants' export are unchanged. The Confirmed "Export as calendar (.ics)" button now shows only when the confirmed date exists and is votable (before: any votable date), so it never offers an empty calendar.
- **Add player:** `TeamSection` got `readOnly` (set in Confirmed): rosters only. Per ux-reviewer, a read-only team without players is left out, and the whole "Players" section when both rosters are empty (the scrape can leave the opponent roster empty).
- **History rows:** in Confirmed the rows render no `.date-actions` at all; `DateActions` lost its `confirmed` prop.
- **After reopen:** verified, nothing to do. `confirmedRow()` resolves only while Confirmed, no row marks the formerly confirmed date; the e2e checks both rows after a reopen.
- **Tests:** handler spec (one VEVENT, the confirmed one), component specs (read-only roster, empty roster, no players section, no row actions, export link gone without the confirmed date), `organizer-confirmed.e2e.ts` (no Hide/Show/Delete in history, rosters without "Add player", the .ics holds only the confirmed date as CONFIRMED). No baseline changed (the affected parts sit in closed disclosures).
- **Open points (ux-reviewer, outside this ticket):**
  - The server still accepts add-player, Hide/Show and Delete in Confirmed (`players-post.ts`, `proposed-date-visibility-post.ts`, `proposed-date-delete-post.ts`, `setVotable`); only the UI is gone. A stale tab or hand-made request could hide the confirmed date, which now also removes the export button. Question for the user: reject these in Confirmed?
  - In Confirmed, "Votes by player" lists the same players as "Players"; the reviewer asks whether the rosters are still needed there (user decided to keep them).
  - History rows still say "Opponent captain: not accepted yet" in Confirmed ("yet" reads as pending): a wording question, not changed here.
- Slop Cop (by the reviewer): 7 "Clean"; `faq_accordion` on the disclosures is a false positive.
