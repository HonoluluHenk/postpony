# 38: Opponent page clash chips say they are a Clash

**What to build:** The user's answer to an open question in ticket 37's `## Comments`: on the Opponent Captain page the red clash chips show only the game ("vs Solothurn, time not set"), so they never say they are a Clash. They get the same prefix as on the Organizer page, for timed and untimed games alike: en "Team schedule clash (home): vs Port, 20:00"-style lines, i.e. `clash_line_home` / `clash_line_away` around `gameLine()`, de "Überschneidung im Team-Spielplan (Heim): …". The side is the Opponent Captain's own team (home or away). Reuse the Organizer page's keys and chip markup (one shared component), no copy. The Organizer page's wording stays as it is (the user declined "Possible clash"). The chip still fits at 390 px in German.

Domain terms: Clash, Opponent Captain (`GLOSSARY.md`); avoid "conflict".

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Component spec: the Opponent page's clash chip reads "Team schedule clash (away): 7:00 PM vs Own Opp" / "…: vs Own Opp, time not set" (timed and untimed, en and de); the side follows the Opponent Captain's team.
- [ ] Organizer and Opponent pages render the clash chip through one shared component.
- [ ] e2e on the Opponent page asserts the chip text as the user sees it (by role/name); axe passes.
- [ ] The German chip fits at 390 px.
- [ ] Only affected baselines regenerated and looked at.
- [ ] ux-reviewer has checked the Opponent page (Voting, 1280 and 390 px, en and de).
