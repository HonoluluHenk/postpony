# 12: Tooltips have an edge in forced colours

Status: done

**What to build:** In forced colours (Windows high contrast), a tooltip has a visible border.

**Seen on:** Vote page, forced colours: tooltips look like loose text over the card. Severity: low. Already on `main` before tickets 01 to 07 (UX review of the built pages, 2026-12-26).

**Cause:** Forced colours drop the background, and the tooltip has no border.

**Idea:** `border: 1px solid transparent` on the tooltip, like `.vote-status > p`.

**Blocked by:** None.

- [x] In forced colours, every tooltip shows a border.

## Comments

- Done on 2026-12-27 with one rule for all tooltips in `style.css`: availability band heading, "Refresh schedule check", vote options and "Set all".
- Evidence: `layout.e2e.ts`, "every kind of tooltip has an edge in forced colours", was red for the band heading and the refresh button, where it stopped; green now for these and the vote page. The layout check on every page stays green. Looked at in forced and normal colours at 320, 390 and 1280 px.
- Found on the way, not part of this ticket: the tooltip of an availability band ("Not playable (2)", sorted by availability) starts 23 px left of the screen at 320 and 390 px. The border does not move it. Fixed on the same branch: it opens from the left edge of its label, and the layout check now sorts by availability too.
