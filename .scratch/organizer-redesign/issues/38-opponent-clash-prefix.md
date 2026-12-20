# 38: Opponent page clash chips say they are a Clash

**What to build:** The user's answer to an open question in ticket 37's `## Comments`: on the Opponent Captain page the red clash chips show only the game ("vs Solothurn, time not set"), so they never say they are a Clash. They get the same prefix as on the Organizer page, for timed and untimed games alike: en "Team schedule clash (home): vs Port, 20:00"-style lines, i.e. `clash_line_home` / `clash_line_away` around `gameLine()`, de "Überschneidung im Team-Spielplan (Heim): …". The side is the Opponent Captain's own team (home or away). Reuse the Organizer page's keys and chip markup (one shared component), no copy. The Organizer page's wording stays as it is (the user declined "Possible clash"). The chip still fits at 390 px in German.

Domain terms: Clash, Opponent Captain (`GLOSSARY.md`); avoid "conflict".

**Blocked by:** None

**Status:** done

- [x] Component spec: the Opponent page's clash chip reads "Team schedule clash (away): 7:00 PM vs Own Opp" / "…: vs Own Opp, time not set" (timed and untimed, en and de); the side follows the Opponent Captain's team.
- [x] Organizer and Opponent pages render the clash chip through one shared component.
- [x] e2e on the Opponent page asserts the chip text as the user sees it (by role/name); axe passes.
- [x] The German chip fits at 390 px.
- [x] Only affected baselines regenerated and looked at.
- [x] ux-reviewer has checked the Opponent page (Voting, 1280 and 390 px, en and de).

## Comments

2026-12-20 (implementation):
- **Shared chip:** `ClashChip` (`proposed-dates-section.tsx`) takes the team and the Clash, picks `clash_line_home`/`_away` from a table keyed by `Team`, and wraps `gameLine()`. The Organizer page renders its home and away lines through it (same markup as before), and so does the Opponent page with `opponentTeam(session)`. No new locale keys. The Organizer wording is unchanged.
- **Tests:** `opponent-page.spec.tsx` now expects the prefixed chip (away side, home side when the Opponent Captain plays at home, de, untimed en/de). The old spec "without a home/away side prefix" is gone, because the user's decision reverses it. e2e: `opponent-captain.e2e.ts` asserts "Team schedule clash (away): 1:00 PM vs Bern" and "…: vs Solothurn, time not set" inside the "Schedule clash" row groups, and that there is no "(home)" chip. New `responsive.e2e.ts` test: the German chip "Überschneidung im Team-Spielplan (Gast): 13:00 gegen Bern" stays inside its row at 390 px with no horizontal overflow. axe passes.
- **Baselines:** none affected. There is no Opponent page baseline, and the Organizer markup is byte-identical. The full e2e run compared every baseline green.
- **ux-reviewer** (Opponent, Voting, 390/1280, en/de): no must-fix. The German chips wrap to 2 lines at 390 px and fit. At 320 px the untimed chip goes to 3 lines, still with no overflow. Contrast is 5.66:1.
- **Open, for the user (not done, out of scope):**
  - Reviewer should-fix: the clean date's "No other games" chip still shows on the Opponent page (rule: no chip for "all clear"). This was already raised in ticket 37's open points.
  - Reviewer question: on the Opponent page every chip names the captain's own side, so "(away)"/"(Gast)" adds nothing there, and a captain may not think of their team as "Gast". The decision says to keep the Organizer wording word for word, so it stays.
  - Nit: the en untimed chip at 390 px orphans "set" on line 2. `text-wrap: pretty` on `.chip` would balance it on both pages.
  - Outside this ticket: "How it works" is open by default with a tip, and the status chip sits below it instead of under the h1 (also listed in ticket 37).

- 2026-12-20, ticket 41: the Opponent page's "No other games" chip stays by user decision (it says the check ran); the Organizer rows now show it too. Open point closed.
