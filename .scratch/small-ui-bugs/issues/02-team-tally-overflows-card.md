# 02: The team tally stays inside its date card

Status: done

**What to build:** On the opponent page the line "Stimmen der Mannschaft Thun: 0 (0/0/0)" (`.team-tally`) stays inside its date card and is readable in full.

**Seen on:** Opponent page in Voting and Confirmed, German, at 320 and 360 px (UX review of the focus ring fix, 2026-12-25). Severity: low. A longer team name probably does the same at 390 px (not tested).

**Cause:** The line does not wrap. Before the focus ring fix it was cut at the card's edge. Since that fix it runs over the card's border into the gutter, and at 320 px it is cut at the edge of the screen.

**Blocked by:** None of its own. It is fixed on the branch of 06 (`06-layout-check-on-every-page.md`), which waits for htmx 4.

- [x] At 320, 360 and 390 px in German, the whole line is visible inside the card, also with a long team name.
- [x] The counts `0 (0/0/0)` do not break in the middle.

## Comments

- Done on 2026-12-26. The line wraps between words and starts on the card's left edge; a name without spaces breaks mid-word. The counts have a `<span>` of their own that does not wrap.
- Evidence: `layout.e2e.ts` was red by 56 px at 320 px in German, and with "Spielgemeinschaft Münchenbuchsee-Zollikofen 2" also in English and at 640 and 1280 px. Green now.
