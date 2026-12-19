# 03: Start page: one line and one button

**What to build:** A visitor sees one line that says what PostPony does and one button to find their match. The welcome heading, the repeated product title and the tagline box are gone.

**Blocked by:** 02.

**Status:** done

- [x] The page shows the product name once.
- [x] One line states what the app does, in both locales, without marketing wording.
- [x] The find-your-match button is the only filled button and is not wrapped in a navigation landmark of its own.
- [x] The page has exactly one `h1` and passes the axe matcher.
- [x] The start-page e2e test asserts the line and the button by role and name; its baseline is updated.
- [x] Design Slop Cop scores the page 0 or the remaining flags are listed as false positives.

## Comments

- The line is the page's `h1` (key `app_summary`, which replaces `welcome`/`tagline`; `main_actions` is deleted). EN: "Find a date both teams can make for your postponed match." DE: "Finde für dein verschobenes Spiel einen neuen Termin, der beiden Teams passt." The `<title>` stays "PostPony".
- "Product name once": the logo shows it, and no heading repeats it. The footer still says "© 2026 PostPony". That is shared layout and a legal line, not a title, so it is left alone. The e2e test asserts that no heading contains the name.
- The start button has `hx-boost="false"`. A boosted swap replaces only `<main>`, so the start page's header `h1` stayed on the league page. That happened before too, but the leaked heading used to be "PostPony". The `scrape-leagues` baseline changed for this reason: it now shows "Find your match (click-tt.ch)", and the extra padding from a nested `<main>` is gone. The boosted-focus e2e test now uses a wizard step link (league → groups).
- Slop Cop: score 0 in en-US and de-CH. ux-reviewer: the line was reworded and space was added above the button. Coordination note: the button is centred because the header `h1` is centred today; drop `center-align` when the header gets left-aligned titles.
- Open points outside this ticket (shared layout): the header `h1` never changes on boosted navigation anywhere (fix: swap it out of band in `PartialLayout`, or move it into `main`); after a boosted swap there are two nested `main#main-content` elements; the logo's `aria-label="PostPony home"` is not translated.
