# 3. Context and Scope

## 3.1 Business Context

```mermaid
flowchart LR
    O["Organizer"] --> P["PostPony<br/>(Hono SSR + HTMX)"]
    OC["Opponent Captain"] --> P
    PL["Player / Participant"] --> P
    P --> CT["click-tt.ch<br/>(nuLiga TT)"]
    P --> DB[("Turso / libSQL<br/>(SQLite)")]
    P --> CF["Cloudflare<br/>Workers + Assets"]
    P --> CAL["Calendar client<br/>(iCal .ics)"]
```

## 3.2 Technical Context — external interfaces

| External system                 | Purpose                                                                     | Interface                                                                                  | Code                                   |
|---------------------------------|-----------------------------------------------------------------------------|--------------------------------------------------------------------------------------------|----------------------------------------|
| **click-tt.ch**                 | scrape leagues, groups, teams, matches, rosters, club venues, home meetings | HTTPS GET + HTML parse (`node-html-parser`), `User-Agent: PostPony/1.0 (+https://spielverlegung.date)` | `src/lib/click-tt-scraper.ts`          |
| **Turso / libSQL**              | durable Postponement storage: one table per entity, integrity and version checks in the database | `@libsql/client` (node) / `@libsql/client/web` (Worker)                                    | `src/lib/session-store.ts`             |
| **Cloudflare Workers + Assets** | production compute + static assets, edge TLS                                | `worker.ts` `fetch` handler; assets served before the Worker                               | `worker.ts`, `cloudflare.config.ts`    |
| **Calendar clients**            | iCal subscription/download                                                  | `text/calendar` RFC 5545                                                                   | `src/lib/ical.ts`                      |
| **Browser storage**             | clipboard (copy links) + per-postponement identity                          | client JS, `localStorage`                                                                  | `src/public/assets/js/ui.js`, ADR-0013 |

click-tt URL surface (`src/lib/click-tt-scraper.ts`): leagues → groups → teams → matches/roster → club id → venues → club home meetings. The scraper gets each page from a page source, a URL in and HTML out (ADR-0036). `buildApp` uses the HTTP source (`src/lib/click-tt-http-source.ts`). When `click-tt-fixtures-dir` is set, the Node entry passes the fixture source instead (`src/lib/click-tt-fixture-source.ts`), which reads local HTML and never the network (Fixture Mode; e2e always runs in this mode); the Worker cannot run it. Every network request has a time limit that covers headers and body (`click-tt-fetch-timeout-ms`, 10 s by default, read once at start-up); a request that runs into it is a Scrape Failure (§8). A schedule row's time cell can carry markers after the time: `v` rescheduled ("verschoben"), `t` home right exchanged, both as `t/v`. The scraper keeps the bare `HH:MM` as the time; `fetchMatches` turns `v` into `Match.postponed` (shown on the wizard's matches step) and drops `t` (stays hidden by user decision). click-tt's `00:00` means "time not set yet": the scraper leaves `Match.time` absent. The matches step shows "–" (named "time not set" for screen readers); a Postponement minted from such a match stores its original date alone (`YYYY-MM-DD`), which the heads, iCal and the session name show without a time (the add form's single date then starts empty); the Planning Window counts from that date. For Clashes and Venue Occupancy an untimed match counts for every Proposed Date on its day, whatever the time (the 2 h buffer applies to timed matches only), and its line ends with "time not set" ("vs Port, time not set").

## 3.3 Inbound interfaces

- HTTP (S) HTML/HTMX endpoints (route table in §5.3), plus two `text/calendar` endpoints.
- Static assets served by Node `serveStatic('/assets/*')` in dev and Workers Assets in prod.
- Node entry terminates its own TLS by default (`APP_TLS_ENABLED=true`); plain HTTP mode for reverse-proxy/Cloudflare edge TLS.

## 3.4 Users and roles (no accounts, no login)

| Role                     | Access                                                    | Mechanism                                                                                                        |
|--------------------------|-----------------------------------------------------------|------------------------------------------------------------------------------------------------------------------|
| **Organizer**            | creates + manages one postponement (full edit)            | organizer-captain password, verified on the edit page GET and every edit POST (ADR-0025)                          |
| **Opponent Captain**     | own team only: roster, own-side Votable, accept dates; calendar export once Confirmed | opponent-captain password, verified on every `/opponent/:id` route                    |
| **Player / Participant** | joins + votes on their team only                          | per-team player password `?token=<home/awayPlayerPassword>`; identity in `localStorage` per postponement per team |

The Club Manager role from earlier planning is not implemented (see §1.1.1).

## 3.5 Scope

In scope: single-club postponement of a click-tt match from `Draft` through `Voting` to `Confirmed`, with clash detection, voting and iCal export.

Out of scope: multi-tenancy, club/venue management, player availability entry, participant-side proposals, message templates, two-step approval.
