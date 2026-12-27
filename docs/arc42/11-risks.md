# 11. Risks and Technical Debt

## 11.1 Risks

### R1 — Resolved: organizer password now verified

The organizer-captain password is verified on the edit page GET and on every edit POST (`openAsCaptain`, `src/routes/captain/open-as-captain.ts`), but not on the Organizer's calendar export (R8), closing the former gap where the session URL alone granted edit access. The old `.scratch/edit-authorization/` ticket is superseded by the two-captain work (ADR-0025). Kept here as history: the risk was that `handleEditGet` only displayed `?organizerPassword=` and never verified it.

### R2 — Single-tenant, but `club_id` looks like a tenant key

The system has no tenants: ADR-0001 (multi-tenancy) is withdrawn. `club_id` holds the click-tt id of the home club, which a Schedule Check needs for Venue Occupancy; `DEFAULT_CLUB_ID` means that club is unknown. Risk: someone takes the column for a tenant key and filters by it, or for a leftover and drops it, which ends Venue Occupancy.

- **Evidence:** `src/lib/models.ts` `DEFAULT_CLUB_ID`; `schedule-check.ts` `fetchHomeClubMatches()` reads `clubId`; `session-store.ts` `get()` filters by `id` only.

### R3 — Resolved: no CI (verify gate was manual)

Historical: `.github/workflows` did not exist; coverage was machine-enforced (vitest `thresholds`, §02.2) but the full `npm run verify` gate only ran locally, so regressions could be caught late. Resolved by the GitHub Actions gate (ADR-0038, §7.5): every push/PR/dispatch now runs lint → test → build → e2e as the `unit` and `e2e` checks. Kept here as history, per the R1/R2 pattern.

### R4 — Scrape coupling to a third-party site

All creation depends on click-tt.ch HTML structure. The scraper already carries workarounds for live-DOM/fixture divergence. Risk: a click-tt markup change breaks creation silently (scrape failures degrade to clash-free dates, but creation has no fallback). A team or club-meetings page with status 200 but no recognisable schedule (bot protection, unknown team, changed markup) throws a `ClickTTError`, so it counts as a failed fetch: an unreadable team page keeps all stored check results, an unreadable club page alone keeps the Venue Occupancy counts. Known limit: a column change inside a team page's schedule tables still reads as a team without Matches, because the page's other result tables mark it as a team page (`fetchMatches`, `src/lib/click-tt-scraper.ts`). The other scrapers (leagues, groups, teams, players, club id, venues) stay lenient: an unreadable page there gives an empty result.

**Occurred (2026-12-20): click-tt.ch blocked the production Worker.** click-tt.ch sits behind Akamai bot protection, which answered the Worker's scripted requests with `403 Access Denied`. Creation failed at the first scrape step with `scrape_error_click_tt`; local dev with fixtures was unaffected.

- **Cause:** Akamai scores a request on several signals together (User-Agent, header set, TLS fingerprint, probably IP reputation). Measured with `curl` from a developer machine: the anonymous `PostPony/1.0 (game rescheduler)` and a bare `Mozilla/5.0` got 403; `PostPony/1.0 (+https://spielverlegung.date)` and curl's default got 200. The same anonymous User-Agent passed from Node `fetch`, so the User-Agent is not the only signal.
- **Mitigation:** the scraper identifies itself with a contact URL and sends an `Accept` header (`fetchText`, `src/lib/http-client.ts`). Verified on staging (Worker placed in `aws:eu-west-1`): leagues, groups, teams and matches all scrape live. No baseline exists for the old User-Agent from that placement, so the placement (ADR-0032) may have contributed.
- **Residual risk:** Akamai can retune its scoring at any time, and click-tt.ch's `robots.txt` asks bots for a 10 s crawl delay that the wizard does not honour. Durable options: ask Swiss Table Tennis / nuLiga to allowlist the User-Agent; cache the league tree (leagues, groups, teams) to cut request volume.

### R5 — Three shareable secrets stored in plaintext

The three shareable secrets — opponent-captain, home-player, away-player — are persisted plaintext on the `Postponement` so the share links can render (the organizer team's link on the edit page, the opponent team's link on the opponent-captain page). Risk: any read of the `postponement` table exposes working credentials. Accepted trade-off; documented here for awareness. The organizer-captain plaintext is never persisted.

### R6 — Conflicts are detected, not merged

The version check at save (ADR-0028, ADR-0033) turns a concurrent overwrite into a `ConflictError` and a "reload and retry" notice; it does not replay or merge the two edits. Risk: on a real race the second writer loses their in-flight change and must resubmit. Accepted for v1 (the two writers are rare and disjoint); the auto-replay/merge retry loop is the documented upgrade path.

- **Evidence:** `save(ConflictError)` in `src/lib/session-store.ts`; `conflict_reload` notice via `classifyError` in `src/build-app.tsx`.

### R7 — Venue Occupancy can be old or unchecked

The home-club meetings scrape can be inapplicable or fail independently of the two team schedule scrapes. The dates then keep their previous counts, and a date without one stays unchecked. Risk: until the next successful check, a Venue Occupancy Limit is not enforced on such a date, and a kept count may be out of date. Accepted (ADR-0035): the Organizer is told once and the manual re-check is the retry. Behaviour: [`openspec/specs/clash-check`](../../openspec/specs/clash-check/spec.md).

### R8 — The Organizer's calendar export hands out the Organizer team's join link

`GET /edit/:id/calendar.ics` needs no password, and its file links to the Organizer team's join page with that team's player password (§6.5). Risk: anyone who knows the Postponement id gets that team's Player Password and can join and vote as a Participant of the Organizer team. Accepted by the user in ticket 42 ("keep it open, with the join link"); the upgrade path is to require the organizer password on the route.

- **Evidence:** `handleEditIcalGet` in `src/routes/edit/id/ical-get.ts`.

## 11.2 Technical debt (documentation and code drift)

| Item                                  | Detail                                                               | Ticket                  |
|---------------------------------------|----------------------------------------------------------------------|-------------------------|
| README drift                          | Eta, `npm run certs`, `npm run test:e2e`, stale multi-tenancy claims | fixed this pass         |
| Stale ADR statuses                    | 0003/0009/0010/0011 were `Proposed` and described Firestore/Docker   | fixed this pass         |
| Worker observability                  | console logger only (pino can't bundle)                              | accepted                |
| `.spec.` files under asset root       | blocked by a path filter (Node) and `.assetsignore` (Workers) instead of moved out | accepted  |
| libSQL node client kept out of bundle | lazy import (`session-store.ts`); Worker build resolves the web client | accepted              |
| Pre-redesign look on other pages      | Weight 600 left on Opponent Captain and Participant pages; out of the Organizer redesign's scope (header titles are left-aligned on every page since the review fixes) | second redesign phase |
| Single date not capped by the Planning Window | The single-date form now refuses a date after the window's last day with a field error, like Generate's To cap (the window's last day from `LeagueRules`, `src/lib/league-rules.ts`) | fixed, ticket 24 |
| Single date in the past accepted | The single-date form now refuses a day before the window's first day (today, or the half-year start when later) with a field error, like Generate's From (the window's first day from `LeagueRules`, `src/lib/league-rules.ts`; days, not times: any time today passes) | fixed, ticket 31 |
| Calendar export links to `/edit/:id` | Every export now links to the join page of the team it was exported for, never to `/edit/:id`; the Participants' export holds only the confirmed date once Confirmed (§6.5) | fixed, ticket 42 |
| Refused partial updates showed nothing | A thrown error on a partial request (Confirmed lock in a stale tab, 409 conflict, unknown Postponement) answered with an out-of-band-only `#error-container`; `ui.js` cancelled the swap and htmx 1.9.12 dropped the out-of-band part with it. Now retargeted into `#error-container` (`HX-Retarget`, `HX-Reswap: outerHTML`, `HX-Push-Url: false`, §8.1). htmx 4 swaps error answers by default, so the deciding code in `ui.js` is gone (ADR-0037) | fixed, change `show-refused-request-errors` |
| A request that gets no answer shows nothing | After a lost connection or the 60-second timeout the spinner went away and no message said that the change was not saved, or that the link or the new sort order was not loaded. Now an alert in the error area says so (§8.1) | fixed, `.scratch/htmx-4-follow-ups/issues/04-failed-save-shows-no-error.md`, `10-failed-link-says-nothing.md` |
| Back, then Forward while a page still loads | The URL changed while the old page stayed: htmx listens for these steps only from `DOMContentLoaded`. Now an inline script in the page head reloads the page on such a step (§8.5) | fixed, `.scratch/htmx-4-follow-ups/issues/02-back-forward-during-page-load-keeps-old-page.md` |
| WebKit: the tap after a refused Vote misses | The error message pushed the vote options down, and WebKit corrected the scroll position only at the next press; at the top of the page Chromium missed too. Now an error that comes while the page is in use lies over it (§8.1) | fixed, `.scratch/htmx-4-follow-ups/issues/06-webkit-tap-misses-after-refused-vote.md` |
| WebKit: the page jumps to the top after a change on a captain page | WebKit lost the scroll position when a swap replaced content inside a CSS size container (`container-type`). `.edit-grid` is no container any more; a spec (`size-containers.spec.ts`) refuses size containers | fixed, `.scratch/htmx-4-follow-ups/issues/01-webkit-page-jumps-when-hiding-a-date.md` |
| WebKit is not tested in CI | The e2e suite runs Chromium only; the WebKit fixes were proved by hand (Playwright's WebKit, `npm run e2e:browsers`) and never on a real Safari | accepted, decided 2026-12-26 |
| A Vote is lost when a link follows at once | A choice followed within 400 ms by a link that htmx swaps in, such as the header logo: the form went away with its waiting save, and `pagehide` did not fire. Now the choice is sent as a beacon when htmx removes the form (§6) | fixed, `.scratch/htmx-4-follow-ups/issues/07-vote-lost-when-following-a-link-at-once.md` |
| e2e fixture season ends | The default e2e match (14.01.2027) leaves its Planning Window on 11.02.2027; from then on the add forms are hidden and the e2e suite fails. Refresh the fixtures (`app-update-test-fixtures` skill) before then | open, ticket 23 |

## 11.3 Known ceilings (ponytail markers)

Deliberate simplifications, each with a named upgrade path (see inline `// ponytail:` comments):

- Module-scope app/store on Workers → Durable Objects for per-request isolation (`worker.ts`).
- `newId` seam and request clock (`app.clock()`) → real clock/id only in production; the e2e test clock is Node-only and needs the fixtures (ADR-0034).
- O (n) scans (player table, candidate dedup) → bounded by small data; upgrade if counts grow.
