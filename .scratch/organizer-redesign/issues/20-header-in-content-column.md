# 20: Header in the content column

**What to build:** The user's decision "align header to the content column". Every page has one left edge: the site header (logo, language select) and the footer sit in the same centred content column as the page content, so logo, page title, content and footer start at the same x, and the language select ends on the content's right edge.

**Blocked by:** None

**Status:** done

- [x] One page-width token in the design-token layer drives header, content and footer (no per-page width literals). Phones: no visible change beyond what the shared column implies.
- [x] Every page still fits in that column: start, match-finding wizard steps (incl. the matches table), Organizer in all statuses, Opponent, join/vote, error. A page that genuinely needs a wider column keeps header and content aligned on that page's width (noted in the comments).
- [x] Start page: its single button is left-aligned under the title (no `center-align`).
- [x] The "one left edge / header in the content column" rule is in `docs/ux-guidelines.md`.
- [x] E2E: header logo, `h1` and first content element share the same left x at 1280 px, and there is no horizontal overflow at 390 px, on the start and Organizer pages. Affected baselines regenerated and looked at.

## Comments

2026-12-20 (implementation):
- **Token:** `--page-width: 46rem` (design-token layer) replaces `--container-max-width` (75rem) and `--edit-max-width`. It caps `.container`, which carries the one gutter (`--space-4-5`, 20px); `main.responsive`, the header and the footer have no inline padding of their own, and `.organizer-page` no longer sets a width. The vote region's 52rem literal is gone.
- **Every page fits 46rem** (measured at 1280 and 390, en and de): start, the four wizard steps incl. the matches table, Organizer Draft/Voting/Confirmed, Opponent, join, vote, error. No page needed a wider column. The Opponent page (ticket 12's open point 4) is now held to the column too.
- **Header:** the page title always takes its own line under the logo row (before: beside the logo on desktop), so it shares the left edge. A hairline closes the logo row on every page, so a header `h1` sits where the Organizer page's content `h1` does. The language select is centred on the logo (BeerCSS's `nav` top margin removed).
- **Phones:** the gutter is 20px on every page. Before, the Organizer content sat at 28px and the header/other pages at 8px; the header and footer hairlines now stop at the gutter instead of running edge to edge.
- **Start page:** the button is left-aligned (`no-margin`, so BeerCSS's button margin doesn't inset it). Footer text is left-aligned.
- **E2E:** `responsive.e2e.ts` "One left edge" (start and Organizer): logo, `h1`, first content and footer text share `main`'s left x at 1280, the language select ends on its right x, and no horizontal overflow at 390. The old "container caps at 1200px" test went with the 75rem cap. Baselines regenerated and looked at: start, scrape-leagues, join, edit-with-votes, Organizer draft/voting/confirmed (desktop and phone).
- **ux-reviewer, fixed:** header hairline position differed between pages with a header `h1` and the Organizer page; lone buttons on the vote (calendar export, "Not you?"), Opponent (schedule refresh) and error pages were inset 8px by BeerCSS's button margin (`no-margin`); the vote page's week head (German, 390) squeezed label, range and venue chip onto two lines each (`.week-head` wraps, the chip starts on the edge); the page error banner touched the header title.
- **Open points (ux-reviewer, older than this ticket):**
  - Join, wizard steps and error page repeat the header `h1` as a content `h2` ("Join the postponement" twice, "Choose the match to reschedule" three times with the table caption, "Error" twice); the stacked header makes it obvious. Drop the content `h2`s?
  - Vote page: three filled "Set all" buttons; long helper/tip text. Opponent page: "How it works" and the status chip are cards. Join page: "Continue" is right-aligned. Matches page: English weekday abbreviations in German.
  - The wordmark SVG has ~2px of empty space on its left, so the icon looks slightly further in (optical only).
