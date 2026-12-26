# 12: Tooltips have an edge in forced colours

Status: needs-triage

**What to build:** In forced colours (Windows high contrast), a tooltip has a visible border.

**Seen on:** Vote page, forced colours: tooltips look like loose text over the card. Severity: low. Already on `main` before tickets 01 to 07 (UX review of the built pages, 2026-12-26).

**Cause:** Forced colours drop the background, and the tooltip has no border.

**Idea:** `border: 1px solid transparent` on the tooltip, like `.vote-status > p`.

**Blocked by:** None.

- [ ] In forced colours, every tooltip shows a border.

## Comments
