# Context

Domain glossary for PostPony — one shared vocabulary for humans and agents. See also the Architecture Decision Records in `docs/adr/`.

## Postponement

The primary entity: one postponed match, from draft to a confirmed new date. Persisted as a `Postponement` (`src/lib/models.ts`); its rules live in the `PostponementRules` module (`src/lib/postponement.ts`). _Avoid_: Reschedule, session, reschedule

- **State** is a plain, serializable `Postponement`, loaded and saved whole through the session store (SqliteSessionStore, `@libsql/client`; Turso for production), which keeps it as rows per Player, Venue, Proposed Date and Vote (ADR-0033).
- **Voting model** — `organizerTeam` (`'home' | 'away'`, the side the organizer manages), `reopenCount` (number of soft reopens, starts `0`), and `confirmedProposedDateId` (the locked date, kept as history when reopened).
- **Contract** — operations are pure methods that take a session and return a new session; handlers write the returned session back to the store.
- **Operations** (pure `session → session` methods on `PostponementRules`):
    - `create` — build a new Draft Postponement from scraped Match data, empty dates/votes, `reopenCount` 0.
    - `registerParticipant` — join or match a participant on a team.
    - `addPlayer` — add a roster Player from the edit view; refuses a name already on that team.
    - `proposeDate` — add a Proposed Date.
    - `castVote` — record or update a Vote, one per participant per date.
    - `applyVotes` — apply a batch of submissions, dropping non-votable dates and non-whitelisted values.
    - `tallyFor` — count the Votes on one Proposed Date, optionally per team.
    - `votableDates` — list the Proposed Dates that are votable.
    - `setVotable` — toggle whether either team may vote on a Proposed Date (formerly `setVotableByOpponent`, now symmetric for home and away).
    - `confirmDate` — lock a Proposed Date as final: sets `confirmedProposedDateId` and moves to `Confirmed`; a no-op for dates that are not `votable`, not `accepted`, or not `opponentVotable`.
        - `reopen` — soft-reopen a Confirmed session back to `Voting`; `reopenCount` + 1, history/votes/flags preserved.
        - `deleteProposedDate` — delete a Proposed Date; cascade-deletes its Votes and clears a dangling `confirmedProposedDateId` if that date was the confirmed-history date. A no-op for an unknown date id. Deleting the last date of a Voting Postponement moves it back to `Draft` (ADR-0030); other statuses are left untouched.
        - `removePlayer` — remove a roster Player; cascade-deletes their Votes.
    - `setOpponentVotable` — toggle a Proposed Date's `opponentVotable` flag (only on votable dates).
    - `setAccepted` — toggle a Proposed Date's `accepted` flag.
        - `teamCompletion` — whether a team has voted on all votable dates.
        - `ownTeamResults` — the organizer's own team's votes, for the edit view.
- **Seam** — ids sit behind the overridable `newId` method: real in production, overridden by a `FakePostponementRules` subclass in tests. The clock is no method: operations that need the time take it as a value (`create(input, now)`), which the handler reads from the request clock (`app.clock()`, ADR-0034).

## Match

The scheduled fixture being postponed. A Postponement postpones exactly one Match; its original start is stored as `originalMatchDateTime`, and its two sides as typed `homeTeam` and `guestTeam` fields. Scraped from click-tt.ch at creation and bound permanently: a Match is never editable afterwards — a Postponement cannot be re-pointed at a different fixture (ADR-0017 superseded by the scrape-only decision). click-tt calls it a "meeting", wording that survives only in the outbound click-tt URLs. UI text says "match" and "matches" (German: "Spiel", "Spiele"). _Avoid_: Meeting, fixture, game, games

## click-tt Team Identity

The three-part click-tt address of a team — `championship`, `group`, `teamtable` — scraped and persisted per team at creation (ADR-0022). It lets the scraper re-fetch that team's schedule for clash checks later. _Avoid_: team link, league reference

## Fixture Mode

An offline mode of the Node server where click-tt pages come from local HTML files instead of the click-tt.ch network. It is chosen once at start-up, when `APP_USE_FIXTURES` is true (the default directory of the files then applies) or `APP_CLICK_TT_FIXTURES_DIR` names a directory; the Cloudflare Worker never runs it. Used by e2e tests and local development so they run deterministically without network. _Avoid_: mock mode

## Scrape Failure

A transient failure to fetch or parse click-tt.ch data during scraping or a Schedule Check: either click-tt reports an error (an upstream HTTP failure, e.g. 503) or the host is unreachable or does not answer in time (a transport failure). Retryable and shown to the organizer inline on the wizard step with a retry control, instead of a generic error page. Non-transient failures (internal errors, missing parameters) are no Scrape Failure and are logged as errors; a Schedule Check that ends in one is still reported to the captain as failed. _Avoid_: scrape error, fetch error

## Organizer

One of the two captains: the person who creates and manages a Postponement, sitting on `organizerTeam` (`'home' | 'away'`). Holds full edit rights through the **organizerCaptain** password (no account, no recovery): proposes dates, flips the `votable` switch, adds/removes players, confirms and reopens. The organizer may also join their own team as a Participant via that team's player-password link. Identity is implicit — nothing names the organizer beyond `organizerTeam` and the password. _Avoid_: owner, admin, home captain (ambiguous — the organizer may sit on the away side)

## Opponent Captain

The captain of the side opposite the organizer (the team that is not `organizerTeam`). Identity is implicit, like the organizer's. Holds the **opponentCaptain** password and gets scoped edit rights over their own team only: alter opponent Players, turn a Proposed Date's `opponentVotable` off, and mark it `accepted`, and shares their own team's player invitation link from the opponent page. Cannot propose dates, flip the symmetric `votable` switch, or confirm. Sees both teams' Clashes on each votable Proposed Date, as the organizer does, and may trigger a re-check (see Schedule Check) from the opponent page that updates only their own side's Clashes (plus Venue Occupancy when sitting on the home side). _Avoid_: away captain, guest captain, co-organizer

## Captain Password

One of the two captain-facing secrets: **organizerCaptain** (full edit) or **opponentCaptain** (scoped to the opponent team). Generated at creation; stored hashed, with the opponentCaptain plaintext also persisted so its share link can be rendered. _Avoid_: organizer password, admin token

## Player Password

A per-team secret — **home** or **away** — that grants vote access to that team's Players, carried in the join link as `?token=`. Replaces the single shared invitation password (ADR-0013): each team now has its own, so a captain invites only their own players. Generated at creation; stored hashed, with the plaintext persisted for share links. _Avoid_: invitation password, invite token, join code, reschedule token

## Club

A club on click-tt.ch. A Postponement carries one: its **home club**, the club of the home team, as `clubId` (the club's click-tt id). The Venues are read from that club's page at creation, and a Schedule Check fetches its schedule for Venue Occupancy. `DEFAULT_CLUB_ID` means the home club is unknown: no Venues, no Venue Occupancy. A Club is not a tenant: multi-tenancy was planned (ADR-0001) but withdrawn. _Avoid_: tenant, organisation

## Player

A raw player from the roster, scraped from click-tt.ch, added by a captain, or added by the Player themselves on the join page: `{id, name, teamId}` with `teamId` `'home' | 'away'`. A name is unique within its team, ignoring case, and a team's Players are always listed by name (ADR-0033). No login; identity is per-postponement, held client-side in `localStorage` (see ADR-0013). _Avoid_: member, user

## Participant

A Player taking part in a Postponement — joined via their team's player-password link and able to Vote. Every Vote and availability record references a Participant (`participantId`). A device holds at most one Participant identity per team; **Switch Participant** drops that identity so a different roster Player can join from the same device. Votes already cast stay with the outgoing Participant. _Avoid_: player (when meaning "has joined"), attendee, log out (there is no login — switching only drops the device-local identity)

## Match Format

How many players a side must field for a Match: `maxPlayers` (full strength) and `minPlayers` (the smallest side that can still play, at reduced strength), under a profile `name`. Persisted per Postponement; every new Postponement gets the default profile. Drives the availability grouping of Proposed Dates only — it gates nothing. _Avoid_: match config, team size, lineup

## Proposed Date

A candidate new date/time for the postponed Match, proposed by the organizer. Carries three flags: `votable` (organizer, symmetric — whether either team may vote; new dates are votable by default, non-votable dates are hidden from both polls and cannot be confirmed), `opponentVotable` (opponent, see Opponent Votable), and `accepted` (opponent, see Accepted); may also carry a Venue Occupancy Limit.

## Opponent Votable

A per-Proposed-Date switch (`opponentVotable`, on by default) held by the Opponent Captain: whether their own team may vote on that date. Turning it off removes the date from the opponent team's poll only — the organizer's symmetric `votable` switch is untouched — and it blocks confirmation. Only meaningful on a votable date. Displayed as "Votable" on the opponent page (the same word as the organizer's switch but a distinct flag); the organizer page shows a date with it off as "Opponent captain: hidden". _Avoid_: veto, vetoed, block, disabled

## Accepted

A Proposed Date flag (`accepted`) set by the Opponent Captain after their team has voted, marking the dates the opponent side will accept as the postponed Match's new date. Confirmation is restricted to accepted dates. _Avoid_: acceptable, eligible, shortlisted, suitable

## Clash

A scheduled Match of the home or the guest team whose start falls within a Proposed Date's `dateTimeRange` plus a two-hour buffer on either side — the hall may be booked or the team double-booked. A Match click-tt shows without a time (`00:00`, time not set yet) is a possible Clash for every Proposed Date on its day, whatever the time of day: its start is unknown, so the date can't count as clear. Computed by a Schedule Check from both teams' scraped click-tt schedules, when dates are proposed and again on a re-check; the postponed Match itself is excluded — the Match being rescheduled is not a Clash. Each Clash is attributed to the affected team (home or away) and carries the opponent's name and the Match's start. A newly proposed date that has a Clash is auto-deselected (its `votable` flag set to `false`), a default the organizer can reverse with the votable switch; later team-Clash results do not change votability. A Match without team identities has no clash data. A Schedule Check that fails transiently never blocks saving: the Proposed Dates keep the clash data they had, a date that had none stays not checked, and the Check Time does not move. Both captains see both teams' Clashes, since the schedules are public; the vote page shows none. One chip per Proposed Date counts the Clashes of both teams ("3 clashes") and opens to the Matches per team. "No other matches" is shown only when both teams were checked and neither has a Clash; a team whose schedule was never checked for that date counts as not checked, never as clear. _Avoid_: conflict, collision, double booking

## Venue

A hall of the home club where a rescheduled Match can be played. Carries a 1-based `venueNumber` and a name/address. The home club's venues are snapshotted on the Postponement at creation and locked thereafter; a Proposed Date may reference one by number. _Avoid_: hall, Spiellokal, location

## Venue Occupancy

The number of the home club's home Matches scheduled at a Venue whose start falls within a Proposed Date's `dateTimeRange` plus a two-hour buffer on either side — the hall may be busy at that time. A home Match without a time counts for every Proposed Date on its day, as for a Clash. Computed from the home club's scraped schedule (all teams, home matches only) by a Schedule Check; the postponed Match itself is excluded, and Matches without a venue number are not counted. When the home club's schedule cannot be fetched, a Proposed Date keeps the count it had; a date that had none stays not checked, never zero. A count is informational unless the Proposed Date has a Venue Occupancy Limit. _Avoid_: venue clash, hall conflict, double booking

## Venue Occupancy Limit

An optional threshold on the number of other home-club home Matches counted in Venue Occupancy; the weekday/time generator row's choice applies to every Proposed Date it creates, and no limit is the default. On each successful organizer-side check, a count that this check fetched at or above the threshold makes the date non-votable; a count kept from an earlier check changes nothing, a later lower count does not restore votability, and an Opponent Captain's re-check never changes it. _Avoid_: venue Clash, hall limit

## Schedule Check

One fetch of click-tt schedules for a Postponement, from up to three sources: the home team's schedule, the away team's schedule, and the home club's schedule. It yields the Clashes and the Venue Occupancy of every Proposed Date and sets the Check Time of each source it fetched. It runs when the Organizer proposes dates, and as a **re-check** that a captain triggers: the Organizer's re-check fetches all three sources, the Opponent Captain's only their own team's schedule, plus the home club's when they sit on the home side. A source that cannot be fetched keeps its data and its Check Time. A Match without team identities has nothing to check. _Avoid_: clash check, refresh, manual refresh

## Check Time

The moment a source of a Schedule Check was last fetched successfully. A Postponement has up to three: one for the home team's schedule, one for the away team's schedule, and one for the home club's schedule, which feeds Venue Occupancy. A failed fetch leaves the Check Time and the data from that source as they were, so a Check Time says how old the shown data is. A source that was never fetched has none. _Avoid_: stale flag, last refresh, timestamp

## Vote

A Participant's `Yes` / `No` / `IfNecessary` on one Proposed Date. At most one Vote per Participant per Proposed Date; re-voting updates the existing Vote. `IfNecessary` reads "I'll make it work if needed" (displayed as "if necessary" / "notfalls") — distinct from an undecided abstention.

## Proposed Dates Generator

The edit-page interaction for proposing a weekly slate of candidate times in one step. It renders a fixed Monday–Sunday grid; for each day the organizer either enters a time (which produces Proposed Dates inside the planning window, anchored on the Match's `originalMatchDateTime`, using that row's Venue Occupancy Limit) or leaves the row empty (which is skipped). The weekdays are locked and cannot be added, removed, or re-labelled. _Avoid_: add-row/remove-row generator, free-form slate

## Selection Window

Which Matches can be postponed, a league rule: a Match is in the Selection Window when its original date is today or later. Only the day counts, so a Match earlier today still qualifies. The match-finding wizard's matches step lists only Matches in the Selection Window (a team with Matches but none in it gets one sentence instead of the table), and the server refuses to create a Postponement for any other Match. The rule sits behind `LeagueRules` (`src/lib/league-rules.ts`). _Avoid_: eligible, eligibility window, postponable

## Planning Window

The range within which the Organizer can propose dates, a league rule bound to the original Match's half-year (1 January–30 June or 1 July–31 December). Its first day is the later of today and the half-year's start; its last day is the earlier of 4 weeks after the Match's `originalMatchDateTime` and the half-year's end. Without an original Match it runs from today to 4 weeks from today. Both days count, and the Proposed Dates Generator and the single-date form apply the same bounds; a refused date names the bound that decided it (today, the half-year's start, 4 weeks, or the half-year's end). The generator's From and To default to the first and last day, and the date picker offers no day outside them. The rule sits behind `LeagueRules` (`src/lib/league-rules.ts`). The window has **ended** once its last day is today or earlier: no generator range passes any more, so the Organizer page shows one sentence instead of the generator and the single-date form, and the server refuses both. The sentence names the last day and why the window ends there: the 4-week window after the original Match, or the original Match's half-year. The UI names a half-year as its round of the season: "first half of the season" / "Vorrunde" for 1 July–31 December, "second half of the season" / "Rückrunde" for 1 January–30 June; the bound itself stays the calendar half-year. _Avoid_: suggestion horizon

## iCal Export

The RFC 5545 calendar feed of a Postponement's votable Proposed Dates; the join endpoint's feed adds per-date one-click vote links while voting. Once Confirmed, every feed holds only the confirmed date. The opponent endpoint's feed exists only once Confirmed. Every feed links to the join page of the team it was exported for (the Organizer's team, the Participant's team, the Opponent Captain's team), never to a password-protected page. Exposed at the edit, join and opponent endpoints. _Avoid_: calendar download, .ics feed

## Locale

The user-facing language/region, one of `de-CH | fr-CH | it-CH | en-US` (default `de-CH`), resolved per request from `?lang=` → cookie → `Accept-Language`. Drives translations, date/time input grammar, and formatting; fr-CH/it-CH reuse English text (ADR-0016). _Avoid_: language setting, i18n config

## Status

The lifecycle of a Postponement: `Draft → Voting → Confirmed`. A Postponement starts in Draft, moves to Voting with its first Proposed Date (and back to Draft when its last one is deleted), and becomes Confirmed when the Organizer locks a date; additional dates may be created, and players added or removed or dates hidden, shown or deleted, only in Draft or Voting, so the Organizer must reopen a Confirmed Postponement to Voting before proposing again (`reopenCount` + 1).
