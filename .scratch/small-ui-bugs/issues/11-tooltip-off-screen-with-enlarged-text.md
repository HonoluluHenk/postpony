# 11: The "No" tooltip stays on the screen with enlarged text

Status: done

**What to build:** With 200 % text, the tooltip of a wrapped last vote option is visible in full.

**Seen on:** Vote page, English, 640 px with 200 % text: the tooltip runs off the left edge. Severity: low. Already on `main` before tickets 01 to 07 (UX review of the built pages, 2026-12-26).

**Cause:** The tooltip ends at the end edge of its option, and the wrapped option is at the start of the line. Below 360 px the last option grows, which avoids this.

**Idea:** Align the last tooltip to the start when its option wraps.

**Blocked by:** None.

- [x] At 320, 390 and 640 px with 200 % text, all three tooltips are fully on the screen.

## Comments

- Done on 2026-12-27 with one rule for every width instead of an alignment that depends on wrapping: the last option takes the room beside it, up to 8rem (a bit more than its tooltip), and its tooltip still ends at the option's end edge. It replaces the rule for widths below 360 px.
- The empty space beside "No" does not react to the pointer, now also below 360 px (the side effect noted in 04 is gone).
- At 390 and 1280 px with normal text the tooltip of "No" now opens below and to the right of its option, over less of "If necessary" than before.
- Tooltips of a vote option are at most 75 % of the screen wide (before: 80 %): at 320 px with 200 % text, "If necessary" ended up to 9 px past the right edge.
- Evidence: `join-voting.e2e.ts`, "Vote tooltips at the edges of the screen", all three tooltips of a date and of "Set all", German and English. Red at 320, 390 and 640 px with the root font size at 200 % (up to 61 px past the left edge), green now.
