# Proposal

## Why

PostPony is used on phones. At 320 px several pages cut off content or run it over the edge of its card, and on the vote view the dates show through the pinned "Set all". No check found this: the smallest tested width is 360 px. WCAG 2.2 AA asks for 320 px (reflow), and ADR-0004 commits PostPony to that level.

## What Changes

- 320 px is the smallest supported width (decided by the maintainer, 2026-12-26).
- "Set all" covers the dates that scroll under it.
- The team's tally on the opponent page wraps inside its card.
- The vote summary fits its card.
- The tooltips of the vote options stay on the screen.
- "Skip to main content" shows its whole focus ring.
- The language select stays on the logo's row, and the forms that add dates fit the page.
- The label "Proposed date & time" becomes "Date & time" ("Datum & Uhrzeit").
- An automated check fails when a page cuts off content or a focus ring.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `ui-conventions`: 320 px as the smallest width; nothing cut off; whole focus rings.
- `join-page`: "Set all" covers the dates under it; tooltips and vote summary from 320 px.
- `app-version`: the header row from 320 px.

## Non-goals

- New UI text, or changed UI text other than the label "Date & time".
- A new layout for any page, or a new breakpoint.
- Fewer test widths (`.scratch/small-ui-bugs/issues/07-fewer-test-widths.md`).

## Impact

- **Code**: the stylesheets, and the markup of the tally on the opponent page.
- **Tests**: a layout matcher and one spec that runs it on every page and Status.
- **ADRs**: carries out ADR-0004 and contradicts none.
- **Tickets**: `.scratch/small-ui-bugs/issues/01` to `06`.
