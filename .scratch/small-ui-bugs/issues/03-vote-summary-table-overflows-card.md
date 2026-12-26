# 03: The vote summary table fits its card at 320 px

Status: done

**What to build:** On the vote page, every column of the summary table ("Abstimmungsübersicht") is readable inside its card at 320 px.

**Seen on:** Vote page, German, at 320 px. 360 px and wider is fine (UX review of the focus ring fix, 2026-12-25). Severity: low.

**Cause:** The table is wider than its card. Before the focus ring fix the "Nein" column was cut to "Ne". Since that fix the column and the row lines run over the card's border to the edge of the screen.

**Ideas, not tested:** Less cell padding on narrow screens, or a scroll area around the table.

**Blocked by:** None of its own. It is fixed on the branch of 06 (`06-layout-check-on-every-page.md`), which waits for htmx 4.

- [x] At 320 px in German, "Ja", "Notfalls" and "Nein" with their counts are readable inside the card.
- [x] The page does not scroll horizontally.

## Comments

- Done on 2026-12-26. Below 400 px the cells have 4 px side padding, the outer ones none at the table's edge, and the headings no letter-spacing. No scroll area: it would hide the "Nein" column.
- Evidence: `layout.e2e.ts` was red by 27.6 px at 320 px in German. Green now.
