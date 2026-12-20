# 5. Building Block View

## 5.1 Level 1 — entry points and assembly

```mermaid
flowchart TB
    subgraph Runtime["per runtime"]
        NODE["src/index.ts<br/>Node entry (TLS, dev)"]
        WRK["worker.ts<br/>Cloudflare Worker entry"]
    end
    BA["src/build-app.tsx<br/>buildApp(sessionStore) — platform-neutral assembly"]
    NODE --> BA
    WRK --> BA
    APP["src/app.ts<br/>App facade over Hono Context"]
    CFG["src/config.ts<br/>convict config"]
    BA --> APP
    BA --> CFG
    ROUTES["routers: /create, /edit, /join, /opponent"]
    BA --> ROUTES
```

| File                    | Responsibility                                                                                                                                                           |
|-------------------------|--------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `src/index.ts`          | Node entry: `loadDotEnv()`, ensure `./data` dir, construct + `migrate()` store, `buildApp(store)`, mount `serveStatic('/assets/*')`, start HTTP/HTTPS, graceful shutdown |
| `src/build-app.tsx`     | platform-neutral assembly: language middleware, store injection, `.spec.` asset blocker, route mounting, global `onError`                                                |
| `worker.ts`             | Cloudflare Worker entry: `applyWorkerEnv`, memoized store+app, `env.ASSETS.fetch` 404 fallback                                                                           |
| `src/worker-runtime.ts` | `process`/`process.env` shim so convict loads on Workers                                                                                                                 |
| `src/app.ts`            | `App` façade over Hono `Context`: `isPartial` (`HX-Request`), `store`, `locale`, `t()`, `render()`, `requireParam()`, throw helpers `notFound()/internal()/failure()`    |
| `src/config.ts`         | convict schema + strict validation; Node-only `loadDotEnv()`                                                                                                             |

## 5.2 Level 2 — `src/lib/` (domain + infrastructure)

| Module                        | Responsibility                                                                                                                                                                                                                                  |
|-------------------------------|-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| `models.ts`                   | type core: `Team`, `PostponementStatus`, `ClickTtTeamIdentity`, `Player`, `Venue`, `Postponement`, `ProposedDate` (including optional Venue Occupancy Limit), `Vote`, `VoteTallyItem`, `MatchFormat`, `DEFAULT_CLUB_ID`, `DEFAULT_MATCH_FORMAT` |
| `postponement.ts`             | `PostponementRules` pure domain ops (incl. `availabilityRanking` and Proposed Date creation) + `newId()/now()` seam                                                                                                                             |
| `session-store.ts`            | `SessionStore` interface (`get` → `{session, version}`, guarded `save(session, version)`), migrate-once `normalize()`/`migrateStoredData()`, `MemorySessionStore`, `SqliteSessionStore`                                                         |
| `click-tt-scraper.ts`         | all scraping + HTML parsing + fixture seam                                                                                                                                                                                                      |
| `clashes.ts`                  | clash domain (pure): `±2h` buffer, `computeClashes`, team-Clash auto-deselect, organizer-side Venue Occupancy Limit enforcement, `mergeOwnSideClashes` (single-side merge, never touches `votable`)                                             |
| `clash-check.ts`              | shared schedule-check routines: `computeClashesForSession` (both teams + occupancy, edit paths; returns `ClashCheckOutcome` — `ok` / `transient-failure` / `unchanged`) and `computeOwnSideCheck` (one side, opponent refresh)                  |
| `scrape-errors.ts`            | `transientScrapeErrorKey`: classifies a thrown scrape error as retryable (`ClickTTError` → upstream, `TypeError` → unreachable) or non-transient                                                                                                |
| `venue-occupancy.ts`          | pure count of home-club home Matches at a Venue in the buffered window; threshold enforcement is in `clashes.ts`                                                                                                                                |
| `venues.ts`                   | `defaultVenueNumber`, `resolveVenue`; the absent-number-means-venue-1 rule                                                                                                                                                                      |
| `proposed-dates-generator.ts` | pure weekday-tuple generator with each row's optional Venue Occupancy Limit (planning window = original + 4 weeks)                                                                                                                              |
| `generator-memory.ts`         | `generatorMemoryKey(session)`: derives the generator "slate memory" localStorage key from the organizer team's click-tt identity (side-independent), or `undefined` when the identity is absent (hand-entered match)                            |
| `ical.ts`                     | RFC 5545 builder (one VEVENT per votable date, per-date vote links)                                                                                                                                                                             |
| `temporal-utils.ts`           | locale-aware Temporal parse/format; strict ISO round-trips                                                                                                                                                                                      |
| `crypto-utils.ts`             | PBKDF2-SHA256 hashing, constant-time compare, id/password generation                                                                                                                                                                            |
| `errors.ts`                   | `AppError(400)`, `InternalError(500)`, `StateError(404)`, `ClickTTError`                                                                                                                                                                        |
| `map-validation-to-errors.ts` | Valibot result → `{fields, global}`                                                                                                                                                                                                             |
| `hono-factory.ts`             | `factory`, `handleAppRequest` adapter Context→`App`                                                                                                                                                                                             |
| `crawl-policy.ts`             | sole source of the crawl policy: `robots.txt`/`ai.txt` text, bot user-agent detection, allowed-path classifier (drives the bot filter + `X-Robots-Tag`)                                                                                         |
| `logger.ts`                   | `AppLogger` façade; console always, pino on Node                                                                                                                                                                                                |
| `middleware/language.ts`      | `?lang=` → cookie → `Accept-Language` → default locale resolution                                                                                                                                                                               |

## 5.3 Routers and routes

Routers mounted in `src/build-app.tsx`: `/create`, `/edit`, `/join`, `/opponent`.

| Method | Path                                 | Handler                                                        |
|--------|--------------------------------------|----------------------------------------------------------------|
| GET    | `/`                                  | `handleIndexGet`                                               |
| GET    | `/robots.txt`                        | `handleRobotsTxt` (crawl policy, see §8.10)                    |
| GET    | `/ai.txt`                            | `handleAiTxt` (AI-agent policy mirror, see §8.10)              |
| GET    | `/create/scrape`                     | `handleScrapeLeaguesGet`                                       |
| GET    | `/create/scrape/groups`              | `handleScrapeGroupsGet`                                        |
| GET    | `/create/scrape/teams`               | `handleScrapeTeamsGet`                                         |
| GET    | `/create/scrape/matches`             | `handleScrapeMatchesGet`                                       |
| POST   | `/create/scrape/match`               | `handleScrapeMatchPost`                                        |
| GET    | `/edit/:id`                          | `handleEditGet`                                                |
| GET    | `/edit/:id/calendar.ics`             | `handleEditIcalGet`                                            |
| POST   | `/edit/:id/players`                  | `handleEditPlayersPost`                                        |
| POST   | `/edit/:id/proposed-dates`           | `handleEditProposedDatesPost`                                  |
| POST   | `/edit/:id/proposed-date-visibility` | `handleProposedDateVisibilityPost`                             |
| POST   | `/edit/:id/proposed-date-confirm`    | `handleConfirmDatePost`                                        |
| POST   | `/edit/:id/proposed-date-delete`     | `handleProposedDateDeletePost`                                 |
| POST   | `/edit/:id/refresh-clashes`          | `handleRefreshClashesPost`                                     |
| POST   | `/edit/:id/reopen`                   | `handleReopenPost`                                             |
| GET    | `/join/:id/:team`                    | `handleJoinGet`                                                |
| GET    | `/join/:id/:team/calendar.ics`       | `handleJoinIcalGet`                                            |
| GET    | `/join/:id/:team/vote`               | `handleJoinVoteGet`                                            |
| POST   | `/join/:id/:team/register`           | `handleJoinRegisterPost`                                       |
| POST   | `/join/:id/:team/vote`               | `handleJoinVotePost`                                           |
| GET    | `/opponent/:id`                      | `handleOpponentGet` (opponent-captain password gated)          |
| POST   | `/opponent/:id/players`              | `handleOpponentPlayersPost` (add/remove own team)              |
| POST   | `/opponent/:id/votable`              | `handleOpponentVotablePost` (own-side Votable toggle)          |
| POST   | `/opponent/:id/accepted`             | `handleOpponentAcceptedPost`                                   |
| POST   | `/opponent/:id/refresh-clashes`      | `handleOpponentRefreshPost` (own-side-only re-check, ADR-0026) |
| —      | `/assets/*`                          | `serveStatic` (Node) / Workers Assets; `.spec.` paths blocked  |

## 5.4 View components and partials

Both captain pages show the per-side reduced-strength range (`minPlayers` through `maxPlayers - 1`) in the workflow sort tip and the reduced-strength band tooltip.

Layout: `src/routes/layouts/main.tsx` (`Layout`, `PartialLayout`, `pageLayout(view, content, title?)` branching on `view.isPartial`; the header `h1` is `SiteTitle`, re-sent out of band by `PartialLayout`, and the logo link's name is localized). Pages under `src/routes/{index,error}.tsx`, `create/scrape/*.tsx`, `edit/id/*.tsx`, `join/*.tsx`. Shared partials in `src/routes/partials/` — including the single `VenueChip` (`src/routes/partials/venues.tsx`) used by the edit date list (as plain text) and both vote polls (as a chip) to render "(1) Turnhalle orange" (short-name preferred, full name visually hidden). Every vote choice on the join poll — each per-date radio and the three "set all" buttons — carries a tooltip (`role="tooltip"` referenced by `aria-describedby`, revealed on hover and keyboard focus) explaining what Yes / No / If-necessary means. The vote form also posts natively without JavaScript: a `<noscript>`-wrapped `type="submit"` button renders only for scriptless browsers, so the htmx auto-save and the native form POST can never both fire. The scrape wizard's transient-failure shell is
`src/routes/create/scrape/scrape-step-error.tsx` (`ScrapeStepError` + `renderScrapeStepError`), rendered in place of a step by the scrape handlers. Edit view data is assembled in `src/routes/edit/id/render-edit-partials.tsx` (including `addFormDefaults`, the add forms' start values for the initial render; a failed Generate keeps them, and after a successful single add that field starts empty) and
mutations run through the single `runEditCommand` pipeline in `run-edit-command.ts`. Opponent view data is assembled in `src/routes/opponent/render-opponent.tsx` (`buildOpponentViewData` carries only the opponent side's clash lines) and mutations
run through `runOpponentCommand` in `run-opponent-command.ts`. The edit availability rail uses native `<details>` for long bands (only Full strength starts open); Not playable always starts closed, regardless of row count. Both builders read the organizing/opponent team's ranked bands from `PostponementRules.availabilityRanking`; `sort-control.tsx` turns those bands into labelled rail groups via `groupByAvailabilityBands`/`availabilityGroupLabel` (Full strength / With if-necessary / Reduced strength / Not playable, ADR-0027). The role-instructions partial `src/routes/partials/workflow-instructions.tsx` (`WorkflowInstructions`, `OrganizerWorkflowInstructions`) renders the "How it works" `<details>` on the organizer edit page and the opponent page. On the organizer page the server renders it open in Draft and closed in Voting and Confirmed, with the same five steps in every status; the opponent page keeps it open, with its sort tip and a closing note once `Confirmed`. `initPersistedDetails` (`src/public/assets/js/ui.js`) stores only the user's own summary click (one key per page role for all Postponements, the organizer's is `postpony-how-it-works`) and applies it over the server default on load and after every swap; without JavaScript the default applies. Status-changing swaps (first date, last date deleted, confirm, reopen) re-ship the
block out-of-band (`statusChanged` flag in `runEditCommand`). The generator form (`GenerateForm`) emits a `data-generator-memory-key` attribute derived from the
organizer team's click-tt identity; `initGeneratorMemory` (`ui.js`) captures the typed weekday times and venue into a locale-canonical `localStorage` slate on every generator submit (including failed validation) and prefills empty rows + the venue on load and after each `htmx:afterSettle`, so the slate prefill never overwrites a server-echoed validation value.

The Organizer page (`EditPage` in `src/routes/edit/id/edit.tsx`) is one column, capped at `--edit-max-width` (46rem) and centred: `EditHead` (`header#edit-head`: the match-up as the page's only `h1` — in Confirmed the confirmed date is the `h1`, the match-up the line beneath it and the own team's vote dots for that date under it — then the original match date (labelled "Originally" in Confirmed), the status chip and the reopen count), the one-line bookmark reminder with its copy button (initial render only), "How it works", then `#edit-grid`. The page passes `HEADING_IN_CONTENT` to `pageLayout`, so the site header renders no `h1`. Because the head lives outside `#edit-grid`, status-changing swaps re-render it out of band alongside the workflow instructions (`statusChanged`). `#edit-grid` branches on the status. In Draft (no Proposed Date yet) it holds only the generator section (`h2`) and the "Add one date" section (`h2`) with the single-date form; sharing links, players, list actions and vote sections are not rendered, and the generator's Generate button is the only filled button. The first date moves the Postponement to Voting, and the same `#edit-grid` swap (with the out-of-band head) renders the Voting view without a reload; deleting the last date moves it back to Draft the same way. In Confirmed, `#edit-grid` leads with the result's actions: calendar export (the view's only filled button, holding only the confirmed date) and a bordered Reopen, then the confirm-clash warning when the confirmed date clashes; the Proposed Dates other than the confirmed one sit in a closed "Other proposed dates" `<details>` (left out when there are none), without the "Add dates" button and forms, the sort control, the schedule refresh or the rows' Hide/Show, Delete and Confirm (the rows say "not accepted" instead of "not accepted yet"); "Players" is not rendered ("Votes by player" names everyone). The server enforces the lock: `canChangeDatesAndPlayers` (`postponement.ts`) is false in Confirmed, so add-player, Hide/Show and Delete answer 409 through `requireChangesOpen` (`run-edit-command.ts`), and the Opponent Captain's add-player (same `addPlayer` operation) answers 409 too. From Voting on, `#edit-grid` stacks: the sharing row (`h2`, the Organizer team's Participant join link and the Opponent Captain link, each with a copy button), the Proposed Dates rail (`h2` with the "Add dates" button, the add-forms panel, list actions, sort control, dates), "Votes by player" and "Players"; the last two are closed `<details>` with an `h2` summary; sections are separated by headings and space, and only the date rows are cards. "Add dates" reveals the generator and the single-date form inline under the heading (§6.2.1). Each date row shows the date (weekday, day and month, time, year: the page's one date format, which the head's original date reuses via `dateParts`), the venue as plain text, the Opponent Captain's answer ("accepted", "not accepted yet" or "hidden"), check chips only for exceptions (a Clash, Venue Occupancy at its limit) and for "not checked" (the Venue Occupancy chip is the summary of a native `<details>` that lists the conflicting home matches, start time and opponent, from the stored snapshot; Organizer page only), the own team's vote dots (one per player, coloured by vote, with the count and a text alternative; the dots line is the summary of a native `<details>` that lists the own team's players with their vote for that date), then the text buttons Hide/Show (the existing visibility toggle; a hidden date is flat, greyed and marked "Hidden"; a date only the Opponent Captain hid is greyed too, without the mark) and Delete (with its confirmation dialog), and Confirm, the Voting view's only filled button. Confirm is enabled only for dates that are votable, opponent-votable and accepted; while any date is not, one sentence above the list (`#confirm-unavailable`, the disabled buttons' `aria-describedby`) says why. "Votes by player" (`VotesByPlayer` in `votes-by-player.tsx`) holds one date-by-player table per team, the own team first, named by the team heading; it is the only place the Opponent's votes appear by name. Each cell is a vote dot with its vote as visually hidden text, and a column header marks a player who never voted as "not joined". The data comes from `buildOwnTeamView` (`own-team-view.ts`), which runs `PostponementRules.ownTeamResults` for both teams. "Players" holds both rosters (named after the teams, own team first) with an add-player form each (field and bordered "Add player" button on one line) and stays open on the response to an add-player submit (`playersOpen`).
