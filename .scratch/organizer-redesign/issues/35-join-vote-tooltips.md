# 35: Join page: vote-option tooltips in the right place

**What to build:** The tooltips on the join page's vote options open where they belong and never cover what the Participant is reading. Found by the ux-reviewer in ticket 33 (see its `## Comments`).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Phones (390 px, en and de): each option's tooltip opens next to its own option. Today the "No" tooltip opens at the card's start, far from the "No" option.
- [ ] Desktop (1280 px): a focused option's tooltip doesn't cover the proposed date it belongs to.
- [ ] The tooltips stay on screen at 360–1280 px (ticket 33's fix for the cut-off German tooltip keeps working).
- [ ] Keyboard and screen-reader users still get the tooltip text; hover-only is not enough.
- [ ] e2e at 390 and 1280 px asserting the tooltip is visible and doesn't overlap its option's date (bounding boxes); axe passes. Only affected baselines regenerated and looked at; ux-reviewer run on the vote view.

## Comments
