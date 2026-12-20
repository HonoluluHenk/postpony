# 18: Confirmed players lock and the conflict list's home team

**What to build:** The user's answers to the open points of tickets 15 and 17. A Confirmed Postponement's rosters can't be changed from either captain's page, and the Venue Occupancy conflict list says which club team plays each conflicting match.

**Blocked by:** 15, 17.

**Status:** ready-for-agent

- [ ] The Venue Occupancy conflict list (ticket 17) names the other home team as well as the opponent of each conflicting match (e.g. "8:15 PM Thun II vs Port"), so it can't be read as the user's own match. The home team is stored in the `venueOccupancy.matches` snapshot at check time (no extra scrape at render); snapshots stored before this change still render (fall back to today's "vs Port" line); session-store versioning (ADR-0028) is respected if the stored shape changes. The list's `aria-label` stays.
- [ ] On a Confirmed Postponement the Opponent Captain page does not render its add-player form (the server already rejects it, ticket 15). Only that form changes; the rest of the Opponent page layout stays.
- [ ] On a Confirmed Postponement removing a player is rejected by the server on both the Organizer and Opponent Captain routes (domain guard like `canChangeDatesAndPlayers` from 15), and the Remove buttons are not rendered there.
- [ ] "How it works" stays in Confirmed, closed: no change (verify only).
- [ ] Unit/handler/component specs for each branch; e2e where cheap (Opponent page in Confirmed: no add-player form, no Remove).
