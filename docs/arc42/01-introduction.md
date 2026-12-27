# 1. Introduction and Goals

## 1.1 Requirements Overview

PostPony lets a table-tennis club postpone a scheduled match to a new date. It scrapes the real fixture and roster from click-tt.ch, lets an organizer propose candidate dates, and lets the invited players vote on them until the organizer confirms one.

The following capabilities describe the system **as built** (each is traceable to a route and an e2e spec, see §5 and §6):

1. **Create a postponement** by walking a click-tt scrape wizard (league → group → team → match); only Matches in the Selection Window (today or later) are listed and accepted. The Match, both teams' click-tt identities, the rosters and the home club's venues are scraped and bound permanently. (`/create/scrape/*`, ADR-0024)
2. **Manage the roster** — add players to the home or away team. (`POST /edit/:id/players`)
3. **Propose dates** one at a time, or as a weekly slate through the fixed Monday–Sunday generator; each weekday/time row can set a Venue Occupancy Limit copied to its generated dates, defaulting to no limit. The generator remembers the organizer team's last slate (weekday times + Venue Occupancy Limits + venue) per device and prefills it on the next visit, locale-independently. While the Postponement is a Draft, the edit page shows only these two forms, generator first. (`POST /edit/:id/proposed-dates`, ADR-0021, ADR-0029)
4. **Rank proposed dates by availability** — the edit and opponent date rails group by the viewing team's own votes under the Postponement's Match Format: Full strength / With if-necessary / Reduced strength / Not playable, with dates closed to that team shown as Not playable. (`?sort=availability`, ADR-0027)
4. **Detect clashes and venue limits** — flag team-schedule Clashes (±2 h) and show home venue occupancy; dates at or above their Venue Occupancy Limit are auto-deselected on organizer-side checks. (ADR-0023, ADR-0029)
5. **Re-check schedules on demand** — the organizer refreshes both sides from the edit page and applies occupancy limits; the opponent captain refreshes only their own side (plus Venue Occupancy when on the home side) without changing the organizer's votable switch. (`POST /edit/:id/refresh-clashes`, `POST /opponent/:id/refresh-clashes`, ADR-0026, ADR-0029)
5. **Toggle votability** per proposed date. (`POST /edit/:id/proposed-date-visibility`)
6. **Invite players** via a shareable, per-team token link — each team has its own player password. The organizer shares his own team's link from the edit page; the opponent captain shares their team's link from the opponent page. (`/join/:id/:team?token=`, ADR-0013, ADR-0025)
7. **Vote** `Yes` / `No` / `IfNecessary`, one vote per participant per date, with the dates grouped by ISO week, a sticky Set-all action bar, and a scriptless (no-JS) submit fallback. (`/join/:id/:team/vote`)
8. **Confirm** a date, locking the postponement to `Confirmed` — only a date that is votable, still in the opponent's poll (opponent-votable), and accepted by the opponent captain. (`POST /edit/:id/proposed-date-confirm`)
9. **Reopen** a confirmed postponement back to `Voting`, preserving history and incrementing `reopenCount`. (`POST /edit/:id/reopen`)
10. **Export** the candidate dates as an iCal feed; the Participants' export carries per-date one-click vote links. Once Confirmed, every export holds only the confirmed date, and the Opponent Captain can export the confirmed date too. Every file links to the join page of the team it was exported for. (`/edit/:id/calendar.ics`, `/join/:id/:team/calendar.ics`, `/opponent/:id/calendar.ics`, §6.5)
11. **Opponent-captain scoped view** — the opposing captain manages their own team's roster, shares their team's player invitation link, turns a date's Votable off (which also takes it out of their own team's poll), and marks dates accepted, seeing only their own team's tallies but both teams' Clashes (the Organizer page's schedule chip), and re-checks their own side's schedule on demand. Once Confirmed the page shows the result instead: the confirmed date with its venue and their team's votes by name, the calendar export, their team's invitation link and the other dates as history. (`/opponent/:id`, ADR-0025, ADR-0026)
12. **Restrict crawling and indexing to the start page** — `robots.txt` and `ai.txt` express the policy, a request filter 403s known bot/AI user-agents off every non-start route, and non-start pages carry `X-Robots-Tag: noindex`. (`/robots.txt`, `/ai.txt`, §8.10)
13. **Share and add dates on a long phone page** — in Voting the two sharing links sit in a compact row above the Proposed Dates, and an "Add dates" button at the "Proposed dates" heading reveals the generator and the single-date form inline, so neither needs scrolling past the list. (`/edit/:id`, §6.2.1)
14. **Name the running build** — every page shows the version in the header and, as a link to its code on GitHub, in the footer; a development build also shows its commit. (every page, §5)

### 1.1.1 Explicitly not built

These appeared in earlier planning documents and were dropped (see §11 and the superseded/withdrawn ADRs). They are **non-goals**, not backlog:

- Club Manager role, club registration and onboarding tokens.
- Venue CRUD with operating hours, blackout dates, or maximum-overlap limits.
- Player availability entry.
- Participant-side date proposals (only the organizer proposes).
- In-app gating of the voting phases or an "opponent is ready" handshake (the opponent captain accepts dates in-app, but sequencing stays out-of-app).
- WhatsApp / Email message template generation (only raw-link clipboard copy).
- Multi-tenancy (withdrawn, ADR-0001). `club_id` is no tenant key: it holds the home club's click-tt id.

## 1.2 Quality Goals

The quality goals are derived from the code and ADRs, not from a separately-negotiated SLO. See §10 for the full tree and for what is *not* specified.

| Goal                        | Motivation                                     | Evidence                                                  |
|-----------------------------|------------------------------------------------|-----------------------------------------------------------|
| Accessibility (WCAG 2.2 AA) | top-level product requirement                  | ADR-0004; axe enforced in e2e (`e2e-tests/fixtures.ts`)   |
| Testability                 | domain logic must be unit-testable without I/O | `newId`/`now` seam, `FakePostponementRules`               |
| Worker/Node portability     | one codebase, two runtimes                     | `worker.ts` + `src/index.ts`; Node-only modules are imported dynamically or wired by the Node entry only |
| Deterministic e2e           | offline, reproducible integration tests        | Fixture Mode: the fixture page source, chosen at start-up (`APP_CLICK_TT_FIXTURES_DIR`) |

## 1.3 Stakeholders

| Role                 | Interest                                                                     |
|----------------------|------------------------------------------------------------------------------|
| Organizer            | creates and manages one postponement; proposes, confirms, reopens            |
| Opponent Captain     | manages the opposing team's roster; toggles dates' Votable, accepts dates    |
| Player / Participant | joins via their team's player-password link and votes                        |
| click-tt.ch          | upstream source of fixtures, rosters, venues, schedules (scraped)            |
| Operator             | deploys to Cloudflare Workers + Turso; runs local dev with self-signed certs |
