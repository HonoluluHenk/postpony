# 09: Votes and players

**What to build:** The Organizer sees their team's availability on each date at a glance, can tap the dots to see who voted what for that date, and can open one table to follow a player across all dates. Player lists move out of the way.

**Blocked by:** 08.

**Status:** ready-for-agent

- [ ] Each Proposed Date shows one dot per player of the Organizer's team, coloured by vote, with a count and a text alternative.
- [ ] Activating the dots line lists the Organizer team's players with their votes for that date, inline; it works with the keyboard.
- [ ] One closed "Votes by player" section below the dates holds a date-by-player table per team and replaces the three separate vote sections.
- [ ] The Opponent's votes by name appear in that table only.
- [ ] Non-voters and players who have not joined stay identifiable.
- [ ] Both teams' player lists and the add-player forms sit in one closed "Players" section at the bottom; "Add player" is a secondary button with a visible field label.
- [ ] The table is usable at 390 px.
- [ ] E2E covers the expansion, the table for both teams and adding a player; the axe matcher passes with the sections open.
