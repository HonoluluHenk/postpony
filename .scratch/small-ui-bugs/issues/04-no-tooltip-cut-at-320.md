# 04: The "No" tooltip is readable at 320 px

Status: needs-triage

**What to build:** On the vote page, the tooltip of "No" ("I don't have time") is visible in full at 320 px.

**Seen on:** Vote page, English, at 320 px. 360 px and wider is fine (UX review of the focus ring fix, 2026-12-25). Severity: low.

**Cause:** "No" wraps to a line of its own, at the left edge. The last option's tooltip is aligned to the option's right edge (`.vote-option:last-child > .tooltip` in `src/public/assets/css/schedule.css`), so it opens to the left and starts 33 px outside the screen.

**Blocked by:** None of its own. It is fixed on the branch of 06 (`06-layout-check-on-every-page.md`), which waits for htmx 4.

- [ ] At 320 px in English and German, the tooltips of all three options are fully on the screen.
- [ ] At 360 px and wider, they stay inside the card as today.

## Comments
