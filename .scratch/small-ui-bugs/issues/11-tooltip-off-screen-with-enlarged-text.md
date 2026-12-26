# 11: The "No" tooltip stays on the screen with enlarged text

Status: needs-triage

**What to build:** With 200 % text, the tooltip of a wrapped last vote option is visible in full.

**Seen on:** Vote page, English, 640 px with 200 % text: the tooltip runs off the left edge. Severity: low. Already on `main` before tickets 01 to 07 (UX review of the built pages, 2026-12-26).

**Cause:** The tooltip ends at the end edge of its option, and the wrapped option is at the start of the line. Below 360 px the last option grows, which avoids this.

**Idea:** Align the last tooltip to the start when its option wraps.

**Blocked by:** None.

- [ ] At 320, 390 and 640 px with 200 % text, all three tooltips are fully on the screen.

## Comments
