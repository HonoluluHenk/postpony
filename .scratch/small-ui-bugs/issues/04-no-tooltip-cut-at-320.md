# 04: The "No" tooltip is readable at 320 px

Status: done

**What to build:** On the vote page, the tooltip of "No" ("I don't have time") is visible in full at 320 px.

**Seen on:** Vote page, English, at 320 px. 360 px and wider is fine (UX review of the focus ring fix, 2026-12-25). Severity: low.

**Cause:** "No" wraps to a line of its own, at the left edge. The last option's tooltip is aligned to the option's right edge (`.vote-option:last-child > .tooltip` in `src/public/assets/css/schedule.css`), so it opens to the left and starts 33 px outside the screen.

**Blocked by:** None of its own. It is fixed on the branch of 06 (`06-layout-check-on-every-page.md`), which waits for htmx 4.

- [x] At 320 px in English and German, the tooltips of all three options are fully on the screen.
- [x] At 360 px and wider, they stay inside the card as today.

## Comments

- Done on 2026-12-26. Below 400 px the three options stay on one line in English and German: less gap, less card padding and 2 px less before each label. A smaller gap alone was not enough in English. With enlarged text the last option can still wrap; it then fills the line, so its tooltip ends inside the card.
- Side effect: the empty space beside "No" also opens its tooltip on hover, below 400 px.
- Evidence: `layout.e2e.ts` was red by 53.5 px at 320 px in English. Green now.

- 2026-12-26: the tighter vote options apply below 360 px only (UX review of the built pages). From 360 px they look as before.
