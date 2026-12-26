# Design

## Context

The causes are in the tickets `.scratch/small-ui-bugs/issues/01` to `05`. `.container { overflow-x: clip }` hides them from the sideways-scroll assertions.

## Decisions

Values from the UX review of this plan (2026-12-26), tried in the browser at 320 px.

- **"Set all"**: the bar rises above the radio circles, and stays below the tooltips of the rows (BeerCSS: `z-index: 3`). A page-coloured layer behind it covers its label and 8 px above it, and ends at the bar's border line. A ring in the page's colour fills the rounded corners. Rejected: the label inside the box, which makes the bar taller on a phone.
- **Page alert**: it gets the page's background, so no date shows in the strip above it when it is pinned over the bar.
- **Tally**: the line wraps between words and starts on the card's left edge. The counts `0 (0/0/0)` do not break. A name without spaces breaks mid-word, as Player names do.
- **Vote summary**: below 400 px, 4 px cell padding, none at the outer edges, no letter-spacing in the header. Rejected: a scroll area, which hides the "No" column.
- **Tooltips**: below 400 px the three options stay on one line. The space comes from the gap, the card's padding and the label's padding together; a smaller gap alone is not enough in English. The last option grows, so its tooltip ends inside the card when enlarged text wraps it.
- **Skip link**: on focus it sits 8 px from the corner; its ring reaches 6 px out.
- **Header**: a 12 px column gap keeps the language select on the logo's row at 320 px.
- **"Generate proposed dates"**: below 400 px, narrower columns and field paddings, so "No limit" and the time stay readable. The German column header may break at its syllables.
- **"Add one date"**: the label is shorter (decided by the maintainer, 2026-12-26), so it ends before the calendar button at 320 px. The heading above it already says what the date is for.
- **No ADR**: ADR-0004 already names the level; the width follows from it.

## Test seams

- `toFitTheLayout` beside `toBeAccessible` in `e2e-tests/fixtures.ts`, run by one spec on every page and Status: German and English at 320 px, German at 640 px and 1280 px.
- One e2e test for the pinned "Set all": the bar and the space above it look the same with the dates visible and hidden.

## UI text

| Key | de | en | Page and state |
|---|---|---|---|
| `proposed_date_time_label` | Datum & Uhrzeit | Date & time | Organizer page: field of "Add one date" (Draft, Voting), column header of "Votes by player"; vote view: first column of the vote summary |

The German column header "Hallenbelegungslimit" gets two soft hyphens (`Hallen-belegungs-limit`); its words stay the same.
