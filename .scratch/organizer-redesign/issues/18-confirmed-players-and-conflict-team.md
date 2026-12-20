# 18: Confirmed players lock and the conflict list's home team

**What to build:** The user's answers to the open points of tickets 15 and 17. A Confirmed Postponement's rosters can't be changed from either captain's page, and the Venue Occupancy conflict list says which club team plays each conflicting match.

**Blocked by:** 15, 17.

**Status:** done

- [x] The Venue Occupancy conflict list (ticket 17) names the other home team as well as the opponent of each conflicting match (e.g. "8:15 PM Thun II vs Port"), so it can't be read as the user's own match. The home team is stored in the `venueOccupancy.matches` snapshot at check time (no extra scrape at render); snapshots stored before this change still render (fall back to today's "vs Port" line); session-store versioning (ADR-0028) is respected if the stored shape changes. The list's `aria-label` stays.
- [x] On a Confirmed Postponement the Opponent Captain page does not render its add-player form (the server already rejects it, ticket 15). Only that form changes; the rest of the Opponent page layout stays.
- [x] On a Confirmed Postponement removing a player is rejected by the server on both the Organizer and Opponent Captain routes (domain guard like `canChangeDatesAndPlayers` from 15), and the Remove buttons are not rendered there.
- [x] "How it works" stays in Confirmed, closed: no change (verify only).
- [x] Unit/handler/component specs for each branch; e2e where cheap (Opponent page in Confirmed: no add-player form, no Remove).

## Comments

2026-12-20 (implementation):
- **Conflict list:** `computeVenueOccupancy` stores `homeTeam` per match (`VenueMatch`, `venue-occupancy.ts`), taken from the scraped row at check time. The line uses the new key `venue_occupancy_match_teams` ("8:15 PM Thun II vs Port" / "20:15 Thun II gegen Port"); a match without `homeTeam` (snapshot stored before) keeps `venue_occupancy_match`. The field is optional and additive, so no schema-version bump or migration (ADR-0028: old blobs read as they are). With the fixtures the e2e line is "8:15 PM Ostermundigen vs Port" (club team of another league, same name as the user's team: that's what click-tt calls it).
- **Roster lock:** the Opponent players POST checks `canChangeDatesAndPlayers` before both branches, so remove answers 409 like add. The Organizer has no remove-player route and no Remove buttons (`TeamSection` lists names only, and "Players" isn't rendered in Confirmed since 15), so there was nothing to guard there. The domain `removePlayer` stays unguarded, like `addPlayer` in 15 (handler guard is the pattern).
- **Opponent page:** in Confirmed the roster lists names without Remove and without the add-player form; the invite link and the rest stay.
- **How it works:** verified on the Organizer page: closed in Confirmed (`open={status === 'Draft'}`). No change.
- **Tests:** domain spec (home team stored), component specs (home team line, legacy line, German), handler spec (remove → 409, no save), opponent component specs (open vs Confirmed roster), e2e `opponent-captain.e2e.ts` "keeps the roster read-only once the postponement is confirmed" (with axe), `clash-checks.e2e.ts` line updated. No baselines changed.
- **ux-reviewer, fixed:** error wording now "you can no longer change the roster" / "Du kannst die Aufstellung nicht mehr ändern"; the opponent's Confirmed note (`workflow_opponent_confirmed`) gives the reason the form is gone: "Voting and the roster are closed." / "Abstimmung und Aufstellung sind geschlossen." (em dash dropped).
- **Open points (ux-reviewer, outside this ticket, for the user):**
  - Opponent page in Confirmed still offers the Votable and Accepted toggles (and the schedule re-check); `setOpponentVotable`/`setAccepted` don't check the status, so the captain can un-accept the confirmed date. Lock them too?
  - Opponent "How it works" is `open={true}` in every status, so it is open in Confirmed (unless the user closed it). The decision said "stays closed, no change"; that holds for the Organizer page only. Close it in Confirmed on the opponent page too?
  - With no players, Confirmed shows an empty roster list (announced as 0 items). Not changed: the ticket keeps the rest of the layout.
  - German line "20:15 Thun II gegen Port" runs the time into the team name; optional separator "20:15 · Thun II gegen Port". Not changed.
  - Guidelines tension: "unavailable action stays visible and disabled" vs hiding Remove/the form in Confirmed (user decision). Maybe a carve-out: disable while the state can change, hide once final.
