---
name: app-update-test-fixtures
description: Refresh the click-tt.ch HTML test fixtures (PostPony) and realign the tests that depend on them. Use when the scraper fixtures in src/lib/__fixtures__ have gone stale (e.g. a new season), when re-anchoring on a different club/league/team, or when click-tt-scraper.spec.ts / scraping-flow.e2e.ts assertions no longer match the live site.
---

# Update Test Fixtures (click-tt.ch)

The scraper (`src/lib/click-tt-scraper.ts`) is exercised offline against nine HTML pages in `src/lib/__fixtures__/` (seven downloaded, two hand-made). Both the unit spec and the e2e flow assert **concrete** values (counts, names, ids, individual match rows), so refreshing a fixture always means updating its tests in lockstep. This skill is the repeatable "command" for that whole process.

## When to Use This Skill

Use this skill whenever you need to:

- Refresh the fixtures from the current live site (a new season rolled over).
- Re-anchor the fixtures on a different club / league / group / team.
- Fix `click-tt-scraper.spec.ts` or `scraping-flow.e2e.ts` assertions that drifted away from the fixture HTML.

## The Fixtures

Each fixture mirrors one live page. The scraper picks the file by URL in
`fixtureNameForUrl` (and the unit spec mirrors it in `fixtureForUrl`), so the **file names are fixed** — only their contents change:

| Fixture        | Mirrors          | Live URL (endpoint)                   | Scraper function |
|----------------|------------------|---------------------------------------|------------------|
| `leagues.html` | Start page       | `index.htm.de`                        | `fetchLeagues`   |
| `groups.html`  | League page      | `wa/leaguePage?championship=…`        | `fetchGroups`    |
| `group.html`   | Plain group page | `wa/groupPage?championship=…&group=…` | `fetchTeams`     |
| `team.html`    | Team page        | `wa/teamPortrait?teamtable=…&group=…` | `fetchMatches`, `fetchPlayers`, `fetchClubId` |
| `team-thun.html` | Opponent team page (served for `teamtable=1732195`) | `wa/teamPortrait?teamtable=1732195&…` | `fetchMatches` |
| `club-venues.html` | Club page — **hand-made** | `wa/clubInfoDisplay?club=…` | `fetchVenues` |
| `club-meetings.html` | Club meeting search — **hand-made** | `wa/clubMeetings?club=…&searchType=1&…&onlyHomeMeetings=true` | `fetchClubMeetings` |
| `club-meetings-empty.html` | Club meeting search without home Matches (unit spec only) | `wa/clubMeetings?club=33282&searchType=1&searchTimeRangeFrom=10.07.2026&searchTimeRangeTo=20.07.2026&onlyHomeMeetings=true` | `fetchClubMeetings` |
| `team-unknown.html` | Team page of an unknown `teamtable` (unit spec only) | `wa/teamPortrait?teamtable=99999999&…` | `fetchMatches` |

The two "unit spec only" pages do not depend on the season or the anchor team: `fixtureNameForUrl` never serves them, and a refresh leaves them alone unless click-tt's markup changed.

Also look for new fixtures in `src/lib/__fixtures__`. Ask the user if they should also be updated. If so, document them in this skill.

### Hand-made content — do not overwrite blindly

Some fixture content does not exist on the live pages and is lost by a plain re-download:

- `club-venues.html` and `club-meetings.html` are hand-made. They cover three venues, venue numbers 2 and 3, a row linking another club (defensive home filter), a row without a hall link and a same-day continuation row. The live pages of club 33282 list one venue only. Do not replace them with a download; edit them by hand.
- `team.html`, `team-thun.html` and `club-meetings.html` carry **faked time flags** in a few time cells. click-tt appends them to the time: `v` = verlegt (rescheduled), `t` = Heimrecht getauscht (home right exchanged), `t/v` = both. The two flags are independent. After re-downloading a team page, re-apply them (see Step 1b).

Keep the chain internally consistent: the `championship` from `leagues.html`
must exist in `groups.html`, the `group` from `groups.html` must exist in
`group.html`, and the `teamtable` from `group.html` must exist in `team.html`.

## Step 0 — Ask which league and team (required)

Before downloading anything, **ask the user which league + team to anchor on**
(unless the issue already names one). Then enumerate the club's teams to find the concrete `championship`, `group`, and `teamtable` ids:

```bash
BASE=https://www.click-tt.ch
WA=$BASE/cgi-bin/WebObjects/nuLigaTTCH.woa/wa
UA='PostPony/1.0 (game rescheduler)'   # same UA the scraper sends
TMP=$(mktemp -d)

# Enumerate a club's teams (club id comes from a clubInfoDisplay?club= link on
# any of that club's team pages). Rows carry the group id + team name.
curl -sS -A "$UA" -H 'Accept-Language: en,de;q=0.8' \
  "$WA/clubTeams?club=<CLUB_ID>&preferredLanguage=English" -o "$TMP/clubteams.html"

# List the teams of the chosen group to read the teamtable id:
curl -sS -A "$UA" -H 'Accept-Language: de,en;q=0.8' \
  "$WA/groupPage?championship=<CHAMP>&group=<GROUP>&preferredLanguage=German" \
  -o "$TMP/group.html"
# then grep:  teamPortrait?teamtable=(\d+)…>NAME</a>
```

## Step 1 — Download the fixtures

Use the app's real `User-Agent`. Download `leagues`/`groups`/`group` in **German** and `team`/`team-thun` in **English** (the unit spec expects English day names like `Sat.`/`Mon.`). Substitute `<CHAMP>` (e.g. `MTTV 26/27`), `<GROUP>`, and
`<TEAMTABLE>`. Download into a temp dir first and copy over only the files you mean to replace.

The start page `index.htm.de` redirects (302) to `wa/home`, so `curl` needs `-L`. If `curl` gets a **403 "Access Denied"** (seen on the start page with the PostPony `User-Agent`), download with Node `fetch` instead — it is the app's real request path and got 200 with the same headers:

```bash
node -e '
const h = {"User-Agent": "PostPony/1.0 (game rescheduler)", "Accept-Language": process.argv[3] ?? "de,en;q=0.8"};
fetch(process.argv[1], {headers: h}).then(async (r) => {
  const t = await r.text();
  require("fs").writeFileSync(process.argv[2], t);
  console.log(r.status, t.length, process.argv[2]);
});' "<URL>" "<OUTPUT_FILE>" "de,en;q=0.8"
```

```bash
DIR=src/lib/__fixtures__

curl -sSL -A "$UA" -H 'Accept-Language: de,en;q=0.8' \
  "$BASE/index.htm.de" -o "$DIR/leagues.html"

curl -sS -A "$UA" -H 'Accept-Language: de,en;q=0.8' \
  "$WA/leaguePage?championship=<CHAMP>&preferredLanguage=German" -o "$DIR/groups.html"

curl -sS -A "$UA" -H 'Accept-Language: de,en;q=0.8' \
  "$WA/groupPage?championship=<CHAMP>&group=<GROUP>&preferredLanguage=German" -o "$DIR/group.html"

curl -sS -A "$UA" -H 'Accept-Language: en,de;q=0.8' \
  "$WA/teamPortrait?teamtable=<TEAMTABLE>&championship=<CHAMP>&group=<GROUP>&preferredLanguage=English" \
  -o "$DIR/team.html"
```

Spaces in `<CHAMP>` are fine as `+` or literal spaces; `curl` and the scraper's
`buildUrl` both URL-encode them.

## Step 1b — Re-apply the fakes and check feature coverage

After replacing a team page, put the time flags back. The live markup of a flagged time cell (English page) is:

```html
<td nowrap="nowrap" alt="Rescheduled, Original Date: Sa. 12.12.2026 16:00" class="left" title="Rescheduled, Original Date: Sa. 12.12.2026 16:00">
  16:00
  &nbsp;v
  &nbsp;</td>
```

Tooltips seen live: `v` → "Rescheduled, Original Date: …" / "verlegt, ursprünglicher Termin: …"; `t/v` → "Home Right Exchanged/Rescheduled, Original Date: …" / "Heimrecht getauscht/verlegt, ursprünglicher Termin: …". The tooltip for `t` alone ("Home Right Exchanged") is a guess — no sampled live page had `t` without `v`.

Keep at least one `v`, one `t` and one `t/v` row in `team.html` (asserted in `click-tt-scraper.spec.ts`), and pick rows no other test asserts on.

Then check that every parser feature still has data in the fixtures — a refresh can silently drop one: two schedule tables, `&nbsp;` in team names, the club link in the `Ort` cell, the roster table (`Rang`/`Rank` header), time flags, multiple venues, venue numbers > 1, continuation rows, rows without a hall link, a row linking another club.

## Step 2 — Derive the exact expected values

Never hand-count the HTML. Run the **real scraper** over the new fixtures with a throwaway dump spec, copy the numbers/rows it prints, then delete the spec:

```ts
// src/lib/click-tt-dump.spec.ts  (TEMPORARY — delete after use)
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, test, vi } from 'vitest';
import { fetchGroups, fetchLeagues, fetchMatches, fetchTeams } from './click-tt-scraper';

describe('dump', () => {
    const DIR = join(__dirname, '__fixtures__');
    const forUrl = (u: string) =>
        readFileSync(join(DIR,
            u.includes('teamPortrait') ? (u.includes('teamtable=1732195') ? 'team-thun.html' : 'team.html')
                : u.includes('groupPage') ? 'group.html'
                : u.includes('leaguePage') ? 'groups.html'
                : u.includes('clubInfoDisplay') ? 'club-venues.html'
                : u.includes('clubMeetings') ? 'club-meetings.html' : 'leagues.html'), 'utf-8');
    beforeEach(() => vi.stubGlobal('fetch', vi.fn((i: string | URL) =>
        Promise.resolve({
            ok: true, status: 200, statusText: 'OK',
            text: () => Promise.resolve(forUrl(i.toString()))
        } as Response))));
    afterEach(() => vi.unstubAllGlobals());

    test('dump', async () => {
        // eslint-disable-next-line no-console
        console.log('DUMP', JSON.stringify({
            leagues: await fetchLeagues(),
            groups: await fetchGroups('<CHAMP>'),
            teams: await fetchTeams('<CHAMP>', '<GROUP>'),
            matches: await fetchMatches('<CHAMP>', '<GROUP>', '<TEAMTABLE>'),
        }, null, 2));
    });
});
```

```bash
npx vitest run src/lib/click-tt-dump.spec.ts 2>&1 | sed -n '/DUMP/,/^}/p'
rm -f src/lib/click-tt-dump.spec.ts   # always remove the throwaway spec
```

## Step 3 — Update the dependent tests

Using the dumped values, update the concrete assertions:

- `src/lib/click-tt-scraper.spec.ts` — the league/group/team/match counts, the spot-checked names + `championship`/`group`/`teamtable` ids, and the example match rows in `fetchMatches`.
- `e2e-tests/scraping-flow.e2e.ts` — the league name to click, the group name, the `listitem` counts (leagues, groups, teams), the full team-name list, the
  `row` count (header + matches), the concrete match rows, and the defaulted **Proposed Date & Time** value (from the first match via
  `parseClickTtDateTime`).
- `e2e-tests/clash-checks.e2e.ts` and `e2e-tests/opponent-captain.e2e.ts` — they rely on concrete fixture match dates/times (e.g. Burgdorf–Thun on 04.12.2026 19:30). Grep `src` and `e2e-tests` for any date, time or team name you changed.

## Step 4 — Verify (do not skip)

```bash
npm run lint                                      # tsc source + e2e + eslint
npx vitest run src/lib/click-tt-scraper.spec.ts   # unit spec
npx playwright test e2e-tests/scraping-flow.e2e.ts  # includes the axe a11y check
```

All three must pass. The e2e server is started by Playwright with
`APP_CLICK_TT_FIXTURES_DIR=./src/lib/__fixtures__` (see `playwright.config.ts`), so the flow runs entirely offline against the fixtures you just refreshed.

`npx playwright test` runs on the host and needs the local TLS certs (`scripts/create-certs.sh`). `npm run e2e` runs the whole suite in Docker and needs network access for the first run of a day, which pulls the base image.

## Conventions and Gotchas

- Confirm `team.html` is English (`lang="en"`, day names `Sat.`/`Mon.`); otherwise the day-name assertions break.
- The proposed-date default comes only from matches whose `date`/`time` parse (`dd.mm.yyyy` + `HH:mm`); a time of `00:00` becomes `…T00:00`.
- For running/tests commands see the `app-npm-scripts` skill; for the beer.css / heading selector traps in the e2e file see the `app-testing` skill.
