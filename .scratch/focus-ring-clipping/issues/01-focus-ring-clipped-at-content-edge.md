# 01: Show the whole focus ring at the content edge

Status: needs-triage

**What to build:** A control that starts at the left edge of the content column shows its complete focus ring. Today `main.responsive { overflow-x: clip }` (`src/public/assets/css/style.css`) cuts off the ring's left side.

**Seen on:** "Refresh schedule check" on the Organizer page at 390 px and on the opponent page at 390 px and 1280 px (UX review of `schedule-check-times`, 2026-12-22). Every other control at that edge is probably affected too.

**Blocked by:** None.

- [ ] The focus ring is visible on all four sides at 390 px and 1280 px on both captain pages.
- [ ] No page scrolls horizontally, and the sticky vote bar still sticks (the reasons for `overflow-x: clip`).

## Comments

- Idea from the review, not tested: `overflow-clip-margin` of about 8 px on `main`. Check first that it works together with `overflow-x: clip` alone.
- The clipping is older than `schedule-check-times`; the user moved it out of that change on 2026-12-22.
