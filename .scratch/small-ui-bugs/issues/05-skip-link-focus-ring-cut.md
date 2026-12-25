# 05: Show the whole focus ring of "Skip to main content"

Status: needs-triage

**What to build:** When "Skip to main content" has keyboard focus, its focus ring is visible on all four sides.

**Seen on:** Every page, first press of Tab (UX review of the focus ring fix, 2026-12-25). Severity: low.

**Cause:** On focus, `.skip-link` (`src/public/assets/css/style.css`) sits at the top left corner of the screen (`inset-block-start: 0`), so the top and left sides of the ring are outside the screen.

**Idea, not tested:** A small inset from the corner, at least as wide as the ring.

**Blocked by:** None.

- [ ] The ring is visible on all four sides at 390 and 1280 px.
- [ ] Without focus, the link stays hidden.

## Comments
