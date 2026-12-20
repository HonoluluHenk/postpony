import { describe, expect, test } from 'vitest';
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
  };
}

function row(overrides: Partial<ScrapeMatchRow> = {}): ScrapeMatchRow {
  return {
    day: 'Sat.',
    date: '29.08.2026',
    time: '16:00',
    postponed: false,
    planningWindowEnded: false,
    homeTeam: 'Thun',
    guestTeam: 'Ostermundigen',
    opponentTeamtable: '1732195',
    ...overrides,
  };
}

function render(matches: ScrapeMatchRow[], locale: AppLocale = 'en-US'): string {
  return (
    ScrapeMatchesPage({
      ...view(locale),
      matches,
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
      /<td class="match-picker__time">16:00 <span class="chip">Postponed<\/span><\/td>/,
    );
  });

  test('labels a postponed match in German', () => {
    expect(render([row({ postponed: true })], 'de-CH')).toContain(
      '<span class="chip">Verschoben</span>',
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

  test("warns on a match whose 4-week window has ended: a short label, the long text as its tooltip and as its Select's description", () => {
    const html = render([row(), row({ date: '05.09.2026', planningWindowEnded: true })]);

    expect(html).toContain('<th scope="col"><span class="visually-hidden">Note</span></th>');
    expect(html).toContain('<td class="match-picker__note"></td>');
    expect(html).toContain(
      '<td class="match-picker__note"><span class="chip match-picker__warning" tabindex="0" aria-describedby="match-note-1">Too late<span class="tooltip" role="tooltip" id="match-note-1">4-week window ended</span></span></td>',
    );
    expect(html.match(/aria-describedby="match-note-1"/g)).toHaveLength(2);
    expect(html).not.toContain('match-note-0');
  });

  test('words the ended window in German', () => {
    const html = render([row({ planningWindowEnded: true })], 'de-CH');

    expect(html).toContain(
      '>Vorbei<span class="tooltip" role="tooltip" id="match-note-0">4-Wochen-Fenster abgelaufen</span>',
    );
  });
});
