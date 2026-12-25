# 01: Date rows do not show through the pinned "Set all" bar

Status: needs-triage

**What to build:** When a Participant scrolls the vote page, the pinned "Set all" bar covers the date rows under it. Today the row's radio circles are drawn on top of the bar's buttons, and the row's date shows behind the "Set all" label.

**Seen on:** Vote page, scrolled, at 320, 360 and 390 px, in English and German (UX review of the focus ring fix, 2026-12-25). Severity: medium.

**Cause (from the CSS, no fix tested):**

- Circles: BeerCSS gives the radio circle `z-index: 1`. `.vote-set-all` (`src/public/assets/css/schedule.css`) also has `z-index: 1`. The rows come later in the document, so they win.
- Date: the bar's legend sits on its top border, so half of the label is above the bar's background. The bar also pins 8 px below the top of the screen, and rows stay visible in that gap. A higher `z-index` alone does not fix this part.

**Blocked by:** htmx 4 on `main` (`.scratch/htmx-4/`, decided with the user, 2026-12-26). Its ticket 02 changes the "Set all" bar.

- [ ] With a date row under the pinned bar, no part of the row is visible on the bar or behind its label, at 320, 390 and 1280 px.
- [ ] The bar still pins while scrolling, and stays in the flow with reduced motion.
- [ ] The tooltips of the bar and of the date rows still show in full.

## Comments
