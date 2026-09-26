# 06: Separate match and date in the page heading

**What to build:** Make the matchup and original match date/time distinct in the edit-page heading at desktop and phone widths.

**Blocked by:** None (can start immediately).

**Status:** done

- [x] Visible spacing or a clear line break separates the team names from the original match date/time.
- [x] At 390 CSS px, wrapping never joins the date separator to a team name.
- [x] The page retains one clear H1 whose accessible name contains the matchup and original date/time.
- [x] E2E coverage verifies the heading at phone and desktop widths.

## Comments

Commits: `6b74e9d91ef893eff0e4aef1325509a8973baa9b`, `dbf515dd6c1b11bf1ecf14ed10ff046948faece6`, `2eff031a56e6595b572079d019dc81c980f50d2b` — Separated matchup and original date/time without breaking the single H1 or accessible name; added desktop and 390px E2E coverage.
