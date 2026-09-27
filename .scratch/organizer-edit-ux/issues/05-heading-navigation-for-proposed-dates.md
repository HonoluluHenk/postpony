# 05: Navigate Proposed Dates by heading

**What to build:** Let screen-reader users move directly between Proposed Dates using heading navigation.

**Blocked by:** None (can start immediately).

**Status:** done

- [x] Each Proposed Date has a heading that identifies its localized date and time.
- [x] Heading hierarchy remains logical: page title, Proposed Dates, week, then date.
- [x] Each date heading is exposed in the accessibility tree and does not replace accessible names on that date's controls.
- [x] Accessibility/E2E coverage verifies date headings and the surrounding hierarchy.

## Comments

Added localized H4 date headings with control-name and locale E2E coverage; arc42 updates remain for integration ticket 01. Commits: `ccd9243`, `dc4f689`.
