import { describe, expect, it } from 'vitest';
import { getTranslation, type TranslationKeys } from '../../locales';
import { ScheduleChip } from './schedule-chip';

const PORT = { opponent: 'Port', start: '2026-09-01T19:00' };
const BERN = { opponent: 'Bern', start: '2026-09-01T20:15' };
const UNTIMED = { opponent: 'Solothurn', start: '2026-09-01' };

const BOTH = ['home', 'away'] as const;
const NEXT_STEP = '<p>Next: choose &#39;Refresh schedule check&#39;.</p>';

function render(
  props: Partial<Parameters<typeof ScheduleChip>[0]> = {},
  locale: 'en-US' | 'de-CH' = 'en-US',
): string {
  const node: { toString(): string } = (
    <ScheduleChip
      dateId="pd-1"
      dateLabel="Tu, Sep 1"
      clashes={undefined}
      teams={{ homeTeam: 'Ostermundigen', guestTeam: 'Thun' }}
      refreshFills={[]}
      t={(key: TranslationKeys, params?: Record<string, string>): string =>
        getTranslation(locale, key, params)
      }
      locale={locale}
      {...props}
    />
  );
  return node.toString();
}

/** One team's part of the popup, as the reader sees it: its name, then its lines. */
function teamPart(name: string, lines: string): string {
  return `<div class="chip-details-team"><p>${name}</p>${lines}</div>`;
}

function list(...lines: string[]): string {
  return `<ul class="chip-details-list" role="list">${lines.map((line) => `<li>${line}</li>`).join('')}</ul>`;
}

function popup(html: string): string {
  return html.slice(html.indexOf('popover="auto">') + 'popover="auto">'.length, -'</div>'.length);
}

describe('ScheduleChip', () => {
  it.each([
    [{ home: [PORT, BERN], away: [PORT] }, 'chip chip--error', '3 clashes'],
    [{ home: [], away: [PORT] }, 'chip chip--error', '1 clash'],
    [{ home: [UNTIMED], away: [] }, 'chip chip--error', '1 clash'],
    [{ home: [PORT] }, 'chip chip--error', '1 clash'],
    [{ home: [], away: [] }, 'chip chip--clean', 'No other matches'],
    [{ home: [] }, 'chip', 'Schedule not checked'],
  ])('sums up %j as one %s chip "%s", named with its date', (clashes, classes, label) => {
    const html = render({ clashes });

    expect(html).toContain(
      `<button type="button" id="schedule-pd-1" class="${classes}" popovertarget="schedule-pd-1-details">`
        + `<span>${label}</span><span class="visually-hidden"> · Tu, Sep 1</span>`,
    );
    expect(html.match(/<button/g)).toHaveLength(1);
  });

  it('lists the Clashes of both teams under their names', () => {
    expect(popup(render({ clashes: { home: [PORT, BERN], away: [UNTIMED] } }))).toBe(
      '<p class="chip-details-title">Other matches around this time</p>'
        + teamPart('Ostermundigen', list('7:00 PM vs Port', '8:15 PM vs Bern'))
        + teamPart('Thun', list('vs Solothurn, time not set')),
    );
  });

  it('says "No other matches" under a clear team', () => {
    expect(popup(render({ clashes: { home: [PORT], away: [] } }))).toContain(
      teamPart('Thun', '<p>No other matches</p>'),
    );
  });

  it('names both teams when both are clear', () => {
    expect(popup(render({ clashes: { home: [], away: [] }, refreshFills: BOTH }))).toBe(
      '<p class="chip-details-title">Other matches around this time</p>'
        + teamPart('Ostermundigen', '<p>No other matches</p>')
        + teamPart('Thun', '<p>No other matches</p>'),
    );
  });

  it.each([
    ['1 clash', { home: [PORT] }],
    ['Schedule not checked', { home: [] }],
  ])(
    'says "Not checked" under an unchecked team of "%s", with the next step only when a refresh delivers it',
    (_label, clashes) => {
      const unchecked = teamPart('Thun', '<p>Not checked</p>');

      expect(popup(render({ clashes, refreshFills: BOTH })).endsWith(unchecked + NEXT_STEP)).toBe(
        true,
      );
      expect(popup(render({ clashes, refreshFills: ['home'] })).endsWith(unchecked)).toBe(true);
      expect(popup(render({ clashes, refreshFills: [] })).endsWith(unchecked)).toBe(true);
    },
  );

  it.each([[BOTH], [['away'] as const]])(
    'opens a never checked date to the next step when a refresh delivers %j',
    (refreshFills) => {
      const html = render({ refreshFills });

      expect(html).toContain('<span>Schedule not checked</span>');
      expect(popup(html)).toBe(`<p>No result for this date.</p>${NEXT_STEP}`);
    },
  );

  it('is plain text for a never checked date without a next step', () => {
    expect(render()).toBe('<span class="chip-text">Schedule not checked</span>');
  });

  it("falls back to the team's role when its name is unknown", () => {
    const html = render({
      clashes: { home: [], away: [] },
      teams: { homeTeam: '', guestTeam: '' },
    });

    expect(html).toContain('<p>Home team</p>');
    expect(html).toContain('<p>Away team</p>');
  });

  it('is worded in German on the German page', () => {
    expect(render({ clashes: { home: [PORT, BERN], away: [UNTIMED] } }, 'de-CH')).toContain(
      '<span>3 Überschneidungen</span>',
    );
    const html = render({ clashes: { home: [UNTIMED] }, refreshFills: BOTH }, 'de-CH');

    expect(html).toContain('<span>1 Überschneidung</span>');
    expect(popup(html)).toBe(
      '<p class="chip-details-title">Andere Spiele um diese Zeit</p>'
        + teamPart('Ostermundigen', list('gegen Solothurn, Zeit noch offen'))
        + teamPart('Thun', '<p>Nicht geprüft</p>')
        + '<p>Nächster Schritt: Wähle «Spielplanprüfung aktualisieren».</p>',
    );
  });
});
