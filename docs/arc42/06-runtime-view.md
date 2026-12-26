# 6. Runtime View

## 6.1 Create a postponement (scrape wizard)

```mermaid
sequenceDiagram
    participant O as Organizer (browser)
    participant H as Hono handler
    participant S as click-tt scraper
    participant DB as SessionStore
    O ->> H: GET /create/scrape
    H ->> S: fetchLeagues()
    S -->> H: leagues
    H -->> O: ScrapeLeaguesPage
    Note over O, H: groups → teams → matches (same drill-down)
    O ->> H: POST /create/scrape/match
    H ->> H: validate MatchSchema
    H ->> H: Selection Window check (409 if outside)
    H ->> S: fetchPlayers(opponent) + fetchClubId + fetchVenues
    H ->> H: generate and hash four secrets, then rules.create()
    H ->> DB: store.create(session)
    H -->> O: HX-Redirect → /edit/:id?organizerPassword=…
```

Four GETs drill league → group → team → match. The matches step lists only Matches in the Selection Window (`isInSelectionWindow`, over `LeagueRules` in `src/lib/league-rules.ts`); a team with Matches but none left in it gets one sentence (`scrape_no_upcoming_matches`) instead of the table. The final POST re-checks it before any scraping: a Match outside it, or with a date that does not parse, gets a 409 (`scrape_match_not_selectable`) and nothing is saved. Otherwise it captures both teams' click-tt identities (ADR-0022), generates and hashes the four per-postponement secrets (organizer-captain, opponent-captain, home-player, away-player; ADR-0025), creates a `Draft` postponement, saves it, and redirects to the edit view (the plaintext organizer-captain password is shown once). The three shareable plaintexts (opponent-captain, home-player, away-player) are persisted so the share links render: the organizer-team player link from the edit view (once the first Proposed Date exists; the Draft view has none), the opponent-team player link from the opponent-captain view.

Transient scrape failure: when any step's scrape throws a click-tt error (`ClickTTError`) or a transport failure (`TypeError`), the handler catches it and re-renders the wizard step as `ScrapeStepError` — inline `role="alert"` with the reason and a "Try again" control — instead of letting it fall through to the generic `onError` (which would put the message into the error area, without the retry control). Non-transient errors are rethrown to the central error path. A failed schedule check during an edit mutation never blocks the save: the dates persist without fresh clash data, and the response to that request says so in an alert (`CheckNotice` from `src/lib/schedule-check.ts`, rendered by `src/routes/partials/check-notice.tsx`). Nothing is stored for it, so a reload shows no notice (ADR-0035).

## 6.2 Edit mutations — single pipeline

All seven edit POSTs (`players`, `proposed-dates`, `proposed-date-visibility`, `proposed-date-confirm`, `proposed-date-delete`, `refresh-clashes`, `reopen`) flow through the captain command module, `runCaptainCommand(app, organizerCaptain, operation)` (`src/routes/captain/run-captain-command.ts`):

```mermaid
sequenceDiagram
    participant B as Browser (HTMX)
    participant H as runCaptainCommand
    participant O as operation (the POST's handler)
    participant R as PostponementRules
    participant K as schedule-check.ts
    participant DB as SessionStore
    B ->> H: POST /edit/:id/…
    H ->> H: openAsCaptain(app, organizerCaptain) → {session, loaded: loadedState}, unknown id 404, wrong password 403
    H ->> O: operation(rules, session)
    opt every POST but refresh-clashes
        O ->> R: addPlayer | proposeDate | setVotable | confirmDate | deleteProposedDate | reopen
    end
    opt proposed-dates, refresh-clashes
        O ->> K: runScheduleCheck
    end
    O -->> H: CaptainOutcome
    alt changed
        H ->> DB: save(saved, loadedState) only if identity changed
        H -->> B: 200, organizerCaptain.render (#edit-grid fragment + partials for error/status, full page when not HTMX)
    else refused
        H -->> B: 400, the loaded Postponement with field errors and form echo, nothing saved
    end
```

The organizer-captain password is verified on the edit page GET and on every edit POST, but not on the Organizer's calendar export (§6.5, accepted risk R8), by the guard both captains share (`openAsCaptain`, `src/routes/captain/open-as-captain.ts`), set up per role (`organizerCaptain`, `render-edit-partials.tsx`); it travels as `?organizerPassword=` and is threaded through every HTMX request URL the edit page renders. `confirmDate` succeeds only for a date that is votable, opponent-votable, and accepted — otherwise it is a no-op and the handler announces a "not accepted / no longer votable" message. Deleting the last Proposed Date of a Voting Postponement moves it back to Draft (`deleteProposedDate`, ADR-0030); like confirm and reopen, that status change re-sends the page head and "How it works" as `<hx-partial>`s (`statusChanged`), so the page shows the Draft view without a reload. After a confirm, `#edit-grid` carries `data-focus-heading="#edit-head h1"`, so `initFocusManagement` moves focus to the confirmed date, the new page title.

The `save(saved, loadedState)` above is guarded: it writes only when no rival saved a change to the same part since this request loaded the Postponement (which counters it checks: §8.4), and moves the counters. Without a difference it writes nothing. After such a rival save, `save` throws `ConflictError` (409); `classifyError` renders the localized `conflict_reload` notice into `#error-container` by retarget (§8.1) (full-page requests get the 409 error page) rather than silently overwriting the rival's change.

Proposing dates branches on `generate === 'tuple'` (single date vs generator). The generator copies each weekday/time row's optional Venue Occupancy Limit onto all dates it creates; the single-date path has no limit. Both paths end in the Schedule Check (`runScheduleCheck`), which scrapes both teams' schedules and the home club's meetings, computes Clashes + Venue Occupancy, auto-deselects newly-added team-Clashing dates (ADR-0023), and makes any date whose freshly fetched count is at or above its limit non-votable. Organizer refresh runs the same threshold rule across existing dates; a below-limit result never re-enables a date. A refresh that fails, for whatever reason, saves nothing and answers with a notice instead of "Schedule check refreshed": "showing the previous results" when a date has clash data, "Schedule check failed" otherwise. A failed or inapplicable occupancy scrape keeps the counts and the home club's Check Time as they were; a date that had no count stays unchecked. The limit acts only on a count this check fetched, so a kept count changes no `votable`. When a count was kept, the response says so once in an alert, next to the normal status message (ADR-0035).

### 6.2.1 "Add dates"

From Voting on, the "Proposed dates" heading carries an "Add dates" disclosure button (`aria-expanded`, `aria-controls="add-dates-panel"`). The panel under the heading holds the generator and the single-date form (each under an `h3`). `initDisclosureButtons` in `ui.js` (delegated on `document`, so swapped-in buttons work) toggles the panel's `hidden` and, on opening, focuses its first field. The panel is server-rendered closed, except in responses to an add-form submit (`addDatesOpen`, set by `proposed-dates-post.ts` for successes and errors alike, so the result stays visible and HTMX can restore focus by id). Confirmed renders neither button nor panel. Both add forms read one Planning Window: `planningWindowOf` asks `leagueRulesFor(championship).planningWindow.windowFor(...)` (`src/lib/league-rules.ts`), which clamps it to the original Match's half-year. While the window is open, the single date is bounded like the generator's range: a day before the window's first day (Generate's From rule; days, not times, so any time today passes) or after its last day (Generate's To cap) fails the single-date schema with a field error. The error names the bound that decided it (today or the half-year start; 4 weeks or the half-year end), picked from the bound's `kind` in `planning-window-messages.ts`; a half-year bound also names its round (`seasonHalf`: first/second half of the season, Vorrunde/Rückrunde). A To not after From gets the To cap's message, so it names the same bound. The picker's `data-min-date`/`data-max-date` (`planningWindowFirstDay`, `planningWindowLast.day`) offer no earlier or later day, and Generate's From and To default to the same days. Once the Planning Window has ended (`PlanningWindow.ended`), Draft and Voting render neither button nor forms either, only a one-line note naming the window's last day and why it ends there (`planningWindowEndedMessage`, from the `planningWindowLast` bound: the 4-week window, or the round of the original Match's half-year), and Draft hides "How it works" and the bookmark line (none of its steps can be done, nothing is left to come back for); `buildEditPartialsData` sets the flag and the last-day bound, so the GET and every partial agree. The server refuses a late generator range (To cap) and a late single date (409, with the note's sentence).

## 6.3 Join and vote

```mermaid
sequenceDiagram
    participant P as Player (browser)
    participant H as join handlers
    participant DB as SessionStore
    P ->> H: GET /join/:id/:team?token=…
    H ->> H: requireTeam (400) → requireSessionAndToken (403 on bad/other-team token)
    H ->> DB: store.get(id)
    alt Confirmed
        H -->> P: ConfirmedInfo
    else
        H -->> P: JoinPage (roster + pending votes)
    end
    P ->> H: POST /join/:id/:team/register
    H ->> H: rules.registerParticipant
    H -->> P: redirect to /vote?playerId=…&token=…&(pending)
    P ->> H: POST /join/:id/:team/vote (HTMX, hx-post)
    H ->> H: rules.applyVotes (drops non-votable / non-whitelisted)
    H ->> DB: save if changed
alt HTMX (HX-Request)
H -->> P: #vote-region fragment (forms + tally), swapped in place, and the text for #vote-status
else full navigation
H -->> P: VotePage
end
```

A vote save is an in-place HTMX swap of `#vote-region` (`VoteRegion` in `vote.tsx`), not a page reload. The form saves through htmx attributes: `hx-trigger="change delay:400ms, submit"` saves once when the Participant settles, and htmx puts focus back on the option by its id. The options stay usable during a save: a newer save replaces the running one (`hx-sync`), and the answer to an older save is not shown while a newer choice waits (`initNewestVoteWins`, `ui.js`). "Set all" is a second form beside the vote form that posts to the same endpoint: its button sends `setAll=<vote>`, hidden `listedDate` fields name the dates on the page, and the server gives that Vote to each of them still in the team's poll. Both forms share one request queue on `#vote-region`, so "Set all" also replaces a running save. While "Set all" saves, `hx-disable` locks the vote options. A choice still waiting when it is sent is dropped, also when the "Set all" fails; it then stays selected, and picking it again saves it. "Votes saved" shows in `#vote-status`, a bar fixed at the bottom of the screen that every vote page carries, empty before the first save. It lies outside `#vote-region` and stays in the page: `initVoteStatus` (`ui.js`) empties it when a save starts, and the answer fills it through an `<hx-partial>` with `innerHTML`, so a screen reader announces every save. After 5 seconds the message goes away. While a save runs for longer than 300 ms, the same place shows "Saving…" (`#vote-saving`, beside the status and hidden from screen readers), which htmx shows and hides through `hx-indicator` on both forms; the page spinner stays away. When the bar would cover the control in use (the focused one, or the last one clicked when nothing has focus, as after a tap in Safari) or its date, it moves above that date; the page does not scroll. A choice that differs from the last save sent (before the first one: from the server's rendering), or whose save was refused or lost, is sent as a beacon to the form's native `action` when the page goes away or a link that htmx follows swaps the form away (`htmx:before:cleanup`); a save still running then is finished by the browser (`keepalive`, set in `hx-config`). A choice made before htmx was ready is saved once the DOM is (`initSaveVoteOnLeaveAndStart`; the form's `autocomplete="off"` keeps restored choices out of that). An unknown `playerId` answers an HTMX save with `HX-Redirect`, and a save that finds the session Confirmed answers `HX-Refresh` so the info view loads whole. A scriptless browser still saves: the form carries `method="post"`/`action` natively and a `<noscript>`-wrapped submit button (in `vote.tsx`) triggers the raw radio POST, as a "Set all" button does for its own form; either lands in the same `handleJoinVotePost` and renders the full page with the message in the bar; the "Save votes" button exists only when JavaScript is off, so the two save paths can never both fire.

A documented deliberate **state-changing GET** (`GET /join/:id/:team/vote`) applies votes read from `?vote-<dateId>` query params, so one-click calendar vote links work (`join-vote-get.ts`). Player identity is stored in `localStorage` key `postpony-player-<sessionId>-<team>`. The join token is the matching team's player password (home path → home-player password, away path → away-player password); a team/token mismatch is a 403.

## 6.4 Opponent captain (scoped)

```mermaid
sequenceDiagram
    participant C as Opponent captain (browser)
    participant H as opponent handlers (runCaptainCommand)
    participant O as operation (the POST's handler)
    participant R as PostponementRules
    participant K as schedule-check.ts
    participant DB as SessionStore
    C ->> H: GET /opponent/:id?opponentCaptainPassword=…
    H ->> H: openAsCaptain(app, opponentCaptain) → unknown id 404, wrong password 403
    H -->> C: OpponentPage (own roster + own tallies + Votable/Accepted controls)
    C ->> H: POST /opponent/:id/players | /votable | /accepted | /refresh-clashes
    H ->> H: openAsCaptain(app, opponentCaptain) → {session, loaded: loadedState}
    H ->> O: operation(rules, session)
    alt players, votable, accepted
        O ->> R: addPlayer | removePlayer | setOpponentVotable | setAccepted
    else refresh-clashes
        O ->> K: runScheduleCheck
    end
    O -->> H: CaptainOutcome
    alt changed
        H ->> DB: save(saved, loadedState) only if identity changed
        H -->> C: 200, renderOpponent with the message (#opponent-view + partials, full page when not HTMX)
    else refused (player name missing or taken)
        H -->> C: 400, renderOpponent of the loaded Postponement with the field error
    end
```

The opponent captain is the side opposite `organizerTeam`, identified only by holding the opponent-captain password. The surface is scoped to their own team: add/remove players (removal cascade-deletes votes), toggle each date's own-side Votable (`setOpponentVotable` no-ops on non-votable dates; off also hides the date from the opponent team's poll and blocks confirmation), and mark dates accepted. No propose, symmetric `votable`-toggle, or confirm affordance exists here, and the organizer's team tallies are never rendered. Each date row shows both teams' schedule result under a four-part date cell, in the Organizer page's `ScheduleChip`: the click-tt schedules are public (ADR-0026, dated note).

Once Confirmed the same GET renders the result instead of the controls (§5.4): the confirmed head with the venue and the opponent team's votes by name, the calendar export (§6.5), the team's join link under "Sharing links" and the other dates as history. The roster, Votable and Accepted POSTs are then refused with a 409 (`ConfirmedLockError`, reworded by `runCaptainCommand` in the role's words).

The opponent re-check (`POST /opponent/:id/refresh-clashes`) flows through the same `runCaptainCommand` pipeline and, like the Organizer's, is refused with a 409 while Confirmed (by `runScheduleCheck`, before any scrape). Otherwise the Schedule Check scrapes only the opponent side's schedule, merges the fresh lines over the shared snapshot (the Organizer's side preserved, or left absent when it was never checked, so the date reads "Schedule not checked" and not "No other matches"; `votable` untouched), and replaces Venue Occupancy only when the opponent is on the home side and the home club's meetings, asked for after the team's schedule arrived, could be fetched (ADR-0026); otherwise the counts and the home club's Check Time stay, without a notice, since this page never shows Venue Occupancy. Even when the refreshed occupancy reaches a limit, this scoped action never changes `votable`. A failed check saves nothing and answers with the same notices as the Organizer's: "showing the previous results" over the previous snapshot, "Schedule check failed" when there is none. The status announcement renders outside `#opponent-view` so the HTMX swap target never destroys it.

## 6.5 iCal export

Three routes build an RFC 5545 calendar through `buildIcal` (`src/lib/ical.ts`): one `VEVENT` per votable date, `STATUS:CONFIRMED` only when locked, `TZID=Europe/Zurich`, the venue as `LOCATION` (`venueLine`, `src/lib/venues.ts`), and a link back to the app in the plain-text `DESCRIPTION` and in its HTML rendition `X-ALT-DESC`. They differ in guard, content and link target:

| Route                              | Guard                                                                                  | Dates in the file                                                        | Links in the file                                                                                                                             |
|------------------------------------|----------------------------------------------------------------------------------------|--------------------------------------------------------------------------|-----------------------------------------------------------------------------------------------------------------------------------------------|
| `GET /edit/:id/calendar.ics`       | none (unknown id 404)                                                                  | every votable date; once Confirmed only the confirmed date               | `URL`, the plain-text link and the HTML link lead to the Organizer team's join page (`/join/:id/:team?token=…`); no vote links                |
| `GET /join/:id/:team/calendar.ics` | the team's player password (`?token=`)                                                 | every votable date; once Confirmed only the confirmed date               | outside Confirmed `URL`, the plain-text link and the HTML link lead to the team's poll, with per-date one-click vote links; once Confirmed they lead to the team's join page, no vote links |
| `GET /opponent/:id/calendar.ics`   | `openAsCaptain` (as `opponentCaptain`): unknown id 404, missing or wrong opponent-captain password 403 | only the confirmed date; outside Confirmed the route answers 404        | `URL`, the plain-text link and the HTML link lead to the opponent team's join page (`/join/:id/:team?token=…`); no vote links                 |

Once Confirmed, `buildIcal` itself reduces the Postponement to its confirmed date, so every export holds the result only. The Participants' Confirmed view offers its export only while the confirmed date is votable, like the Organizer page. Calendar entries get forwarded, so every export links to the join page of the team it was exported for (the `link` option: `joinPage` or, for the Participants' export outside Confirmed, `poll`), never to a password-protected page: no file contains `/edit/:id`. The Organizer's export stays without a password although its file carries the Organizer team's player password, so the Postponement id alone yields that token (accepted risk R8, §11.1).

The Opponent Captain's export (`handleOpponentIcalGet`) exists for the result only. The Opponent Captain page links to it in Confirmed, while the confirmed date is votable (the Organizer page's condition); in any other status, or with the confirmed date hidden or gone, the route refuses with a `StateError` 404 (message key `calendar_export_needs_confirmed`). The handler passes `link: {kind: 'joinPage', team}` with the opponent team, and `buildIcal` points every link at that team's join page (`joinPageUrl`) and emits no vote links; the Organizer's export does the same with `session.organizerTeam`, the Participants' export once Confirmed with its own team.

## 6.6 Locale resolution (every request)

`languageMiddleware` runs for `*`: `?lang=<locale>` sets a 365-day cookie and redirects with `lang` stripped; otherwise cookie → `Accept-Language` (q-sorted, prefix-mapped) → default `de-CH`.

## 6.7 Error path

Any thrown error reaches the central `onError` in `src/build-app.tsx`: `ClickTTError` → 400 + translated message; `AppError`/`HTTPException` → own status; anything else → 500. Partial requests render a plain `<ErrorContainer>` with `HX-Retarget: #error-container`, `HX-Reswap: outerHTML` and `HX-Push-Url: false`, so htmx swaps the alert into the error area and leaves the rest of the page as it was; full requests render `<ErrorPage>`.
