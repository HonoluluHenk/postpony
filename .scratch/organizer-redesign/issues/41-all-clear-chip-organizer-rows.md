# 41: All-clear chip on the Organizer's date rows

**What to build:** A decision of grilling ticket 30 (see its `## Answer`, "Beyond the six fixes"). When the team schedule check ran for a Proposed Date and neither team has a Clash, the Organizer's date row shows one neutral chip, "No other games", the chip the Opponent Captain page already shows. The user's reason: the chip tells the Organizer that the system ran a check. This reverses ticket 08's chip decision ("chips appear only when something is wrong or unknown") and the guideline "No chip for all clear" in `docs/ux-guidelines.md`.

The prototype shows it: branch `prototype/opponent-confirmed` (commit `c6d4250`), `npm run dev`, `/prototype-30/seed`, page "Organizer · Voting". Throwaway code; rebuild it properly.

Domain terms: Clash, Venue Occupancy, Proposed Date (`GLOSSARY.md`); avoid "conflict".

**Blocked by:** None

**Status:** done

- [x] Organizer date row, checked and no Clash on either team: one neutral chip with the Opponent page's text (`clash_check_clean`) and markup, through one shared component. In Voting and in the Confirmed history ("Other proposed dates").
- [x] A Clash on either team: the red clash chips as today, and no all-clear chip.
- [x] Never checked: "Team schedule: not checked" as today.
- [x] Venue Occupancy is unchanged: a chip only for "not checked" and at the limit, no all-clear chip.
- [x] The Opponent Captain page is unchanged: its "No other games" chip stays, in Voting and in the history. This closes the open point about that chip in tickets 37 and 38.
- [x] `docs/ux-guidelines.md`: the rule "Show exceptions, not the normal state" is rewritten so that a checked and clear team schedule shows one neutral chip, with the reason. ADR-0030 gets a dated note that this part of the UI direction was reversed, and why.
- [x] Component specs for the three states (clear, Clash, not checked) on the Organizer row. e2e: `organizer-date-row.e2e.ts` expects the chip on the clear date, by its text. axe passes.
- [x] The German chip fits in the row at 390 px, next to a "not checked" occupancy chip.
- [x] Only the affected baselines are regenerated and looked at (Organizer Voting and Confirmed). The ux-reviewer has checked the Organizer page (Voting and Confirmed, 1280 and 390 px, en and de).

## Comments

- 2026-12-20, implemented: `ClashCheckCleanChip` (shared with the Opponent page) on the Organizer rows. Regenerated baselines: `organizer-voting-desktop`/`-phone` and `postponement-editing` `edit-with-votes` (it shows Organizer Voting rows too); the Confirmed baselines did not change (history disclosure closed). ux-reviewer: no must-fix or should-fix at 390/1280 px, en/de, Voting and Confirmed.
- **Decided (user, 2026-12-20): keep "No other games"**, no "Team schedule" prefix. Was asked: the chip text "No other games" / "Keine anderen Spiele" is the only team schedule chip without the "Team schedule" prefix; next to "Belegung am Austragungsort: nicht geprüft" it can read as "the hall is free". The ux-reviewer asks whether to change it on both pages to "Team schedule: no other games" / "Spielplan: keine anderen Spiele". Kept as the ticket asked.
