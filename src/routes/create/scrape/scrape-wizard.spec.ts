import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { App } from '../../../app';
import { type AppClock, serverClock } from '../../../lib/clock';
import { zurichClockAt } from '../../../lib/__test-utils__/clock';
import {
  createApp as createMockApp,
  type MockOptions,
} from '../../../lib/__test-utils__/create-app';
import { hangUntilAborted } from '../../../lib/__test-utils__/hanging-fetch';
import { httpPageSource } from '../../../lib/click-tt-http-source';
import { clickTTOver } from '../../../lib/click-tt-scraper';
import { ClickTTError } from '../../../lib/errors';
import { handleScrapeGroupsGet } from './groups-get';
import { handleScrapeLeaguesGet } from './leagues-get';
import { handleScrapeMatchesGet } from './matches-get';
import { handleScrapeTeamsGet } from './teams-get';

const FIXTURES_DIR = join(__dirname, '../../../lib/__fixtures__');

function fixture(name: string): string {
  return readFileSync(join(FIXTURES_DIR, name), 'utf-8');
}

/**
 * Routes a requested click-tt.ch URL to the matching fixture, mirroring the
 * scraper's own fixture-name mapping so the handlers can render offline.
 */
function fixtureForUrl(url: string): string {
  if (url.includes('teamPortrait')) {
    return url.includes('teamtable=1732195') ? fixture('team-thun.html') : fixture('team.html');
  }
  if (url.includes('groupPage')) {
    return fixture('group.html');
  }
  if (url.includes('leaguePage')) {
    return fixture('groups.html');
  }
  if (url.includes('index.htm')) {
    return fixture('leagues.html');
  }
  throw new Error(`No fixture for URL: ${url}`);
}

function stubClickTtFetch(): void {
  vi.stubGlobal(
    'fetch',
    vi.fn((input: string | URL) => {
      const url = typeof input === 'string' ? input : input.toString();
      return Promise.resolve({
        ok: true,
        status: 200,
        statusText: 'OK',
        text: () => Promise.resolve(fixtureForUrl(url)),
      } as Response);
    }),
  );
}

/** Serves one page for every request; the default is empty, so the wizard's lists are too. */
function stubClickTtPage(page = '<html><body></body></html>'): void {
  vi.stubGlobal(
    'fetch',
    vi.fn(() =>
      Promise.resolve({
        ok: true,
        status: 200,
        statusText: 'OK',
        text: () => Promise.resolve(page),
      } as Response),
    ),
  );
}

// The real port: its HTTP source sits over the stubbed global `fetch`.
const clickTT = clickTTOver(httpPageSource(10_000));

let clock: AppClock = serverClock;

/** The spec's apps read `clock`, which a test pins to a day, and scrape the stubbed click-tt pages. */
function createApp(options: MockOptions = {}): App {
  return createMockApp({ clock, clickTT, ...options });
}

beforeEach(() => {
  stubClickTtFetch();
  clock = serverClock;
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('scrape wizard GET handlers', () => {
  describe('handleScrapeLeaguesGet', () => {
    test('lists every league from the start-page fixture with drill-down links', async () => {
      const app = createApp();

      const response = await handleScrapeLeaguesGet(app);
      const html = await response.text();

      expect(html).toContain('class="site-header__title">Choose your league</h1>');
      // One page title: the header h1, not repeated in the content.
      expect(html).not.toMatch(/<h2|<caption/);
      expect(html).toContain('MTTV 2026/27');
      expect(html).toContain('Nationalliga 2026/27');
      expect(html).toContain('href="/create/scrape/groups?championship=MTTV%2026%2F27');
      expect((html.match(/href="\/create\/scrape\/groups\?/g) ?? []).length).toBe(12);
      // Mint mode: back goes to the wizard start.
      expect(html).toContain('href="/create/scrape"');
    });

    test('shows the empty message when no leagues are loadable', async () => {
      stubClickTtPage();
      const app = createApp();

      const response = await handleScrapeLeaguesGet(app);
      const html = await response.text();

      expect(html).toContain('No leagues could be loaded.');
      expect(html).not.toContain('<ul class="list border">');
    });
  });

  describe('handleScrapeGroupsGet', () => {
    test('lists the league groups with team drill-down links', async () => {
      const app = createApp({
        queries: { championship: 'MTTV 26/27', leagueName: 'MTTV 2026/27' },
      });

      const response = await handleScrapeGroupsGet(app);
      const html = await response.text();

      expect(html).toContain('class="site-header__title">Choose your group</h1>');
      // One page title: the header h1, not repeated in the content.
      expect(html).not.toMatch(/<h2|<caption/);
      expect(html).toContain('<strong>MTTV 2026/27</strong>');
      expect(html).toContain('O40 1. Liga');
      expect(html).toContain('HE 1. Liga');
      expect(html).toContain('HE 2. Liga Gr. 1');
      expect(html).toContain(
        'href="/create/scrape/teams?championship=MTTV%2026%2F27&amp;group=219397',
      );
      expect(html).toContain('href="/create/scrape"');
    });

    test('shows the empty message and ignores leftover change parameters (mint back link)', async () => {
      stubClickTtPage();
      const app = createApp({
        queries: {
          championship: 'MTTV 26/27',
          sessionId: 'sess-1',
          organizerPassword: 'organizer-secret',
        },
      });

      const response = await handleScrapeGroupsGet(app);
      const html = await response.text();

      expect(html).toContain('No groups found for this league.');
      expect(html).not.toContain('<ul class="list border">');
      expect(html).not.toContain('href="/edit/sess-1?organizerPassword=organizer-secret"');
      expect(html).toContain('href="/create/scrape"');
    });

    test('throws when the championship query parameter is missing', async () => {
      const app = createApp();

      await expect(handleScrapeGroupsGet(app)).rejects.toThrow(
        'Missing required parameter: championship',
      );
    });
  });

  describe('handleScrapeTeamsGet', () => {
    test('lists the group teams with matches drill-down links', async () => {
      const app = createApp({
        queries: {
          championship: 'MTTV 26/27',
          group: '219397',
          leagueName: 'MTTV 2026/27',
          groupName: 'O40 1. Liga',
        },
      });

      const response = await handleScrapeTeamsGet(app);
      const html = await response.text();

      expect(html).toContain('class="site-header__title">Choose your team</h1>');
      // One page title: the header h1, not repeated in the content.
      expect(html).not.toMatch(/<h2|<caption/);
      expect(html).toContain('Ostermundigen');
      expect(html).toContain('Thun');
      expect(html).toContain(
        'href="/create/scrape/matches?championship=MTTV%2026%2F27&amp;group=219397&amp;teamtable=1732193&amp;teamName=Ostermundigen',
      );
      expect(html).toContain(
        'href="/create/scrape/groups?championship=MTTV%2026%2F27&amp;leagueName=MTTV%202026%2F27"',
      );
    });

    test('shows the empty message and ignores leftover change parameters (mint back link)', async () => {
      stubClickTtPage();
      const app = createApp({
        queries: {
          championship: 'MTTV 26/27',
          group: '219397',
          sessionId: 'sess-1',
          organizerPassword: 'organizer-secret',
        },
      });

      const response = await handleScrapeTeamsGet(app);
      const html = await response.text();

      expect(html).toContain('No teams found for this group.');
      expect(html).not.toContain('<ul class="list border">');
      expect(html).not.toContain('href="/edit/sess-1?organizerPassword=organizer-secret"');
      expect(html).toContain('href="/create/scrape/groups');
    });

    test('throws when the group query parameter is missing', async () => {
      const app = createApp({ queries: { championship: 'MTTV 26/27' } });

      await expect(handleScrapeTeamsGet(app)).rejects.toThrow('Missing required parameter: group');
    });

    test('throws when the championship query parameter is missing', async () => {
      const app = createApp({ queries: { group: '219397' } });

      await expect(handleScrapeTeamsGet(app)).rejects.toThrow(
        'Missing required parameter: championship',
      );
    });
  });

  describe('handleScrapeMatchesGet', () => {
    const OSTERMUNDIGEN = {
      championship: 'MTTV 26/27',
      group: '219397',
      teamtable: '1732193',
      teamName: 'Ostermundigen',
    };

    /** The fixture team's listed match dates, seen on `today`. */
    async function listedDates(today: string): Promise<string[]> {
      clock = zurichClockAt(today);
      const html = await (
        await handleScrapeMatchesGet(createApp({ queries: OSTERMUNDIGEN }))
      ).text();
      return [...html.matchAll(/name="date" value="(\d{2}\.\d{2}\.\d{4})"/g)].map(
        (match) => match[1] ?? '',
      );
    }

    // The e2e clock: the fixture's 7 first-half matches are played, its 7 second-half ones are not.
    beforeEach(() => {
      clock = zurichClockAt('2026-12-20T09:00:00');
    });

    test('shows German weekday labels in the German UI', async () => {
      const app = createApp({
        locale: 'de-CH',
        queries: {
          championship: 'MTTV 26/27',
          group: '219397',
          teamtable: '1732193',
          teamName: 'Ostermundigen',
        },
      });

      const html = await (await handleScrapeMatchesGet(app)).text();

      expect(html).toContain('>Do 14.01.2027</td>');
      expect(html).toContain('>Di 30.03.2027</td>');
      expect(html).not.toMatch(/Thu\.|Tue\./);
    });

    test('played Matches are not listed', async () => {
      expect(await listedDates('2026-12-20T09:00:00')).toEqual([
        '14.01.2027',
        '25.01.2027',
        '08.02.2027',
        '22.02.2027',
        '04.03.2027',
        '15.03.2027',
        '30.03.2027',
      ]);
    });

    test('a Match earlier today is listed: only the day counts', async () => {
      const dates = await listedDates('2027-01-14T23:59:00');

      expect(dates[0]).toBe('14.01.2027');
      expect(await listedDates('2027-01-15T00:00:00')).not.toContain('14.01.2027');
    });

    test('season over: one sentence instead of the table, and the Back link stays', async () => {
      clock = zurichClockAt('2027-03-31T09:00:00');
      const app = createApp({
        queries: { ...OSTERMUNDIGEN, leagueName: 'MTTV 2026/27', groupName: 'O40 1. Liga' },
      });

      const html = await (await handleScrapeMatchesGet(app)).text();

      expect(html).toContain('<p>This team has no upcoming matches to postpone.</p>');
      expect(html).not.toContain('No matches found for this team.');
      expect(html).not.toContain('<table');
      expect(html).toContain(
        'href="/create/scrape/teams?championship=MTTV%2026%2F27&amp;group=219397&amp;groupName=O40%201.%20Liga&amp;leagueName=MTTV%202026%2F27"',
      );
    });

    test('lists the team matches with one select form per match and opponent teamtables', async () => {
      const app = createApp({
        queries: {
          championship: 'MTTV 26/27',
          group: '219397',
          teamtable: '1732193',
          leagueName: 'MTTV 2026/27',
          groupName: 'O40 1. Liga',
          teamName: 'Ostermundigen',
        },
      });

      const response = await handleScrapeMatchesGet(app);
      const html = await response.text();

      expect(html).toContain('class="site-header__title">Choose the match to reschedule</h1>');
      // One page title: the header h1, not repeated in the content.
      expect(html).not.toMatch(/<h2|<caption/);
      // The weekday comes from the date in the UI's own labels, not click-tt's "Thu.".
      expect(html).toContain('>Th 14.01.2027</td>');
      expect(html).toContain('Thun');
      expect(html).toContain('Ostermundigen');
      // 7 unplayed match rows + 1 header row in the schedule table.
      expect((html.match(/<tr>/g) ?? []).length).toBe(8);
      // Exactly one submit button per match row (7 rows → 7 buttons),
      // none carrying the team as a button value.
      expect((html.match(/<button type="submit"/g) ?? []).length).toBe(7);
      expect(html).not.toContain('<button type="submit" name="teamName"');
      // The chosen team travels in every match form as a hidden field:
      // 7 match rows, each carrying the picked team.
      expect((html.match(/name="teamName"/g) ?? []).length).toBe(7);
      expect(html).toContain('name="teamName" value="Ostermundigen"');
      // Thun (the 14.01.2027 opponent) resolves to the team-thun teamtable.
      expect(html).toContain('name="opponentTeamtable" value="1732195"');
      // The picked team's roster is threaded as playerName hidden inputs in
      // every match form: 3 players × 7 match rows.
      expect((html.match(/name="playerName"/g) ?? []).length).toBe(21);
      expect(html).toContain('name="playerName" value="Linder, Christoph"');
      expect(html).toContain('name="playerName" value="Schmid, Oliver"');
      expect(html).toContain(
        'href="/create/scrape/teams?championship=MTTV%2026%2F27&amp;group=219397&amp;groupName=O40%201.%20Liga&amp;leagueName=MTTV%202026%2F27"',
      );
    });

    test('does not thread change-mode context into create forms or links', async () => {
      const app = createApp({
        queries: {
          championship: 'MTTV 26/27',
          group: '219397',
          teamtable: '1732193',
          leagueName: 'MTTV 2026/27',
          groupName: 'O40 1. Liga',
          teamName: 'Ostermundigen',
          sessionId: 'sess-1',
          organizerPassword: 'organizer-secret',
        },
      });

      const response = await handleScrapeMatchesGet(app);
      const html = await response.text();

      expect(html).not.toContain('name="sessionId"');
      expect(html).not.toContain('name="organizerPassword"');
      expect(html).not.toContain('href="/edit/sess-1?organizerPassword=organizer-secret"');
      // Mint back link is threaded as before.
      expect(html).toContain('href="/create/scrape/teams');
    });

    test('leaves the opponent teamtable empty when the opponent is missing from the group table', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn((input: string | URL) => {
          const url = typeof input === 'string' ? input : input.toString();
          const html = url.includes('groupPage')
            ? '<html><body></body></html>'
            : fixtureForUrl(url);
          return Promise.resolve({
            ok: true,
            status: 200,
            statusText: 'OK',
            text: () => Promise.resolve(html),
          } as Response);
        }),
      );
      const app = createApp({
        queries: {
          championship: 'MTTV 26/27',
          group: '219397',
          teamtable: '1732193',
          teamName: 'Ostermundigen',
        },
      });

      const html = await (await handleScrapeMatchesGet(app)).text();

      expect((html.match(/name="opponentTeamtable" value=""/g) ?? []).length).toBe(7);
    });

    test('shows the empty message when the team has no matches', async () => {
      stubClickTtPage('<table class="result-set"><tr><th>Club info</th></tr></table>');
      const app = createApp({
        queries: { championship: 'MTTV 26/27', group: '219397', teamtable: '1732193' },
      });

      const response = await handleScrapeMatchesGet(app);
      const html = await response.text();

      expect(html).toContain('No matches found for this team.');
      expect(html).not.toContain('<table');
    });

    test('throws when a required drill-down parameter is missing', async () => {
      const app = createApp({ queries: { championship: 'MTTV 26/27', group: '219397' } });

      await expect(handleScrapeMatchesGet(app)).rejects.toThrow(
        'Missing required parameter: teamtable',
      );
    });

    test('throws when the championship query parameter is missing', async () => {
      const app = createApp({ queries: { group: '219397', teamtable: '1732193' } });

      await expect(handleScrapeMatchesGet(app)).rejects.toThrow(
        'Missing required parameter: championship',
      );
    });

    test('throws when the group query parameter is missing', async () => {
      const app = createApp({ queries: { championship: 'MTTV 26/27', teamtable: '1732193' } });

      await expect(handleScrapeMatchesGet(app)).rejects.toThrow(
        'Missing required parameter: group',
      );
    });
  });

  describe('transient scrape failures', () => {
    const WIZARD_URL =
      'https://game-scheduler.localhost:3000/create/scrape/groups?championship=MTTV%2026%2F27';

    function stubFailedScrape(error: Error): void {
      vi.stubGlobal(
        'fetch',
        vi.fn(() => Promise.reject(error)),
      );
    }

    test('leagues step: an upstream click-tt error renders an inline alert with a retry to the same URL', async () => {
      stubFailedScrape(new ClickTTError('click-tt.ch returned 503'));
      const app = createApp({ headers: { 'HX-Current-URL': WIZARD_URL } });

      const response = await handleScrapeLeaguesGet(app);
      const html = await response.text();

      expect(response.status).toBe(400);
      expect(html).toContain('role="alert"');
      expect(html).toContain('click-tt.ch is currently reporting an error.');
      expect(html).toContain('Try again');
      expect(html).toContain(`href="${WIZARD_URL}"`);
      expect(html).toContain('class="site-header__title">Find your match (click-tt.ch)</h1>');
      expect(html).not.toContain('<h2');
    });

    test('leagues step: a host that does not answer in time renders the unreachable alert with a retry to the same URL', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn((_url: string, init?: RequestInit) => hangUntilAborted(init)),
      );
      const app = createApp({
        clickTT: clickTTOver(httpPageSource(10)),
        headers: { 'HX-Current-URL': WIZARD_URL },
      });

      const response = await handleScrapeLeaguesGet(app);
      const html = await response.text();

      expect(response.status).toBe(400);
      expect(html).toContain('role="alert"');
      expect(html).toContain('click-tt.ch could not be reached.');
      expect(html).toContain('Try again');
      expect(html).toContain(`href="${WIZARD_URL}"`);
    });

    test('groups step: a transport failure renders the unreachable message and the wizard back link', async () => {
      stubFailedScrape(new TypeError('fetch failed'));
      const app = createApp({
        queries: { championship: 'MTTV 26/27' },
        headers: { 'HX-Current-URL': WIZARD_URL },
      });

      const response = await handleScrapeGroupsGet(app);
      const html = await response.text();

      expect(html).toContain('click-tt.ch could not be reached.');
      expect(html).toContain('href="/create/scrape"');
    });

    test('teams step: a failed scrape links back to the groups step', async () => {
      stubFailedScrape(new ClickTTError('click-tt.ch returned 503'));
      const app = createApp({
        queries: { championship: 'MTTV 26/27', group: '219397', leagueName: 'MTTV 2026/27' },
        headers: { 'HX-Current-URL': 'https://game-scheduler.localhost:3000/create/scrape/teams' },
      });

      const html = await (await handleScrapeTeamsGet(app)).text();

      expect(html).toContain('Try again');
      expect(html).toContain(
        'href="/create/scrape/groups?championship=MTTV%2026%2F27&amp;leagueName=MTTV%202026%2F27"',
      );
    });

    test('matches step: a failed scrape links back to the teams step', async () => {
      stubFailedScrape(new ClickTTError('click-tt.ch returned 503'));
      const app = createApp({
        queries: {
          championship: 'MTTV 26/27',
          group: '219397',
          teamtable: '1732193',
          leagueName: 'MTTV 2026/27',
          groupName: 'O40 1. Liga',
        },
        headers: {
          'HX-Current-URL': 'https://game-scheduler.localhost:3000/create/scrape/matches',
        },
      });

      const html = await (await handleScrapeMatchesGet(app)).text();

      expect(html).toContain('Try again');
      expect(html).toContain(
        'href="/create/scrape/teams?championship=MTTV%2026%2F27&amp;group=219397&amp;leagueName=MTTV%202026%2F27&amp;groupName=O40%201.%20Liga"',
      );
    });

    test('matches step: an unreadable team page with status 200 shows the retry message, not an empty list', async () => {
      stubClickTtPage('<html><body>Access denied</body></html>');
      const app = createApp({
        queries: { championship: 'MTTV 26/27', group: '219397', teamtable: '1732193' },
        headers: { 'HX-Current-URL': WIZARD_URL },
      });

      const response = await handleScrapeMatchesGet(app);
      const html = await response.text();

      expect(response.status).toBe(400);
      expect(html).toContain('click-tt.ch is currently reporting an error.');
      expect(html).toContain('Try again');
      expect(html).not.toContain('No matches found for this team.');
      expect(html).not.toContain('This team has no upcoming matches to postpone.');
    });

    test('rethrows a non-transient failure to the generic error path', async () => {
      stubFailedScrape(new Error('boom'));
      const app = createApp();

      await expect(handleScrapeLeaguesGet(app)).rejects.toThrow('boom');
    });
  });
});
