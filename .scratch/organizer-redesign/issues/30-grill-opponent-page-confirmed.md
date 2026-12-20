# 30: Grill: the Opponent Captain page after confirmation

**Type:** grilling

**What to decide:** Which of the ux-reviewer's open points on the Opponent Captain page (ticket 27, `## Comments`) to fix, and how. The output is a set of decisions under `## Answer` plus follow-up tickets.

**Start with a prototype:** before the grilling, build a throwaway prototype (`prototype` skill) of the Opponent Captain page with **all** the fixes below applied (Voting and Confirmed, 1280 and 390 px), so each question is answered while looking at the result, not in the abstract. The prototype is not merged.

**Blocked by:** None

**Status:** done

## Fixes the prototype shows (recommendations, not decisions)

1. **Venue of the confirmed date:** it appears nowhere since ticket 27 took the confirmed row out of the list. Show it in the head, under the match-up.
2. **Calendar export in Confirmed:** the page has no filled button and no export. Add the same confirmed-only calendar export as the Organizer page, as the page's only filled button.
3. **Clash chips in the history:** chips such as "No other games" on the "Other proposed dates" rows can be stale once Confirmed. Hide them there, on both pages (shared `confirmed-history.tsx`).
4. **Roster in Confirmed:** the read-only roster is the biggest block on the page. Collapse it (closed disclosure).
5. **"How it works" in Confirmed:** drop it on both pages.
6. **Voting styles:** in Voting the `h1` (team name) is barely bigger than the `h2`s, and the page lacks the Organizer page's styling (condensed tabular numbers, body size). Use the Organizer page's styles in Voting too.

## Questions to grill

1. Which of fixes 1–6 to keep, change or drop?
2. Fixes 3 and 5 change the Organizer page too. Is that wanted?
3. Fix 6 changes the Voting view, which tickets 19 and 27 kept unchanged. Is that wanted?
4. Anything the prototype shows that should go into the same follow-up ticket?

## Answer

Grilled on 2026-12-20, each question answered while looking at the prototype (branch `prototype/opponent-confirmed`, commit `c6d4250`, never merged). To look at it again: check the branch out in a worktree, run `npm run dev`, open `/prototype-30/seed`. The black bar toggles each fix through `?fixes=`; the default view is the decided state.

### The six fixes (question 1)

1. **Venue of the confirmed date: kept.** One line under the match-up with the venue's full name, address, postal code and city (the text the calendar export uses as LOCATION).
2. **Calendar export in Confirmed: kept.** The Opponent page's only filled button, under the head. It gets its own route, `GET /opponent/:id/calendar.ics`, guarded by the Opponent Captain password, holding only the confirmed date. The link inside the file leads to the Opponent Captain's team's join page, not to the Opponent page: calendar entries get forwarded, and the Opponent page's URL carries the captain password.
3. **Clash chips in the history: dropped.** The rows in "Other proposed dates" render the way they did before confirming: all chips as in Voting, on both pages. The closed disclosure and the removed row actions stay as they are.
4. **Roster in Confirmed: changed.** Not collapsed. The confirmed head shows the team's votes on the confirmed date by name, always in view (see "Beyond the six fixes"); with that, the roster section is not rendered in Confirmed, and the team's invite link moves into a "Sharing links" section as on the Organizer page. The Voting roster is unchanged.
5. **"How it works" in Confirmed: dropped.** Both pages keep the block as it is (the ticket 18 decision stands).
6. **Voting styles: kept.** The Opponent page takes the Organizer page's surface and section styles in Voting and Confirmed.

### Side effects on the Organizer page (question 2)

- Fix 3 and fix 5 are dropped, so neither changes the Organizer page.
- The Organizer page changes through two other decisions: its Confirmed head gets the venue line and the votes by name (below), and its date rows get the all-clear chip (below).

### The Voting view (question 3)

Wanted. Fix 6 changes the Opponent page's Voting view: styles only, no new layout. The Voting head (team name as the `h1`, status card) stays until the Opponent page's redesign.

### Beyond the six fixes (question 4)

- **Venue in the Organizer head too.** The Organizer page had the same gap; both pages show the venue line through the shared head code.
- **Votes by name in the confirmed head, on both pages.** The head lists the team's players, one per line: vote dot, name, vote word. Always visible, no disclosure, no dot summary row, no "N/M voted" count. On the Organizer page it shows the Organizer's own team only and replaces the head's expandable dot row; the opponent's votes by name stay in "Votes by player". On the Opponent page it shows the Opponent Captain's team and replaces the text tally in the head. Reason (user): the result's votes must always be in view. Tried and rejected in the prototype: the roster with a dot per player (Opponent page), a "Players" section on the Organizer's Confirmed page, the names on one wrapping line.
- **Status in the head's meta line** on the Opponent page in Confirmed ("Originally …", status chip), as the Head pattern in `docs/ux-guidelines.md` has it; the separate status card goes in Confirmed.
- **All-clear chip stays, and comes back on the Organizer page.** "No other games" stays on the Opponent page, and the Organizer's date rows get the same chip when both teams are checked and clear. Team schedule only; Venue Occupancy keeps its chips (not checked, at the limit). Reason (user): the chip tells the user that the system ran a check. This reverses ticket 08's chip decision and the guideline "No chip for all clear" (`docs/ux-guidelines.md`), and it closes the open point "the clean chip still shows on the Opponent page" in tickets 37 and 38.
- **Calendar exports.** Found while building: the players' export still holds every Proposed Date with vote links in Confirmed, and every export carries a link to `/edit/<id>` without a password, which answers 403. Decision: in Confirmed the players' export holds only the confirmed date; every export links to the join page of the team it was exported for. The Organizer export route stays without a password although its file will then carry the Organizer team's invitation token (user decision, risk accepted).

### Follow-up tickets

- **40** Confirmed pages follow-up: the shared head (venue, votes by name) and the Opponent page changes.
- **41** All-clear chip on the Organizer's date rows, with the guideline and ADR note.
- **42** Calendar exports: confirmed date only, working links. Blocked by 40.
