# 01: Report an unreadable click-tt page as a failed check

Status: needs-triage

**What to build:** A click-tt answer with status 200 that is not the expected page (a bot-protection page, changed markup) counts as a failed fetch. Today `fetchMatches` and `fetchClubMeetings` (`src/lib/click-tt-scraper.ts`) return an empty list for it.

**What the captains see today:** the check counts as successful. Every date shows "No other games", stored Clashes are replaced by none, stored Venue Occupancy counts by 0, and the refresh tooltip says "Last checked" with the current time. Measured in the spec review of `schedule-check-times` (2026-12-22) with a stubbed `<html><body>Access denied</body></html>`. The block seen in production so far answered 403, which is reported correctly (arc42 §11, R4).

**Blocked by:** None.

- [ ] Find out what click-tt returns for a team without Matches and for a club without home Matches in the period, so that a real empty schedule does not become a failure.
- [ ] Both functions throw a `ClickTTError` when the page has no recognisable schedule.
- [ ] Scraper specs cover an unrelated page with status 200, and a real empty schedule.
- [ ] The wizard's Matches step uses `fetchMatches` too: it then shows its retry message instead of "no upcoming Matches".

## Comments

- The lenient parsing is older than `schedule-check-times`. That change adds the "Last checked" time, which now vouches for the wrong data.
