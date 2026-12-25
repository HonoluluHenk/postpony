# 01: Report an unreadable click-tt page as a failed check

Status: done

**What to build:** A click-tt answer with status 200 that is not the expected page (a bot-protection page, an unknown team, changed markup) counts as a failed fetch. Today `fetchMatches` and `fetchClubMeetings` (`src/lib/click-tt-scraper.ts`) return an empty list for it.

**What the captains see today:** the check counts as successful. Every date shows "No other games", stored Clashes are replaced by none, stored Venue Occupancy counts by 0, and the refresh tooltip says "Last checked" with the current time. Measured in the spec review of `schedule-check-times` (2026-12-22) with a stubbed `<html><body>Access denied</body></html>`. The block seen in production so far answered 403, which is reported correctly (arc42 §11, R4).

**Blocked by:** None.

## What click-tt returns (measured live, 2026-12-25)

| Request                                  | Status | Page                                                                                                                                                                     |
|------------------------------------------|--------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Club, home Matches in the period         | 200    | One `table.result-set`, and the search form `form.search-query` with an action ending in `/clubMeetings`                                                                 |
| Club, no home Matches in the period      | 200    | No `table.result-set`. The search form is present, with the text "Im angegebenen Zeitraum wurden keine Begegnungen gefunden."                                            |
| Club, unknown id                         | 404    | Already a `ClickTTError`                                                                                                                                                 |
| Team                                     | 200    | An `h1` and four `table.result-set`: club info, roster, two schedules                                                                                                    |
| Team, unknown `teamtable`                | 200    | The site chrome around an empty `#content`: no `h1`, no `table.result-set`. Today this reads as a team without Matches                                                   |
| Team without Matches                     | –      | No sample found. The rule below does not look at schedule rows, so it does not need one                                                                                  |

The empty club page: `clubMeetings?club=33282&searchType=1&searchTimeRangeFrom=10.07.2026&searchTimeRangeTo=20.07.2026&onlyHomeMeetings=true` (a past off-season range, so it stays empty). Fetch with a 10 s pause between requests (`robots.txt`).

## Rules

**`fetchClubMeetings`** reads the page in three states:

1. A `table.result-set` with at least one date row: the schedule. The date-row test runs before the home-meeting filter, so a list that the filter empties stays a valid empty list.
2. No `table.result-set`, and the `clubMeetings` search form is present: a real empty schedule, an empty list.
3. Anything else throws. This includes a `table.result-set` in which no row has a date (a column change).

**`fetchMatches`** accepts the page as a team page when it has at least one `table.result-set`, and throws otherwise. An unknown `teamtable` therefore becomes a failure. Known limit, to mark as `// ponytail:` in the code: a column change inside the schedule table still yields an empty list, because the club-info table keeps the marker alive. Upgrade path: recognise the schedule tables themselves.

**The error** is a plain `ClickTTError`, no subclass. Its message names the URL and says that the page has no recognisable schedule. It logs at `warn` and shows the existing retry text, like every other `ClickTTError`.

**Unchanged on purpose:**

- When only the club page is unreadable, the existing failed-occupancy path applies (`fetchHomeClubMatches`, `src/lib/schedule-check.ts`): Clashes update, the teams' "Last checked" updates, the Venue Occupancy counts are kept, the notice is `occupancy-kept`. The fix there is that the counts no longer drop to 0.
- The six other scrapers (`fetchLeagues`, `fetchGroups`, `fetchTeams`, `fetchPlayers`, `fetchClubId`, `fetchVenues`) stay lenient.

## Acceptance criteria

- [x] Find out what click-tt returns for a team without Matches and for a club without home Matches in the period, so that a real empty schedule does not become a failure. (Table above; no real team without Matches was found.)
- [x] `fetchClubMeetings` follows its three states; `fetchMatches` throws for a page without `table.result-set`.
- [x] Scraper specs cover, for both functions: an unrelated page with status 200 (`<html><body>Access denied</body></html>`), and a real empty schedule. The empty club page is a real capture in `src/lib/__fixtures__/`. The empty team page is synthetic: the real team page with its schedule tables removed.
- [x] Scraper specs cover a club page whose `table.result-set` has no date row (throws), and the page of an unknown `teamtable` (throws).
- [x] A schedule-check spec: with an unreadable team page, the check reports a failed fetch and the stored Clashes, Venue Occupancy counts and Check Times stay as they were.
- [x] The wizard's Matches step uses `fetchMatches` too: a handler spec shows its retry message instead of "no upcoming Matches" for an unreadable team page.
- [x] No new e2e test: the scrape-failure path is covered through `E2E_ERROR_MARKER`.
- [x] arc42 §11, R4: the sentence about a page with status 200 describes the new behaviour and the known limit, and no longer links this ticket as open.

## Comments

- The lenient parsing is older than `schedule-check-times`. That change adds the "Last checked" time, which now vouches for the wrong data.
- Grilled on 2026-12-25; the rules above are the decisions. The maintainer decided against a ticket for the six other scrapers: an unreadable page there shows an empty picker in the wizard, which the captain sees at once, and nothing is stored.
- 2026-12-26, done as specified. The page of an unknown `teamtable` is a real capture too (`team-unknown.html`).
