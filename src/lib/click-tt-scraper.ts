import { type HTMLElement, parse } from 'node-html-parser';
import config from '../config';
import { ClickTTError, ClickTTTimeoutError, InternalError } from './errors';
import { fetchText, HttpStatusError, HttpTimeoutError } from './http-client';
import type { Venue } from './models';
import { withUniqueVenueNumbers } from './venues';

// ponytail: fixture loading is dev/E2E-only and uses `node:fs`. The import is
// dynamic with a non-literal specifier so the Cloudflare Worker bundle never
// pulls in `node:fs` / `node:path` — this branch never runs on the Worker
// (no fixtures dir configured there).

export type ClickTTLanguage = 'English' | 'German' | 'French' | 'Italian';

/**
 * Marker embedded in a click-tt URL to force a transient ClickTTError in Fixture
 * Mode. E2E-only: it exercises the scrape-failure path without a live outage.
 */
export const E2E_ERROR_MARKER = 'E2E_ERROR';

const BASE_URL = 'https://www.click-tt.ch';
const WA_URL = `${BASE_URL}/cgi-bin/WebObjects/nuLigaTTCH.woa/wa`;

/** Start page that lists every available championship (league). */
const START_URL = `${BASE_URL}/index.htm.de`;
/** League page that lists every group of a championship. */
const LEAGUE_URL = `${WA_URL}/leaguePage?championship={championship}&preferredLanguage={preferredLanguage}`;
/** Plain group page; lists every team (with its `teamPortrait` link) of a group. */
const GROUP_URL = `${WA_URL}/groupPage?championship={championship}&group={group}&preferredLanguage={preferredLanguage}`;
/** Team page; lists the team's matches (complete schedule). */
const TEAM_URL = `${WA_URL}/teamPortrait?teamtable={teamtable}&championship={championship}&group={group}&preferredLanguage={preferredLanguage}`;
/** Club page; lists the club's venues ("Spiellokal N" / "Matchlocation N"). */
const CLUB_URL = `${WA_URL}/clubInfoDisplay?club={club}`;
/** Club meeting search; lists a club's meetings in a date range (`onlyHomeMeetings=true` keeps rows where the club is the home team). */
const CLUB_MEETINGS_URL = `${WA_URL}/clubMeetings?club={club}&searchType=1&searchTimeRangeFrom={from}&searchTimeRangeTo={to}&onlyHomeMeetings=true`;

export interface League {
  name: string;
  championship: string;
}

export interface Group {
  name: string;
  championship: string;
  group: string;
}

export interface Team {
  name: string;
  championship: string;
  group: string;
  teamtable: string;
}

export interface PlayerOnTeam {
  name: string;
}

export interface Match {
  day: string;
  date: string;
  /** `HH:MM`, without click-tt's markers. Absent while click-tt shows `00:00`: the time is not set yet. */
  time?: string;
  /** click-tt's `v` after the time: rescheduled ("verschoben"). Set by `fetchMatches` only (the match picker shows it). */
  postponed?: boolean;
  homeTeam: string;
  guestTeam: string;
  /** Venue number of the home hall, from the row's `Ort` cell link (`(n)`); undefined when the league assigns no hall. */
  venueNumber?: number | undefined;
}

/** Identity of a click-tt match, enough to locate its row on a team page. */
export type MatchIdentity = Pick<Match, 'date' | 'time' | 'homeTeam' | 'guestTeam'>;

/**
 * click-tt as the app sees it. Handlers reach it through `app.clickTT` only; specs
 * pass a fake (`src/lib/__test-utils__/click-tt.ts`). ADR-0036.
 */
export interface ClickTT {
  /** Every championship (league) on the start page. */
  readonly fetchLeagues: () => Promise<League[]>;
  /** Every group of a championship. */
  readonly fetchGroups: (
    championship: string,
    preferredLanguage?: ClickTTLanguage,
  ) => Promise<Group[]>;
  /** Every team of a group, with the `teamtable` id of its team page. */
  readonly fetchTeams: (
    championship: string,
    group: string,
    preferredLanguage?: ClickTTLanguage,
  ) => Promise<Team[]>;
  /** A team's complete schedule. */
  readonly fetchMatches: (
    championship: string,
    group: string,
    teamtable: string,
    preferredLanguage?: ClickTTLanguage,
  ) => Promise<Match[]>;
  /** A team's roster; empty when its page lists none. */
  readonly fetchPlayers: (
    championship: string,
    group: string,
    teamtable: string,
    preferredLanguage?: ClickTTLanguage,
  ) => Promise<PlayerOnTeam[]>;
  /** The home team's club id for one Match of a team; undefined when its row links no club. */
  readonly fetchClubId: (
    championship: string,
    group: string,
    teamtable: string,
    identity: MatchIdentity,
    preferredLanguage?: ClickTTLanguage,
  ) => Promise<string | undefined>;
  /** A club's venues, by venue number. */
  readonly fetchVenues: (clubId: string) => Promise<Venue[]>;
  /** A club's home Matches in a date range (`DD.MM.YYYY`). */
  readonly fetchClubMeetings: (clubId: string, from: string, to: string) => Promise<Match[]>;
}

/**
 * Fills `{placeholder}` tokens in a URL template with URL-encoded values.
 */
function buildUrl(template: string, params: Record<string, string>): string {
  return template.replace(/\{(\w+)}/g, (_match, key: string) => {
    const value = params[key];
    if (value === undefined) {
      throw new Error(`Missing URL parameter: ${key}`);
    }
    return encodeURIComponent(value);
  });
}

function decode(s: string): string {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function queryParam(href: string, name: string): string | null {
  try {
    return new URL(decode(href), BASE_URL).searchParams.get(name);
  } catch {
    return null;
  }
}

/**
 * Maps a requested click-tt.ch URL to the name of the local HTML fixture that
 * mirrors that page. Mirrors the routing used by the unit-test fixtures so the
 * full scraping flow can run end-to-end without hitting the live site.
 */
function fixtureNameForUrl(url: string): string {
  if (url.includes('teamPortrait')) {
    const teamtable = queryParam(url, 'teamtable');
    if (teamtable === '1732195') {
      return 'team-thun.html';
    }
    return 'team.html';
  }
  if (url.includes('groupPage')) {
    return 'group.html';
  }
  if (url.includes('leaguePage')) {
    return 'groups.html';
  }
  if (url.includes('clubInfoDisplay')) {
    return 'club-venues.html';
  }
  if (url.includes('clubMeetings')) {
    return 'club-meetings.html';
  }
  if (url.includes('index.htm')) {
    return 'leagues.html';
  }
  throw new Error(`No fixture for URL: ${url}`);
}

async function fetchHtml(url: string): Promise<HTMLElement> {
  // Offline/E2E mode: serve downloaded HTML fixtures instead of live requests.
  const fixturesDir = config.get('click-tt-fixtures-dir');
  if (fixturesDir) {
    if (url.includes(E2E_ERROR_MARKER)) {
      // ponytail: E2E-only failure seam — lets e2e force a ClickTTError on any
      // scrape step without touching the network or the fixture files.
      throw new ClickTTError(`click-tt.ch returned 503 (e2e error marker) on url ${url}`);
    }
    // ponytail: dynamic, non-literal import — keeps node:fs out of the Worker bundle.
    const fsMod = 'node:fs';
    const pathMod = 'node:path';
    // A non-literal import() is typed `any`; the specifiers above name the modules.
    const [fsNs, pathNs] = await Promise.all([
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- see above
      import(fsMod) as Promise<typeof import('node:fs')>,
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- see above
      import(pathMod) as Promise<typeof import('node:path')>,
    ]);
    const html = fsNs.readFileSync(pathNs.join(fixturesDir, fixtureNameForUrl(url)), 'utf-8');
    return parse(html);
  }
  try {
    return parse(await fetchText(url, { timeoutMs: config.get('click-tt-fetch-timeout-ms') }));
  } catch (err) {
    if (err instanceof HttpTimeoutError) {
      throw new ClickTTTimeoutError(err.url, err.timeoutMs, { cause: err.cause });
    }
    if (err instanceof HttpStatusError) {
      throw new ClickTTError(
        `click-tt.ch returned ${err.status} ${err.statusText} on url ${err.url}`,
        { cause: err },
      );
    }
    throw err;
  }
}

/** click-tt answered with status 200, but not with the expected page (bot protection, unknown team, changed markup). */
function unreadablePage(url: string, page: HTMLElement): ClickTTError {
  // The title tells a bot-protection page from a click-tt page in the log.
  const content = normalizeWhitespace(page.querySelector('title')?.text ?? page.text).slice(0, 200);
  return new ClickTTError(
    `click-tt.ch returned a page without a recognisable schedule (status ok, page "${content}") on url ${url}`,
  );
}

/**
 * Scrapes the click-tt.ch start page and returns every championship (league)
 * the user can drill down into.
 */
async function fetchLeagues(): Promise<League[]> {
  const root = await fetchHtml(START_URL);
  const links = root.querySelectorAll('a[href*="leaguePage"]');
  const seen = new Set<string>();
  const leagues: League[] = [];
  for (const link of links) {
    const href = link.getAttribute('href');
    const name = normalizeWhitespace(link.text);
    if (!href || !name) {
      continue;
    }
    const championship = queryParam(href, 'championship');
    if (!championship) {
      continue;
    }
    if (seen.has(championship)) {
      continue;
    }
    seen.add(championship);
    leagues.push({ name: decode(name), championship });
  }
  return leagues;
}

/**
 * Scrapes a league page and returns every group (e.g. "HE 2. Liga Gr. 1")
 * of the given championship.
 */
async function fetchGroups(
  championship: string,
  preferredLanguage: ClickTTLanguage = 'German',
): Promise<Group[]> {
  const root = await fetchHtml(buildUrl(LEAGUE_URL, { championship, preferredLanguage }));
  const links = root.querySelectorAll('a[href*="groupPage"]');
  const seen = new Set<string>();
  const groups: Group[] = [];
  for (const link of links) {
    const href = link.getAttribute('href');
    const name = normalizeWhitespace(link.text);
    if (!href || !name) {
      continue;
    }
    const group = queryParam(href, 'group');
    if (!group) {
      continue;
    }
    // Ignore links that point at sub-views (table, statistics, ...) rather
    // than a plain group; those carry a displayTyp/displayDetail/type param.
    if (
      queryParam(href, 'displayTyp')
      || queryParam(href, 'displayDetail')
      || queryParam(href, 'type')
    ) {
      continue;
    }
    if (seen.has(group)) {
      continue;
    }
    seen.add(group);
    groups.push({ name: decode(name), championship, group });
  }
  return groups;
}

function normalizeWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/**
 * Reads a row cell that the caller has already confirmed present with a
 * `cells.length` guard, so a missing cell is a bug in that guard.
 */
function cellAt(cells: HTMLElement[], index: number): HTMLElement {
  const cell = cells[index];
  if (!cell) {
    throw new InternalError(
      `click-tt row has no cell ${index}: the caller's guard let ${cells.length} cells through`,
    );
  }
  return cell;
}

/**
 * Reads a schedule time cell ("16:00", "16:00 v", "20:00 t/v"): the bare time,
 * or none, since click-tt's `00:00` means "time not set yet" (so does anything
 * that is not `HH:MM`). The markers after the time are `postponedCell`'s.
 */
function timeOf(cell: HTMLElement): Pick<Match, 'time'> {
  const time = cell.text.trim().split(/\s+/)[0] ?? '';
  return /^\d{2}:\d{2}$/.test(time) && time !== '00:00' ? { time } : {};
}

/**
 * The time cell's postponed flag: marker `v` (rescheduled), also within `t/v`.
 * A lone `t` (home right exchanged, "Heimrecht getauscht") stays hidden by
 * user decision (ticket 34), so it is dropped.
 */
function postponedOf(cell: HTMLElement): boolean {
  const markers = cell.text.trim().split(/\s+/)[1] ?? '';
  return markers.split('/').includes('v');
}

/**
 * Scrapes a plain group page and returns every team of the group together with
 * the `teamtable` id needed to open its team page.
 */
async function fetchTeams(
  championship: string,
  group: string,
  preferredLanguage: ClickTTLanguage = 'German',
): Promise<Team[]> {
  const root = await fetchHtml(buildUrl(GROUP_URL, { championship, group, preferredLanguage }));
  const links = root.querySelectorAll('a[href*="teamPortrait"]');
  const seen = new Set<string>();
  const teams: Team[] = [];
  for (const link of links) {
    const href = link.getAttribute('href');
    const name = normalizeWhitespace(link.text);
    if (!href || !name) {
      continue;
    }
    const teamtable = queryParam(href, 'teamtable');
    if (!teamtable) {
      continue;
    }
    if (seen.has(teamtable)) {
      continue;
    }
    seen.add(teamtable);
    teams.push({ name: decode(name), championship, group, teamtable });
  }
  return teams;
}

/**
 * Scrapes the matches of a single team from its team page (`teamPortrait`).
 * The page lists the matches across one or more schedule tables (e.g. first
 * and second half of the season); all of them are parsed.
 *
 * Throws a `ClickTTError` for a page without any result table: not a team page.
 */
async function fetchMatches(
  championship: string,
  group: string,
  teamtable: string,
  preferredLanguage: ClickTTLanguage = 'German',
): Promise<Match[]> {
  const url = buildUrl(TEAM_URL, { teamtable, championship, group, preferredLanguage });
  const root = await fetchHtml(url);

  const tables = root.querySelectorAll('table.result-set');
  // ponytail: any result table marks a team page, so a column change inside the schedule tables
  // still yields an empty list (the club-info table remains); upgrade path: recognise the
  // schedule tables themselves.
  if (tables.length === 0) {
    throw unreadablePage(url, root);
  }
  const matches: Match[] = [];
  const seen = new Set<string>();
  for (const table of tables) {
    const rows = table.querySelectorAll('tr');
    for (const row of rows) {
      const cells = row.querySelectorAll('td');
      if (cells.length < 8) {
        continue;
      }
      const day = cellAt(cells, 0).text.trim();
      const date = cellAt(cells, 1).text.trim();
      // Only rows whose second cell is an actual date are match rows; this
      // skips the club-info and player-ranking tables on the team page.
      if (!/^\d{2}\.\d{2}\.\d{4}$/.test(date)) {
        continue;
      }
      const time = timeOf(cellAt(cells, 2));
      const postponed = postponedOf(cellAt(cells, 2));
      // cells[3] = location, cells[4] = round
      const homeTeam = cellAt(cells, 5)
        .text.replace(/\u00a0/g, ' ')
        .trim();
      const guestTeam = cellAt(cells, 7)
        .text.replace(/\u00a0/g, ' ')
        .trim();
      if (!homeTeam || !guestTeam) {
        continue;
      }
      const key = `${date}|${time.time ?? ''}|${homeTeam}|${guestTeam}`;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      matches.push({ day, date, ...time, postponed, homeTeam, guestTeam });
    }
  }
  return matches;
}

/**
 * Scrapes the roster (player list) of a single team from its team page
 * (`teamPortrait`). The page lists the players in a ranking table with columns
 * for rank, name, classification, and statistics. Returns an empty array when
 * the page does not include a roster table.
 */
async function fetchPlayers(
  championship: string,
  group: string,
  teamtable: string,
  preferredLanguage: ClickTTLanguage = 'German',
): Promise<PlayerOnTeam[]> {
  const root = await fetchHtml(
    buildUrl(TEAM_URL, { teamtable, championship, group, preferredLanguage }),
  );

  const tables = root.querySelectorAll('table.result-set');
  for (const table of tables) {
    const headerCells = table.querySelectorAll('th');
    const hasRankHeader = [...headerCells].some((cell) => /^(Rang|Rank)$/.test(cell.text.trim()));
    if (!hasRankHeader) {
      continue;
    }

    // ponytail: O(n) scan per table — the player table has at most ~30 rows.
    const players: PlayerOnTeam[] = [];
    const rows = table.querySelectorAll('tr');
    for (const row of rows) {
      const cells = row.querySelectorAll('td');
      if (cells.length < 2) {
        continue;
      }
      const rank = cellAt(cells, 0).text.trim();
      // Skip summary rows (Einzel/Doppel/Total) — they have no rank.
      if (!rank || !/^\d/.test(rank)) {
        continue;
      }
      const name = cellAt(cells, 1)
        .text.replace(/\u00a0/g, ' ')
        .trim();
      if (!name) {
        continue;
      }
      players.push({ name: decode(name) });
    }
    return players;
  }
  return [];
}

/**
 * Extracts the home team's club ID for a given match from a team page
 * (`teamPortrait`): the postponed match's row `Ort` cell links to the home
 * club (the rescheduled match is played at the home team's hall). Equals the
 * organizer's club when the organizer is the home team; otherwise it is the
 * opponent's club. Returns undefined when the row is missing or its `Ort` cell
 * carries no club link.
 */
export function extractClubId(root: HTMLElement, identity: MatchIdentity): string | undefined {
  for (const row of root.querySelectorAll('table.result-set tr')) {
    const cells = row.querySelectorAll('td');
    if (cells.length < 8) {
      continue;
    }
    const date = cellAt(cells, 1).text.trim();
    if (!/^\d{2}\.\d{2}\.\d{4}$/.test(date)) {
      continue;
    }
    const { time } = timeOf(cellAt(cells, 2));
    const homeTeam = cellAt(cells, 5)
      .text.replace(/\u00a0/g, ' ')
      .trim();
    const guestTeam = cellAt(cells, 7)
      .text.replace(/\u00a0/g, ' ')
      .trim();
    if (
      date !== identity.date
      || time !== identity.time
      || homeTeam !== identity.homeTeam
      || guestTeam !== identity.guestTeam
    ) {
      continue;
    }
    const href = cellAt(cells, 3).querySelector('a[href*="clubInfoDisplay"]')?.getAttribute('href');
    if (!href) {
      return undefined;
    }
    return queryParam(href, 'club') ?? undefined;
  }
  return undefined;
}

/**
 * Fetches a team page and returns the home team's club ID for the given match,
 * or undefined when the row has no club link. Thin seam over `extractClubId`
 * so callers never touch the raw page HTML.
 */
async function fetchClubId(
  championship: string,
  group: string,
  teamtable: string,
  identity: MatchIdentity,
  preferredLanguage: ClickTTLanguage = 'German',
): Promise<string | undefined> {
  const root = await fetchHtml(
    buildUrl(TEAM_URL, { teamtable, championship, group, preferredLanguage }),
  );
  return extractClubId(root, identity);
}

/**
 * Parses a venue address line like "Dennigkofenweg 169, 3072 Ostermundigen,
 * Schweiz" into address / postalCode / city. A trailing country token
 * (Schweiz/Swiss/Suisse/Svizzera) is dropped.
 */
function parseVenueAddress(line: string): {
  address: string;
  postalCode: string;
  city: string;
} | null {
  const parts = line
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
  if (parts.length < 2) {
    return null;
  }
  if (/^(?:Schweiz|Swiss|Suisse|Svizzera)$/i.test(parts.at(-1) ?? '')) {
    parts.pop();
  }
  if (parts.length < 2) {
    return null;
  }
  const address = parts[0];
  const location = parts[parts.length - 1];
  const m = location && /^(\d{4})\s+(.+)$/.exec(location);
  const postalCode = m?.[1];
  const city = m?.[2];
  if (!address || !postalCode || !city) {
    return null;
  }
  return { address, postalCode, city };
}

/**
 * Scrapes the venue list of a club from its club info page (`clubInfoDisplay`).
 * Venue numbers are 1-based and follow the order on the page; of several venues with
 * one number the first is kept. Returns an empty
 * array when the page lists no venues.
 */
async function fetchVenues(clubId: string): Promise<Venue[]> {
  const root = await fetchHtml(buildUrl(CLUB_URL, { club: clubId }));

  const venues: Venue[] = [];
  for (const heading of root.querySelectorAll('h2')) {
    const match = /^(?:Spiellokal|Matchlocation)\s+(\d+)$/i.exec(heading.text.trim());
    if (!match) {
      continue;
    }
    // ponytail: on the live site the venue <h2> sits inside a <p> wrapper, so
    // the venue <p> is the wrapper's next sibling, not the heading's.
    const venueP = heading.nextElementSibling ?? heading.parentNode.nextElementSibling;
    const lines = (venueP?.text ?? '')
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
    const parsed = parseVenueAddress(lines[1] ?? '');
    if (!lines[0] || !parsed) {
      continue;
    }
    venues.push({
      venueNumber: Number(match[1]),
      name: lines[0],
      shortName: lines[0].split(', ')[0] ?? lines[0],
      ...parsed,
    });
  }
  return withUniqueVenueNumbers(venues).sort((a, b) => a.venueNumber - b.venueNumber);
}

/**
 * Derives the season window for a championship ("MTTV 26/27") as the date range
 * the season occupies, `01.07.<first>` to `30.06.<second>` (seasons run
 * Aug→Jul). Returns undefined when the championship carries no `YY/YY` year pair.
 */
export function seasonWindow(championship: string):
  | {
      from: string;
      to: string;
    }
  | undefined {
  const m = /(\d{2})\/(\d{2})$/.exec(championship);
  const first = m?.[1];
  const second = m?.[2];
  if (first === undefined || second === undefined) {
    return undefined;
  }
  return { from: `01.07.20${first}`, to: `30.06.20${second}` };
}

/** Extracts the venue number from a row's `Ort` cell link (`(n)`); undefined when the row has no hall link. */
function venueNumberFromOrtCell(cell: HTMLElement): number | undefined {
  const link = cell.querySelector('a[href*="clubInfoDisplay"]');
  const m = /\((\d+)\)/.exec(link?.text ?? '');
  return m?.[1] !== undefined ? Number(m[1]) : undefined;
}

/**
 * True when the row is one of the club's own home meetings: its `Ort` cell
 * links the home club (`clubInfoDisplay?club=<clubId>`). A row without a hall
 * link is still a home meeting — the venue-less leagues (e.g. DA 1.Liga) play
 * at the home club but click-tt assigns no hall.
 */
function isClubHomeMeeting(ortCell: HTMLElement, clubId: string): boolean {
  const href = ortCell.querySelector('a[href*="clubInfoDisplay"]')?.getAttribute('href');
  if (!href) {
    return true;
  }
  return queryParam(href, 'club') === clubId;
}

/**
 * Fetches a club's home Matches for a date range from the club meeting search
 * (`clubMeetings`). The request passes `onlyHomeMeetings=true`; rows where the
 * club is not the home team (venue link to another club) are filtered out
 * defensively. Matches without a venue link yield `venueNumber` undefined.
 *
 * Throws a `ClickTTError` for a page that shows neither a schedule nor click-tt's empty search result.
 */
async function fetchClubMeetings(clubId: string, from: string, to: string): Promise<Match[]> {
  const url = buildUrl(CLUB_MEETINGS_URL, { club: clubId, from, to });
  const root = await fetchHtml(url);

  const tables = root.querySelectorAll('table.result-set');
  // Without home Matches in the period click-tt leaves the table out and shows the search form only.
  if (
    tables.length === 0
    && root.querySelector('form.search-query[action$="/clubMeetings"]') !== null
  ) {
    return [];
  }

  const matches: Match[] = [];
  const seen = new Set<string>();
  // Same-day rows share one day/date cell pair — click-tt spans the two cells
  // over the block (`tabelle-rowspan`) and repeats the time on continuation
  // rows. The inherited day/date is updated on every row that carries a real
  // date, before the home-meeting filter, so a filtered leading row still
  // feeds the correct date to its continuation row.
  let lastDay = '';
  let lastDate = '';
  for (const table of tables) {
    const rows = table.querySelectorAll('tr');
    for (const row of rows) {
      const cells = row.querySelectorAll('td');
      if (cells.length < 9) {
        continue;
      }
      const dayCell = cellAt(cells, 0).text.trim();
      const dateCell = cellAt(cells, 1).text.trim();
      const day = dayCell || lastDay;
      const date = dateCell || lastDate;
      if (!/^\d{2}\.\d{2}\.\d{4}$/.test(date)) {
        continue;
      }
      lastDay = day;
      lastDate = date;
      const ortCell = cells[3];
      if (ortCell === undefined || !isClubHomeMeeting(ortCell, clubId)) {
        continue;
      }
      const time = timeOf(cellAt(cells, 2));
      const homeTeam = cellAt(cells, 6)
        .text.replace(/\u00a0/g, ' ')
        .trim();
      const guestTeam = cellAt(cells, 8)
        .text.replace(/\u00a0/g, ' ')
        .trim();
      if (!homeTeam || !guestTeam) {
        continue;
      }
      const key = `${date}|${time.time ?? ''}|${homeTeam}|${guestTeam}`;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      matches.push({
        day,
        date,
        ...time,
        homeTeam,
        guestTeam,
        venueNumber: venueNumberFromOrtCell(ortCell),
      });
    }
  }
  // No row carried a date: not the schedule page, or its columns changed.
  if (!lastDate) {
    throw unreadablePage(url, root);
  }
  return matches;
}

/** The real click-tt: scrapes click-tt.ch, or reads the fixtures in Fixture Mode. */
export const clickTT: ClickTT = {
  fetchLeagues,
  fetchGroups,
  fetchTeams,
  fetchMatches,
  fetchPlayers,
  fetchClubId,
  fetchVenues,
  fetchClubMeetings,
};
