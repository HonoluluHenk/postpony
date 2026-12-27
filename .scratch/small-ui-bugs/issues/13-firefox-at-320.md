# 13: The vote page and the keyboard focus work in Firefox at 320 px too

Status: wontfix

**What to build:** The layout check passes in Firefox at 320 px, and Shift+Tab never lands on a vote option behind the pinned "Set all" there.

**Seen on:** Playwright's Firefox 155, tests for tickets 08 to 12 (2026-12-27). Chromium passes, and WebKit has none of these problems. Not looked at by eye.

- Vote page, German, 320 px: a date's card is 27 px wider than the page column, and the option "Nein" runs out of it.
- Vote page, 320 px: when "Set all" covers an option, Shift+Tab focuses it and the page does not scroll. Firefox seems to skip the scroll when the option is on the screen, even behind the bar.
- "Generate proposed dates", 320 px: the check reports the placeholder of the time fields as cut, by 19 px in German and 41 px in English. It may measure wrongly in Firefox.

**Cause:** Not looked into.

**How to test:** The request guard of the e2e tests (`context.route` in `e2e-tests/fixtures.ts`) makes Firefox lose BeerCSS from the second page of a tab on: the imported stylesheet then has 0 rules. Without the guard every page is styled, so this is not a bug of the app. As long as the guard is on, layout results of `npm run e2e:browsers` in Firefox mean nothing.

**Blocked by:** None.

- [ ] The guard no longer breaks the styles in Firefox, and still fails a test that fetches an external resource.
- [ ] `layout.e2e.ts` passes in Firefox. The check also reports each tooltip there as 1 px wider than itself: a fault of the check.

## Comments

- 2026-12-27, closed by the maintainer as `wontfix`. Firefox at 320 px stays as it is. The findings above are kept for reference.
