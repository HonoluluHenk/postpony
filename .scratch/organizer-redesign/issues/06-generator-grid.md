# 06: Generator grid: time and venue limit side by side

**What to build:** In the Proposed Dates Generator each weekday is one row with its time and its venue limit next to each other, under two column headers. The form is short enough to use one-handed on a phone.

**Blocked by:** 05.

**Status:** ready-for-agent

- [ ] Seven fixed weekday rows remain (ADR-0021); each row has a time and a limit with "No limit" and 1–4 (ADR-0029).
- [ ] "Time" and the limit are named once as column headers; the limit label is not repeated visibly per row.
- [ ] Every time and limit control has an accessible name that includes its weekday.
- [ ] The "days without a time are skipped" help text is removed from the page and from both locale files.
- [ ] From, To and Venue sit above the weekday rows; errors appear at the field they concern.
- [ ] The request shape and the server-side weekday mapping are unchanged; remembered generator values still work.
- [ ] The generator fits at 390 px without horizontal scrolling.
- [ ] E2E generates dates through the new grid, including a row with a limit; component specs cover the row rendering.
