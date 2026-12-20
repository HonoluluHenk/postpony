# 20: Header in the content column

**What to build:** The user's decision "align header to the content column". Every page has one left edge: the site header (logo, language select) and the footer sit in the same centred content column as the page content, so logo, page title, content and footer start at the same x, and the language select ends on the content's right edge.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] One page-width token in the design-token layer drives header, content and footer (no per-page width literals). Phones: no visible change beyond what the shared column implies.
- [ ] Every page still fits in that column: start, match-finding wizard steps (incl. the matches table), Organizer in all statuses, Opponent, join/vote, error. A page that genuinely needs a wider column keeps header and content aligned on that page's width (noted in the comments).
- [ ] Start page: its single button is left-aligned under the title (no `center-align`).
- [ ] The "one left edge / header in the content column" rule is in `docs/ux-guidelines.md`.
- [ ] E2E: header logo, `h1` and first content element share the same left x at 1280 px, and there is no horizontal overflow at 390 px, on the start and Organizer pages. Affected baselines regenerated and looked at.
