# 35: Join page: vote-option tooltips in the right place

**What to build:** The tooltips on the join page's vote options open where they belong and never cover what the Participant is reading. Found by the ux-reviewer in ticket 33 (see its `## Comments`).

**Blocked by:** None

**Status:** done

- [x] Phones (390 px, en and de): each option's tooltip opens next to its own option. Today the "No" tooltip opens at the card's start, far from the "No" option.
- [x] Desktop (1280 px): a focused option's tooltip doesn't cover the proposed date it belongs to.
- [x] The tooltips stay on screen at 360–1280 px (ticket 33's fix for the cut-off German tooltip keeps working).
- [x] Keyboard and screen-reader users still get the tooltip text; hover-only is not enough.
- [x] e2e at 390 and 1280 px asserting the tooltip is visible and doesn't overlap its option's date (bounding boxes); axe passes. Only affected baselines regenerated and looked at; ux-reviewer run on the vote view.

## Comments

2026-12-20 (implementation):
- **Placement:** every vote-option tooltip (date cards and the Set-all bar) opens **below** its own option at every width. It starts at the option's start edge, and the last option's tooltip ends at its end edge, so it stays inside the card at 360 px. Above the option it covered the date legend (1280) or the Set-all label, and a pinned Set-all bar would push it off the top. The phone rule from ticket 33 (open from the card's start) is gone. The `.radio` block padding keeps the tooltip clear of the focus ring; the Set-all buttons get an 8 px gap instead. Below the card, the tooltip fits in the gap before the next date (about 20 px clear). CSS only (`schedule.css`); the markup and `aria-describedby` are unchanged.
- **Set-all at 360 px, en:** "Yes / If necessary / No" wrapped "No" onto a second line, so its end-anchored tooltip ran off the screen's start (the ux-reviewer found it). Below 400 px the Set-all row's gap and the buttons' inline padding are smaller, and the three buttons fit on one line.
- **Two tooltips at once** (ux-reviewer): with one option focused and another hovered, both tooltips showed and overlapped. The hovered option's tooltip now hides the focused one's (`:has(.vote-option:hover)`). I let the pointer win, not focus, so that a mouse user who clicked "Yes" can still read "No" by hovering it. The screen reader gets every description either way.
- **Tests:** new e2e `Vote tooltips sit by their option` at 360 (de, en), 390 (de, en) and 1280 (de, en). For every option it checks the accessible description, then focuses the option and asserts that its tooltip is fully visible, on screen, horizontally by its option, and clear of the option, its date and the next date. The Set-all buttons get the same check, plus clear of their label. Axe runs too. A second test covers hover vs focus. No baseline changed: none shows a tooltip.
- **ux-reviewer** (vote view; 360/390/1280; en/de; pinned Set-all; keyboard): points 1, 2 and 4 pass. Point 3 failed for en at 360 (Set-all "No") and is fixed, see above. Slop Cop 0/14. Left open:
  - *Pre-existing:* Escape doesn't dismiss a tooltip (WCAG 1.4.13). With the new placement a date tooltip covers only the gap below its card. The exception is the pinned Set-all bar: there the tooltip covers the date row scrolled under the bar. Fixing it needs a small Escape handler; I didn't add one.
  - The date tooltip straddles the card's bottom border (about 9 px inside, 22 px below). It covers nothing readable, so I left it.

