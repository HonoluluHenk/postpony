import { describe, expect, test } from 'vitest';
import { appVersion } from '../../../lib/app-version';
import type { ViewContext } from '../../../app';
import { type AppLocale, getTranslation } from '../../../locales';
import { ScrapeMatchesPage, type ScrapeMatchRow } from './matches';

function view(locale: AppLocale): ViewContext {
  return {
    t: (key, params) => getTranslation(locale, key, params),
    locale,
    isPartial: true,
    baseUrl: 'https://example.test',
    languageOptions: [],
    year: 2026,
    appVersion: appVersion({ version: '1.1.0' }),
  };
}

function row(overrides: Partial<ScrapeMatchRow> = {}): ScrapeMatchRow {
  return {
    day: 'Sat.',
    date: '29.08.2026',
    time: '16:00',
    postponed: false,
    homeTeam: 'Thun',
    guestTeam: 'Ostermundigen',
    opponentTeamtable: '1732195',
    ...overrides,
  };
}

function render(
  matches: ScrapeMatchRow[],
  locale: AppLocale = 'en-US',
  teamHasMatches = matches.length > 0,
): string {
  return (
    ScrapeMatchesPage({
      ...view(locale),
      matches,
      teamHasMatches,
      players: [],
      leagueName: 'MTTV',
      groupName: '3. Liga',
      teamName: 'Ostermundigen',
      teamtable: '1732193',
      championship: 'MTTV 26/27',
      group: '219397',
    }) as unknown as {
      toString(): string;
    }
  ).toString();
}

/** A row whose time click-tt shows as 00:00: not set yet. */
function untimedRow(overrides: Partial<ScrapeMatchRow> = {}): ScrapeMatchRow {
  const { time: _time, ...rest } = row(overrides);
  return rest;
}

describe('ScrapeMatchesPage', () => {
  test('marks a time not set yet for the CSS dash and names it for screen readers', () => {
    expect(render([untimedRow()])).toContain(
      '<td class="match-picker__time match-picker__time--unset"><span class="visually-hidden">time not set</span></td>',
    );
  });

  test('names the unset time in German', () => {
    expect(render([untimedRow()], 'de-CH')).toContain(
      '<span class="visually-hidden">Zeit noch offen</span>',
    );
  });

  test('posts no time for a match without one', () => {
    expect(render([untimedRow()])).not.toContain('name="time"');
  });

  test('marks a postponed match with a readable label next to its time', () => {
    const html = render([row({ date: '12.12.2026', postponed: true })]);

    expect(html).toMatch(
      /<td class="match-picker__time">16:00 <span class="match-picker__postponed">Postponed<\/span><\/td>/,
    );
  });

  test('labels a postponed match in German', () => {
    expect(render([row({ postponed: true })], 'de-CH')).toContain(
      '<span class="match-picker__postponed">Verschoben</span>',
    );
  });

  test('shows no label for a match that keeps its date', () => {
    expect(render([row()])).not.toContain('Postponed');
  });

  test('prints no per-field labels: the column headers name the cells', () => {
    const html = render([row()]);

    expect(html).not.toContain('data-label');
    expect(html).toContain('<th scope="col">Home</th>');
    expect(html).toContain(
      '<td class="match-picker__home">Thun</td><td class="match-picker__guest">Ostermundigen</td>',
    );
  });

  test("names each Select after its match, so a screen reader's button list tells them apart", () => {
    expect(render([row({ date: '12.12.2026', homeTeam: 'Thun', guestTeam: 'Port' })])).toContain(
      '>Select<span class="visually-hidden"> Thun – Port, Sa 12.12.2026</span></button>',
    );
  });

  test('has no Note column and no "Too late" label', () => {
    const html = render([row()]);

    expect(html).not.toContain('Note');
    expect(html).not.toContain('Too late');
    expect(html).not.toContain('aria-describedby');
    expect((html.match(/<th scope="col">/g) ?? []).length).toBe(5);
  });

  test('a team without any Match says so, with no table and the Back link', () => {
    const html = render([], 'en-US', false);

    expect(html).toContain('<p>No matches found for this team.</p>');
    expect(html).not.toContain('<table');
    expect(html).toContain('>Back</a>');
  });

  test('a team whose Matches are all played says it has no upcoming ones, with no table and the Back link', () => {
    const html = render([], 'en-US', true);

    expect(html).toContain('<p>This team has no upcoming matches to postpone.</p>');
    expect(html).not.toContain('No matches found');
    expect(html).not.toContain('<table');
    expect(html).toContain(
      'href="/create/scrape/teams?championship=MTTV%2026%2F27&amp;group=219397&amp;groupName=3.%20Liga&amp;leagueName=MTTV"',
    );
  });

  test('says it in German', () => {
    expect(render([], 'de-CH', true)).toContain(
      '<p>Diese Mannschaft hat keine anstehenden Spiele zum Verschieben.</p>',
    );
  });
});
