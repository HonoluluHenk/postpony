import { Temporal } from '@js-temporal/polyfill';
import merge from 'lodash-es/merge';
import { describe, expect, it } from 'vitest';
import { aPlayer, aProposedDate, aSession, aVote } from '../../../lib/__test-utils__/builders';
import { DEFAULT_CLUB_ID, type Postponement } from '../../../lib/models';
import { getTranslation, type TranslationKeys } from '../../../locales';
import {
  AddDateForm,
  type EditGridProps,
  GenerateForm,
  ProposedDates,
} from './proposed-dates-section';
import { buildEditPartialsData } from './render-edit-partials';

// A fixed today, before every Planning Window here ends.
const TODAY = Temporal.PlainDate.from('2026-08-25');

const t = (key: TranslationKeys, params?: Record<string, string>): string =>
  getTranslation('en-US', key, params);

/** Any Venue Occupancy text of a date row. */
const VENUE_OCCUPANCY_SHOWN = /Venue occupancy not checked|Venue limit reached/;

const BASE_URL = 'https://game-scheduler.localhost:3000';

const identities = {
  home: { championship: 'MTTV 26/27', group: '219397', teamtable: '1732195' },
  away: { championship: 'MTTV 26/27', group: '219397', teamtable: '1732193' },
};

function buildSession(overrides: Parameters<typeof aSession>[0] = {}): Postponement {
  return aSession(
    merge(
      {
        homeTeam: 'Home Team',
        guestTeam: 'Guest Team',
        status: 'Voting',
        // Copies: merge writes the overrides into them.
        homeTeamIdentity: { ...identities.home },
        guestTeamIdentity: { ...identities.away },
        players: [
          aPlayer({ id: 'p1', name: 'Alice', teamId: 'home' }),
          aPlayer({ id: 'p2', name: 'Bob', teamId: 'home' }),
          aPlayer({ id: 'p3', name: 'Carol', teamId: 'away' }),
        ],
        venues: [
          {
            venueNumber: 1,
            name: 'Turnhalle orange',
            shortName: 'Turnhalle orange',
            address: 'Dennigkofenweg 169',
            postalCode: '3072',
            city: 'Ostermundigen',
          },
        ],
        proposedDates: [
          aProposedDate({
            id: 'pd-1',
            dateTimeRange: { start: '2026-09-01T20:00', end: '2026-09-01T22:00' },
            votable: true,
            venueNumber: 1,
          }),
        ],
        votes: [
          aVote({ id: 'v1', proposedDateId: 'pd-1', participantId: 'p1', type: 'Yes' }),
          aVote({ id: 'v2', proposedDateId: 'pd-1', participantId: 'p2', type: 'No' }),
        ],
      },
      overrides,
    ),
  );
}

function railProps(session: Postponement, overrides: Partial<EditGridProps> = {}): EditGridProps {
  return {
    t,
    locale: 'en-US',
    baseUrl: BASE_URL,
    ...buildEditPartialsData(session, 'en-US', TODAY),
    ...overrides,
  };
}

/** A session whose votes land one date in every availability band (default format 2–3). */
function allBandsSession(): Postponement {
  return buildSession({
    players: [
      aPlayer({ id: 'p1', name: 'Alice', teamId: 'home' }),
      aPlayer({ id: 'p2', name: 'Bob', teamId: 'home' }),
      aPlayer({ id: 'p3', name: 'Carol', teamId: 'home' }),
    ],
    proposedDates: [
      aProposedDate({
        id: 'pd-full',
        dateTimeRange: { start: '2026-09-01T20:00', end: '2026-09-01T22:00' },
        votable: true,
      }),
      aProposedDate({
        id: 'pd-with',
        dateTimeRange: { start: '2026-09-08T20:00', end: '2026-09-08T22:00' },
        votable: true,
      }),
      aProposedDate({
        id: 'pd-reduced',
        dateTimeRange: { start: '2026-09-15T20:00', end: '2026-09-15T22:00' },
        votable: true,
      }),
      aProposedDate({
        id: 'pd-none',
        dateTimeRange: { start: '2026-09-22T20:00', end: '2026-09-22T22:00' },
        votable: true,
      }),
    ],
    votes: [
      // Full strength: three firm Yes.
      aVote({ id: 'v1', proposedDateId: 'pd-full', participantId: 'p1', type: 'Yes' }),
      aVote({ id: 'v2', proposedDateId: 'pd-full', participantId: 'p2', type: 'Yes' }),
      aVote({ id: 'v3', proposedDateId: 'pd-full', participantId: 'p3', type: 'Yes' }),
      // With if-necessary: two Yes plus one If necessary reaches full strength.
      aVote({ id: 'v4', proposedDateId: 'pd-with', participantId: 'p1', type: 'Yes' }),
      aVote({ id: 'v5', proposedDateId: 'pd-with', participantId: 'p2', type: 'Yes' }),
      aVote({ id: 'v6', proposedDateId: 'pd-with', participantId: 'p3', type: 'IfNecessary' }),
      // Reduced strength: two available, below full strength.
      aVote({ id: 'v7', proposedDateId: 'pd-reduced', participantId: 'p1', type: 'Yes' }),
      aVote({ id: 'v8', proposedDateId: 'pd-reduced', participantId: 'p2', type: 'IfNecessary' }),
      // Not playable: one available, below the reduced-strength floor.
      aVote({ id: 'v9', proposedDateId: 'pd-none', participantId: 'p1', type: 'Yes' }),
    ],
  });
}

function renderToString(node: unknown): string {
  if (node === null || node === undefined) {
    return '';
  }
  return (
    node as {
      toString(): string;
    }
  ).toString();
}

describe('ProposedDates week grouping', () => {
  it('groups dates into week headings carrying the ISO week label and date range', () => {
    const session = buildSession({
      proposedDates: [
        aProposedDate({
          id: 'pd-a',
          dateTimeRange: { start: '2026-09-01T20:00', end: '2026-09-01T22:00' },
          votable: true,
          venueNumber: 1,
        }),
        aProposedDate({
          id: 'pd-b',
          dateTimeRange: { start: '2026-09-02T20:00', end: '2026-09-02T22:00' },
          votable: true,
          venueNumber: 1,
        }),
        aProposedDate({
          id: 'pd-c',
          dateTimeRange: { start: '2026-09-08T20:00', end: '2026-09-08T22:00' },
          votable: true,
          venueNumber: 1,
        }),
      ],
    });
    const html = renderToString(ProposedDates(railProps(session)));

    expect(html).toContain('<h3 class="week-head">');
    expect(html).toContain('<span class="week-range">Aug 31 – Sep 6</span>');
    expect(html).toContain('Week 36');
    expect(html).toContain('Week 37');
    expect(html).toContain('class="date-row"');
    expect(html).toContain('class="date-cell"');
    expect(html).toContain('September 1');
    expect(html).toContain('8:00 PM');
  });
});

/** One row's markup, from its `<article>` to the next one (or the end). */
function rowHtml(html: string, id: string): string {
  const start = html.indexOf(`id="votable-${id}"`);
  const open = html.lastIndexOf('<article', start);
  const close = html.indexOf('</article>', start);
  return html.slice(open, close);
}

const at = (
  id: string,
  day: string,
  extra: Partial<Parameters<typeof aProposedDate>[0]> = {},
): ReturnType<typeof aProposedDate> =>
  aProposedDate({
    id,
    dateTimeRange: { start: `2026-09-${day}T20:00`, end: `2026-09-${day}T22:00` },
    votable: true,
    venueNumber: 1,
    ...extra,
  });

describe('ProposedDates check chips', () => {
  const de = (key: TranslationKeys, params?: Record<string, string>): string =>
    getTranslation('de-CH', key, params);

  /** The accessible text of a date's Venue Occupancy chip and its popup; undefined without a chip. */
  function occupancyChip(
    html: string,
    dateId: string,
  ): { chip: string; popup: string } | undefined {
    const id = `occupancy-${dateId}`;
    const match = new RegExp(
      `<button type="button" id="${id}" class="([^"]*)" popovertarget="${id}-details">(.*?)</button>`
        + `<div id="${id}-details" class="chip-details" popover="auto">(.*?)</div>`,
    ).exec(html);
    return match
      ? { chip: `${match[1] ?? ''}: ${match[2] ?? ''}`, popup: match[3] ?? '' }
      : undefined;
  }

  /** A date's schedule chip with its popup; empty without a chip. */
  function scheduleChip(html: string, dateId: string): string {
    const start = html.indexOf(`<button type="button" id="schedule-${dateId}"`);
    return start === -1 ? '' : html.slice(start, html.indexOf('</div></div>', start));
  }

  it('renders one neutral all-clear chip, and no venue chip, for a date that is checked and clear', () => {
    const session = buildSession({
      proposedDates: [
        at('pd-clear', '01', {
          clashes: { home: [], away: [] },
          venueOccupancy: { count: 0, matches: [] },
        }),
      ],
    });
    const html = renderToString(ProposedDates(railProps(session)));

    expect(scheduleChip(html, 'pd-clear')).toContain(
      'class="chip chip--clean" popovertarget="schedule-pd-clear-details"><span>No other matches</span>',
    );
    expect(html.match(/<button[^>]* class="chip/g)).toHaveLength(1);
  });

  it('renders one Clash chip instead when only one team has a Clash; its popup names both teams', () => {
    const session = buildSession({
      proposedDates: [
        at('pd-away-clash', '01', {
          clashes: { home: [], away: [{ opponent: 'Port', start: '2026-09-01T19:00' }] },
          venueOccupancy: { count: 0, matches: [] },
        }),
      ],
    });
    const html = renderToString(ProposedDates(railProps(session)));

    const chip = scheduleChip(html, 'pd-away-clash');
    expect(chip).toContain('<span>1 clash</span>');
    expect(chip).toContain('<p>Home Team</p><p>No other matches</p>');
    expect(chip).toContain('<p>Guest Team</p>');
    expect(chip).toContain('<li>7:00 PM vs Port</li>');
    expect(html.match(/<button[^>]* class="chip/g)).toHaveLength(1);
  });

  it.each([
    ['1 clash', [{ opponent: 'Port', start: '2026-09-01T19:00' }]],
    ['Schedule not checked', []],
  ])('names the next step in "%s" while voting, whichever team is missing', (label, own) => {
    for (const clashes of [{ home: own }, { away: own }]) {
      const session = buildSession({
        proposedDates: [
          at('pd-half', '01', { clashes, venueOccupancy: { count: 0, matches: [] } }),
        ],
      });
      const chip = scheduleChip(renderToString(ProposedDates(railProps(session))), 'pd-half');

      expect(chip).toContain(`<span>${label}</span>`);
      expect(chip).toContain('<p>Not checked</p>');
      expect(chip).toContain('<p>Next: choose &#39;Refresh schedule check&#39;.</p>');
    }
  });

  it("names both teams' results and no next step once Confirmed; without any result it is plain text", () => {
    const session = buildSession({
      status: 'Confirmed',
      confirmedProposedDateId: 'pd-confirmed',
      proposedDates: [
        at('pd-confirmed', '01', { accepted: true }),
        at('pd-half', '08', { clashes: { away: [] } }),
        at('pd-unchecked', '15'),
      ],
    });
    const html = renderToString(ProposedDates(railProps(session)));

    const chip = scheduleChip(html, 'pd-half');
    expect(chip).toContain('<span>Schedule not checked</span>');
    expect(chip).toContain('<p>Home Team</p><p>Not checked</p>');
    expect(chip).toContain('<p>Guest Team</p><p>No other matches</p>');
    expect(html).not.toContain('Next: choose');
    expect(scheduleChip(html, 'pd-unchecked')).toBe('');
    expect(html).toContain('<span class="chip-text">Schedule not checked</span>');
  });

  it('renders the all-clear chip beside a venue "not checked" chip that names the next step', () => {
    const session = buildSession({
      proposedDates: [at('pd-clear-unchecked-venue', '01', { clashes: { home: [], away: [] } })],
    });
    const html = renderToString(ProposedDates(railProps(session)));

    expect(scheduleChip(html, 'pd-clear-unchecked-venue')).toContain(
      '<span>No other matches</span>',
    );
    expect(occupancyChip(html, 'pd-clear-unchecked-venue')).toEqual({
      chip:
        'chip: <span>Venue occupancy not checked</span>'
        + '<span class="visually-hidden"> · Tu, Sep 1, 2026, 8:00 PM</span><i aria-hidden="true">expand_more</i>',
      popup: '<p>No result for this date.</p><p>Next: choose &#39;Refresh schedule check&#39;.</p>',
    });
  });

  it.each([
    ['the Postponement is Confirmed', { status: 'Confirmed', confirmedProposedDateId: 'pd-other' }],
    ['the home club is unknown', { clubId: DEFAULT_CLUB_ID }],
    [
      'the championship names no season',
      { homeTeamIdentity: { ...identities.home, championship: 'Sommerliga' } },
    ],
  ] as const)('says "not checked" for the venue as plain text when %s', (_case, overrides) => {
    const session = buildSession({
      ...overrides,
      proposedDates: [
        at('pd-other', '01', { accepted: true }),
        at('pd-unchecked', '08', { clashes: { home: [], away: [] } }),
      ],
    });
    const html = renderToString(ProposedDates(railProps(session)));

    expect(html).toContain('<span class="chip-text">Venue occupancy not checked</span>');
    expect(occupancyChip(html, 'pd-unchecked')).toBeUndefined();
  });

  it('shows the venue as text, not as a chip', () => {
    const session = buildSession({
      proposedDates: [
        at('pd-clear', '01', {
          clashes: { home: [], away: [] },
          venueOccupancy: { count: 0, matches: [] },
        }),
      ],
    });
    const html = renderToString(ProposedDates(railProps(session)));

    expect(html).toContain(
      '<span>(1) Turnhalle orange<span class="visually-hidden">1 – Turnhalle orange</span></span>',
    );
  });

  it.each([
    ['en-US', 'Venue 1'],
    ['de-CH', 'Halle 1'],
  ] as const)('%s: names a venue the Postponement does not know by its number', (locale, text) => {
    const session = { ...buildSession({ proposedDates: [at('pd-1', '01')] }), venues: [] };
    const html = renderToString(
      ProposedDates(
        railProps(session, { locale, t: (key, params) => getTranslation(locale, key, params) }),
      ),
    );

    expect(html).toContain(`<span>${text}</span>`);
  });

  it('keeps a not-checked chip for the schedule and the venue when neither was checked', () => {
    const session = buildSession({ proposedDates: [at('pd-unchecked', '01')] });
    const html = renderToString(ProposedDates(railProps(session)));

    expect(scheduleChip(html, 'pd-unchecked')).toContain('<span>Schedule not checked</span>');
    expect(occupancyChip(html, 'pd-unchecked')?.chip).toContain('Venue occupancy not checked');
    expect(html).not.toContain('No other matches');
  });

  it('says "not checked" for the schedule as plain text when the match has no click-tt identities', () => {
    const session = aSession({
      proposedDates: [at('pd-unchecked', '01', { venueOccupancy: { count: 0, matches: [] } })],
    });
    const html = renderToString(ProposedDates(railProps(session)));

    expect(html).toContain('<span class="chip-text">Schedule not checked</span>');
    expect(html).not.toMatch(VENUE_OCCUPANCY_SHOWN);
  });

  it('says "not checked" for the venue as plain text when the match has no click-tt identities', () => {
    const session = aSession({ proposedDates: [at('pd-unchecked', '01')] });
    const html = renderToString(ProposedDates(railProps(session)));

    expect(html).toContain('<span class="chip-text">Venue occupancy not checked</span>');
    expect(occupancyChip(html, 'pd-unchecked')).toBeUndefined();
  });

  it('renders a Clash and a Venue Occupancy at its limit as two distinct error chips', () => {
    const session = buildSession({
      proposedDates: [
        at('pd-clash', '01', {
          votable: false,
          clashes: { home: [{ opponent: 'Opponent', start: '2026-09-01T19:00' }], away: [] },
          venueOccupancyLimit: 1,
          venueOccupancy: {
            count: 1,
            matches: [{ opponent: 'Köniz II', start: '2026-09-01T19:30' }],
          },
        }),
      ],
    });
    const html = renderToString(ProposedDates(railProps(session)));

    expect(html).toContain('class="date-row date-row--hidden clash-row"');
    expect(html).toContain('aria-label="Team schedule clash: Tu, Sep 1, 2026, 8:00 PM"');
    expect(scheduleChip(html, 'pd-clash')).toContain(
      'class="chip chip--error" popovertarget="schedule-pd-clash-details"><span>1 clash</span>',
    );
    expect(occupancyChip(html, 'pd-clash')?.chip).toContain(
      'chip chip--error: <span>Venue limit reached: 1 match</span>',
    );
  });

  it('ends a match without a time (click-tt shows 00:00) with "time not set", not midnight', () => {
    const session = buildSession({
      proposedDates: [
        at('pd-untimed', '01', {
          clashes: {
            home: [{ opponent: 'Burgdorf', start: '2026-09-01' }],
            away: [{ opponent: 'Port', start: '2026-09-01' }],
          },
          venueOccupancyLimit: 2,
          venueOccupancy: {
            count: 2,
            matches: [
              { homeTeam: 'Thun', opponent: 'Köniz II', start: '2026-09-01' },
              { opponent: 'Bern', start: '2026-09-01' }, // snapshot without the home team
            ],
          },
        }),
      ],
    });
    const html = renderToString(ProposedDates(railProps(session)));

    expect(html).toContain('<li>vs Burgdorf, time not set</li>');
    expect(html).toContain('<li>vs Port, time not set</li>');
    expect(html).toContain('<li>Thun vs Köniz II, time not set</li>');
    expect(html).toContain('<li>vs Bern, time not set</li>');
  });

  it('ends a German match without a time with "Zeit noch offen"', () => {
    const session = buildSession({
      proposedDates: [
        at('pd-untimed', '01', {
          clashes: { home: [{ opponent: 'Burgdorf', start: '2026-09-01' }], away: [] },
        }),
      ],
    });
    const html = renderToString(
      ProposedDates({
        ...railProps(session),
        t: (key: TranslationKeys, params?: Record<string, string>): string =>
          getTranslation('de-CH', key, params),
        locale: 'de-CH',
      }),
    );

    expect(html).toContain('<li>gegen Burgdorf, Zeit noch offen</li>');
  });

  it('opens the chip at the limit to the occupying matches and the limit', () => {
    const session = buildSession({
      proposedDates: [
        at('pd-occ-list', '01', {
          clashes: { home: [], away: [] },
          venueOccupancyLimit: 2,
          venueOccupancy: {
            count: 2,
            // The second match is a snapshot stored before the home team was recorded.
            matches: [
              { homeTeam: 'Thun II', opponent: 'Köniz II', start: '2026-09-01T19:30' },
              { opponent: 'Port', start: '2026-09-01T21:15' },
            ],
          },
        }),
      ],
    });
    const html = renderToString(ProposedDates(railProps(session)));

    expect(occupancyChip(html, 'pd-occ-list')).toEqual({
      chip:
        'chip chip--error: <span>Venue limit reached: 2 matches</span>'
        + '<span class="visually-hidden"> · Tu, Sep 1, 2026, 8:00 PM</span><i aria-hidden="true">expand_more</i>',
      popup:
        '<p class="chip-details-title">Other home matches here around this time</p>'
        + '<ul class="chip-details-list" role="list"><li>7:30 PM Thun II vs Köniz II</li><li>9:15 PM vs Port</li></ul>'
        + '<p>Your venue occupancy limit: 2</p>',
    });
  });

  it('words the chip at the limit and its popup in German on the German page', () => {
    const session = buildSession({
      proposedDates: [
        at('pd-occ-de', '01', {
          clashes: { home: [], away: [] },
          venueOccupancyLimit: 1,
          venueOccupancy: {
            count: 1,
            matches: [{ homeTeam: 'Thun II', opponent: 'Köniz II', start: '2026-09-01T19:30' }],
          },
        }),
      ],
    });
    const html = renderToString(ProposedDates(railProps(session, { t: de, locale: 'de-CH' })));
    const occupancy = occupancyChip(html, 'pd-occ-de');

    expect(occupancy?.chip).toContain('<span>Hallenlimit erreicht: 1 Spiel</span>');
    expect(occupancy?.popup).toBe(
      '<p class="chip-details-title">Weitere Heimspiele in dieser Halle um diese Zeit</p>'
        + '<ul class="chip-details-list" role="list"><li>19:30 Thun II gegen Köniz II</li></ul>'
        + '<p>Dein Hallenbelegungslimit: 1</p>',
    );
  });

  it('renders no chip for a busy venue below its limit or without a limit', () => {
    const session = buildSession({
      proposedDates: [
        at('pd-occ-below', '01', {
          clashes: { home: [], away: [] },
          venueOccupancyLimit: 3,
          venueOccupancy: {
            count: 2,
            matches: [{ opponent: 'Köniz II', start: '2026-09-01T19:30' }],
          },
        }),
        at('pd-occ-no-limit', '08', {
          clashes: { home: [], away: [] },
          venueOccupancy: {
            count: 1,
            matches: [{ opponent: 'Köniz II', start: '2026-09-08T19:30' }],
          },
        }),
      ],
    });
    const html = renderToString(ProposedDates(railProps(session)));

    expect(html).not.toMatch(VENUE_OCCUPANCY_SHOWN);
  });
});

describe('ProposedDates Opponent Captain acceptance', () => {
  it('says on each date whether the Opponent Captain accepted it or hid it', () => {
    const session = buildSession({
      proposedDates: [
        at('pd-accepted', '01', { accepted: true }),
        at('pd-open', '08'),
        at('pd-opponent-off', '15', { opponentVotable: false, accepted: true }),
      ],
    });
    const html = renderToString(ProposedDates(railProps(session)));

    expect(rowHtml(html, 'pd-accepted')).toContain('<span>Opponent captain: accepted</span>');
    expect(rowHtml(html, 'pd-open')).toContain('<span>Opponent captain: not accepted yet</span>');
    expect(rowHtml(html, 'pd-opponent-off')).toContain('<span>Opponent captain: hidden</span>');
  });

  it('dims a date the Opponent Captain hid, without the Organizer\'s "Hidden" mark', () => {
    const session = buildSession({
      proposedDates: [at('pd-open', '01'), at('pd-opponent-off', '08', { opponentVotable: false })],
    });
    const html = renderToString(ProposedDates(railProps(session)));

    expect(html).toMatch(
      /<article class="date-row date-row--hidden"><div class="date-cell"><h4 class="visually-hidden">Tu, Sep 8/,
    );
    expect(html).toMatch(
      /<article class="date-row"><div class="date-cell"><h4 class="visually-hidden">Tu, Sep 1/,
    );
    expect(rowHtml(html, 'pd-opponent-off')).not.toContain('date-hidden-mark');
    expect(rowHtml(html, 'pd-opponent-off')).toContain('>Hide</button>');
  });
});

describe('ProposedDates vote dots', () => {
  function votesSession(): Postponement {
    return buildSession({
      players: [
        aPlayer({ id: 'p1', name: 'Alice', teamId: 'home' }),
        aPlayer({ id: 'p2', name: 'Bob', teamId: 'home' }),
        aPlayer({ id: 'p4', name: 'Dave', teamId: 'home' }),
        aPlayer({ id: 'p5', name: 'Olga', teamId: 'away' }),
      ],
      proposedDates: [
        aProposedDate({
          id: 'pd-votes',
          dateTimeRange: { start: '2026-09-01T20:00', end: '2026-09-01T22:00' },
          votable: true,
          venueNumber: 1,
        }),
        aProposedDate({
          id: 'pd-other',
          dateTimeRange: { start: '2026-09-08T20:00', end: '2026-09-08T22:00' },
          votable: true,
          venueNumber: 1,
        }),
      ],
      votes: [
        aVote({ id: 'v1', proposedDateId: 'pd-votes', participantId: 'p1', type: 'Yes' }),
        aVote({ id: 'v2', proposedDateId: 'pd-votes', participantId: 'p2', type: 'IfNecessary' }),
        aVote({ id: 'v3', proposedDateId: 'pd-other', participantId: 'p2', type: 'No' }),
        aVote({ id: 'v4', proposedDateId: 'pd-votes', participantId: 'p5', type: 'No' }),
      ],
    });
  }

  it('summarises the own team in one dot per player, a count and a text alternative, inside a closed disclosure', () => {
    const html = rowHtml(renderToString(ProposedDates(railProps(votesSession()))), 'pd-votes');

    expect(html).toContain('<details class="vote-dots"><summary>');
    // Only the own team's dots sit on the row, so its name is for screen readers only.
    expect(html).toContain('<span class="visually-hidden">Your team votes</span>');
    expect(html).toContain(
      '<span class="vote-dots-group" aria-hidden="true">'
        + '<span class="vote-dot vote-dot--yes"></span>'
        + '<span class="vote-dot vote-dot--ifnecessary"></span>'
        + '<span class="vote-dot vote-dot--none"></span></span>',
    );
    expect(html).toContain('<span class="visually-hidden">1 yes, 1 if necessary, 0 no</span>');
    expect(html).toContain('<span class="vote-dot-count">2/3 voted</span>');
  });

  it('lists the own team players with their vote for that date when expanded, the opponent never', () => {
    const html = rowHtml(renderToString(ProposedDates(railProps(votesSession()))), 'pd-votes');

    expect(html).toContain(
      '<li><span class="vote-dot vote-dot--yes" aria-hidden="true"></span>Alice <span class="vote-dots-vote">Yes</span></li>',
    );
    expect(html).toContain('<span class="vote-dots-vote">If necessary</span>');
    // Bob voted elsewhere (joined); Dave never voted anywhere.
    expect(html).toContain('Dave <span class="vote-dots-vote">No vote (not joined)</span>');
    expect(html).not.toContain('Olga');
  });

  it('marks a missing vote of a joined player without the not-joined note', () => {
    const html = rowHtml(renderToString(ProposedDates(railProps(votesSession()))), 'pd-other');

    expect(html).toContain('Alice <span class="vote-dots-vote">No vote</span>');
    expect(html).toContain('<span class="vote-dots-vote">No</span>');
  });

  it('keeps the row short: no team tallies and no vote tables in the rail', () => {
    const html = renderToString(ProposedDates(railProps(votesSession())));

    for (const absent of ['team-tall', 'own-team-votes', 'vote-summary', 'votes-by-player']) {
      expect(html).not.toContain(absent);
    }
  });

  it('shows no dots when the own team has no players', () => {
    const session = {
      ...buildSession(),
      players: [aPlayer({ id: 'p5', name: 'Olga', teamId: 'away' })],
    };
    const html = renderToString(ProposedDates(railProps(session)));

    expect(html).not.toContain('vote-dots');
  });
});

describe('ProposedDates date actions', () => {
  it('offers Hide on a votable date and Show on a hidden one, both on the visibility toggle', () => {
    const session = buildSession({
      proposedDates: [at('pd-open', '01'), at('pd-closed', '08', { votable: false })],
    });
    const html = renderToString(ProposedDates(railProps(session)));
    const open = rowHtml(html, 'pd-open');
    const closed = rowHtml(html, 'pd-closed');

    expect(open).toContain(
      'hx-post="/edit/test-session/proposed-date-visibility?proposedDateId=pd-open&amp;votable=false"',
    );
    expect(open).toContain('aria-label="Hide · Tu, Sep 1, 2026, 8:00 PM"');
    expect(open).toContain('>Hide</button>');
    expect(open).toContain('class="date-row"');
    expect(open).not.toContain('Hidden');

    expect(closed).toContain(
      'hx-post="/edit/test-session/proposed-date-visibility?proposedDateId=pd-closed&amp;votable=true"',
    );
    expect(closed).toContain('aria-label="Show · Tu, Sep 8, 2026, 8:00 PM"');
    expect(closed).toContain('>Show</button>');
    expect(closed).toContain('class="date-row date-row--hidden"');
    expect(closed).toContain('<span class="date-hidden-mark">Hidden</span>');
    expect(html).not.toContain('type="checkbox"');
  });

  it('opens the delete confirmation from a text button that names the date', () => {
    const session = buildSession({ proposedDates: [at('pd-open', '01')] });
    const row = rowHtml(renderToString(ProposedDates(railProps(session))), 'pd-open');

    expect(row).toMatch(
      /data-open-dialog="delete-proposed-date-pd-open" aria-label="Delete · Tu, Sep 1, 2026, 8:00 PM">Delete<\/button>/,
    );
    expect(row).toContain('<dialog id="delete-proposed-date-pd-open"');
    expect(row).toContain(
      'Delete the proposed date Tu, Sep 1, 2026, 8:00 PM? All votes on it will be removed.',
    );
    expect(row).toContain(
      'hx-post="/edit/test-session/proposed-date-delete?proposedDateId=pd-open"',
    );
  });

  it('enables Confirm only on a votable date the Opponent Captain accepted', () => {
    const session = buildSession({
      proposedDates: [
        at('pd-ready', '01', { accepted: true }),
        at('pd-open', '08'),
        at('pd-hidden', '15', { votable: false, accepted: true }),
        at('pd-opponent-off', '22', { opponentVotable: false, accepted: true }),
      ],
    });
    const html = renderToString(ProposedDates(railProps(session)));
    const confirmButton = (id: string): string =>
      /<button[^>]*proposed-date-confirm[^>]*>/.exec(rowHtml(html, id))?.[0] ?? '';

    expect(confirmButton('pd-ready')).toContain(
      'hx-post="/edit/test-session/proposed-date-confirm?proposedDateId=pd-ready"',
    );
    expect(confirmButton('pd-ready')).toContain(
      'aria-label="Confirm date · Tu, Sep 1, 2026, 8:00 PM"',
    );
    expect(confirmButton('pd-ready')).not.toContain('disabled');
    for (const id of ['pd-open', 'pd-hidden', 'pd-opponent-off']) {
      expect(confirmButton(id)).toContain('disabled=""');
      expect(confirmButton(id)).toContain('aria-describedby="confirm-unavailable"');
    }
  });

  it('makes Confirm the only filled button of the row', () => {
    const session = buildSession({ proposedDates: [at('pd-ready', '01', { accepted: true })] });
    const row = rowHtml(renderToString(ProposedDates(railProps(session))), 'pd-ready');
    const buttons = [...row.matchAll(/<button[^>]*class="(button[^"]*)"[^>]*>([^<]*)</g)].map(
      ([, cls, text]) => `${text ?? ''}: ${cls ?? ''}`,
    );

    expect(buttons).toEqual([
      'Hide: button transparent',
      'Delete: button transparent',
      'Confirm date: button',
      'Cancel: button border',
      'Delete: button',
    ]);
  });

  // User decision: one filled Confirm per confirmable row; a disabled one is no filled block.
  it('draws a disabled Confirm as an outlined button', () => {
    const session = buildSession({ proposedDates: [at('pd-open', '01')] });
    const row = rowHtml(renderToString(ProposedDates(railProps(session))), 'pd-open');

    expect(row).toMatch(
      /<button type="button" class="button border" hx-post="[^"]*proposed-date-confirm[^>]* disabled=""/,
    );
  });

  it('keeps accessible names of two rows apart via their different dates', () => {
    const session = buildSession({ proposedDates: [at('pd-a', '01'), at('pd-b', '08')] });
    const html = renderToString(ProposedDates(railProps(session)));

    expect(html).not.toMatch(/aria-label="(Delete|Hide|Show|Confirm date)"/);
    expect(html).toContain('aria-label="Delete · Tu, Sep 1, 2026, 8:00 PM"');
    expect(html).toContain('aria-label="Delete · Tu, Sep 8, 2026, 8:00 PM"');
  });

  it('orders the row actions Hide, Delete, Confirm', () => {
    const session = buildSession({ proposedDates: [at('pd-open', '01')] });
    const row = rowHtml(renderToString(ProposedDates(railProps(session))), 'pd-open');

    expect(row.indexOf('>Hide</button>')).toBeLessThan(row.indexOf('data-open-dialog'));
    expect(row.indexOf('data-open-dialog')).toBeLessThan(row.indexOf('proposed-date-confirm'));
  });

  it('says "not accepted" without the pending "yet" when the status is Confirmed', () => {
    const session = buildSession({
      status: 'Confirmed',
      proposedDates: [at('pd-open', '08'), at('pd-accepted', '15', { accepted: true })],
    });
    const html = renderToString(ProposedDates(railProps(session)));

    // Confirmed rows carry no actions, so `rowHtml` (anchored on Hide/Show) can't find them.
    expect(html).toContain('<span>Opponent captain: not accepted</span>');
    expect(html).toContain('<span>Opponent captain: accepted</span>');
    expect(html).not.toContain('not accepted yet');
  });

  it('hides the row actions, the confirm reason and the add-date form when the status is Confirmed', () => {
    const session = buildSession({ status: 'Confirmed', proposedDates: [at('pd-1', '01')] });
    const html = renderToString(ProposedDates(railProps(session)));

    expect(html).toContain('<h4 class="visually-hidden">');
    expect(html).not.toContain('date-actions');
    expect(html).not.toContain('proposed-date-visibility');
    expect(html).not.toContain('proposed-date-delete');
    expect(html).not.toContain('proposed-date-confirm');
    expect(html).not.toContain('id="confirm-unavailable"');
    expect(html).not.toContain('id="proposedDateTime"');
  });
});

describe('ProposedDates in Confirmed (history)', () => {
  const history = (): Postponement =>
    buildSession({
      status: 'Confirmed',
      confirmedProposedDateId: 'pd-1',
      proposedDates: [at('pd-1', '01', { accepted: true }), at('pd-2', '08'), at('pd-3', '15')],
    });

  // Spec review 5: history follows the date, not a leftover ?sort=availability.
  it('lists the other dates by week even when sorted by availability', () => {
    const html = renderToString(ProposedDates(railProps(history(), { sort: 'availability' })));

    expect(html).toContain('class="week-head"');
    expect(html).not.toContain('availability-band');
  });

  it('shows the all-clear chip on a checked and clear date in the history', () => {
    const session = buildSession({
      status: 'Confirmed',
      confirmedProposedDateId: 'pd-1',
      proposedDates: [
        at('pd-1', '01', { accepted: true }),
        at('pd-2', '08', { clashes: { home: [], away: [] } }),
      ],
    });
    const html = renderToString(ProposedDates(railProps(session)));

    expect(html).toContain('<span>No other matches</span>');
  });

  // Spec review 6: no alert inside the closed history disclosure.
  it('renders no check notice', () => {
    const html = renderToString(
      ProposedDates(railProps(history(), { checkNotice: 'refresh-failed' })),
    );

    expect(html).not.toContain('role="alert"');
  });
});

describe('ProposedDates structure', () => {
  // AGENTS.md: a <section> starts with its heading; the list's h2 shares a row with "Add dates".
  it('wraps the voting list in a div, its h2 inside the head row', () => {
    const html = renderToString(ProposedDates(railProps(buildSession())));

    expect(html).toMatch(
      /^<div id="proposed-dates-management" class="dates-list"><div class="rail-head"><h2>Proposed dates<\/h2>/,
    );
  });
});

describe('ProposedDates confirm reason', () => {
  const reason =
    'You can confirm a date once the opponent captain has accepted it and neither side has hidden it.';

  it('states the reason once, above the dates, while dates cannot be confirmed', () => {
    const session = buildSession({
      proposedDates: [at('pd-a', '01'), at('pd-b', '08'), at('pd-c', '15', { accepted: true })],
    });
    const html = renderToString(ProposedDates(railProps(session)));

    expect(html.split(reason).length - 1).toBe(1);
    expect(html).toContain(`<p id="confirm-unavailable" class="confirm-unavailable">${reason}</p>`);
    expect(html.indexOf(reason)).toBeLessThan(html.indexOf('<article'));
  });

  it('drops the reason once every date can be confirmed', () => {
    const session = buildSession({
      proposedDates: [at('pd-a', '01', { accepted: true }), at('pd-b', '08', { accepted: true })],
    });
    const html = renderToString(ProposedDates(railProps(session)));

    expect(html).not.toContain(reason);
    expect(html).not.toContain('aria-describedby="confirm-unavailable"');
  });

  it('counts a hidden date as one that cannot be confirmed', () => {
    const session = buildSession({
      proposedDates: [at('pd-a', '01', { accepted: true, votable: false })],
    });
    const html = renderToString(ProposedDates(railProps(session)));

    expect(html).toContain(reason);
  });
});

describe('ProposedDates rail-level controls', () => {
  it('renders the export and refresh-clash controls when there are votable, checked dates', () => {
    const session = buildSession({
      proposedDates: [
        aProposedDate({
          id: 'pd-1',
          dateTimeRange: { start: '2026-09-01T20:00', end: '2026-09-01T22:00' },
          votable: true,
          venueNumber: 1,
          clashes: { home: [], away: [] },
        }),
      ],
    });
    const html = renderToString(ProposedDates(railProps(session)));

    expect(html).toContain(`href="${BASE_URL}/edit/test-session/calendar.ics"`);
    expect(html).toContain('hx-post="/edit/test-session/refresh-clashes"');
    expect(html).toContain('aria-describedby="edit-refresh-clash-tooltip"');
    // The id lets htmx put the focus back on the button after the swap.
    expect(html).toContain('id="edit-refresh-clashes"');
  });

  describe('refresh tooltip', () => {
    const TEXT = 'Re-check both teams&#39; schedules and the venue occupancy on click-tt.ch.';
    // 14:05 in Switzerland.
    const CHECKED = '2026-12-22T13:05:00.000Z';
    const LATER = '2026-12-23T13:05:00.000Z';

    function tooltipOf(checkTimes: Postponement['checkTimes']): string | undefined {
      const html = renderToString(ProposedDates(railProps(buildSession({ checkTimes }))));
      return /role="tooltip" id="edit-refresh-clash-tooltip">([^<]*)</.exec(html)?.[1];
    }

    it.each([
      ['all sources from one check', { home: CHECKED, away: CHECKED, venueOccupancy: CHECKED }],
      ['the Opponent Captain re-checked later', { home: CHECKED, away: LATER }],
      ['an older Venue Occupancy', { home: LATER, away: LATER, venueOccupancy: CHECKED }],
      ['Venue Occupancy never fetched', { home: CHECKED, away: CHECKED }],
    ])('ends with the oldest Check Time: %s', (_name, checkTimes) => {
      expect(tooltipOf(checkTimes)).toBe(`${TEXT} Last checked: Tu December 22 2:05 PM 2026.`);
    });

    it.each([
      ['never checked', {}],
      ['only the Opponent Captain has checked', { away: CHECKED }],
      ['only the home side has checked', { home: CHECKED, venueOccupancy: CHECKED }],
    ])('names no time while a team schedule was never fetched: %s', (_name, checkTimes) => {
      expect(tooltipOf(checkTimes)).toBe(TEXT);
    });

    it('is worded in German for de-CH', () => {
      const session = buildSession({ checkTimes: { home: CHECKED, away: CHECKED } });
      const html = renderToString(
        ProposedDates({
          ...railProps(session),
          ...buildEditPartialsData(session, 'de-CH', TODAY),
          locale: 'de-CH',
          t: (key, params) => getTranslation('de-CH', key, params),
        }),
      );

      expect(html).toContain(
        'Spielpläne beider Teams und Hallenbelegung auf click-tt.ch erneut prüfen. Zuletzt geprüft: Di 22. Dezember 14:05 2026.',
      );
    });
  });

  it.each([
    ['refresh-failed', 'Couldn&#39;t refresh the schedule check — showing the previous results.'],
    ['check-failed', 'Schedule check failed. Try again with &quot;Refresh schedule check&quot;.'],
    ['occupancy-kept', 'Couldn&#39;t refresh venue occupancy — the previous counts are kept.'],
  ] as const)('shows the %s notice as one alert', (checkNotice, text) => {
    const html = renderToString(ProposedDates(railProps(buildSession(), { checkNotice })));

    expect(html).toContain(`<p class="error-text mt-2" role="alert">${text}</p>`);
    expect(html.match(/role="alert"/g)).toHaveLength(1);
  });

  it('shows no alert without a check notice', () => {
    const html = renderToString(ProposedDates(railProps(buildSession())));

    expect(html).not.toContain('role="alert"');
  });

  it('renders the success toast after a date is added', () => {
    const session = buildSession();
    const html = renderToString(ProposedDates(railProps(session, { success: true })));

    expect(html).toContain('Proposed date added');
  });
});

describe('ProposedDates sort control', () => {
  const sortDates = [
    aProposedDate({
      id: 'pd-a',
      dateTimeRange: { start: '2026-09-01T20:00', end: '2026-09-01T22:00' },
      votable: true,
      venueNumber: 1,
    }),
    aProposedDate({
      id: 'pd-b',
      dateTimeRange: { start: '2026-09-08T20:00', end: '2026-09-08T22:00' },
      votable: true,
      venueNumber: 1,
    }),
    aProposedDate({
      id: 'pd-c',
      dateTimeRange: { start: '2026-09-15T20:00', end: '2026-09-15T22:00' },
      votable: true,
      venueNumber: 1,
    }),
    aProposedDate({
      id: 'pd-d',
      dateTimeRange: { start: '2026-09-22T20:00', end: '2026-09-22T22:00' },
      votable: true,
      venueNumber: 1,
    }),
  ];
  // Home availability: pd-a=1, pd-b=2, pd-c=2 (yes + if-needed), pd-d=0.
  const sortVotes = [
    aVote({ id: 'v1', proposedDateId: 'pd-a', participantId: 'p1', type: 'Yes' }),
    aVote({ id: 'v2', proposedDateId: 'pd-b', participantId: 'p1', type: 'Yes' }),
    aVote({ id: 'v3', proposedDateId: 'pd-b', participantId: 'p2', type: 'Yes' }),
    aVote({ id: 'v4', proposedDateId: 'pd-c', participantId: 'p1', type: 'Yes' }),
    aVote({ id: 'v5', proposedDateId: 'pd-c', participantId: 'p2', type: 'IfNecessary' }),
  ];

  it('renders the radiogroup with Date and Availability options that get the edit grid', () => {
    const session = buildSession({ proposedDates: sortDates, votes: sortVotes });
    const html = renderToString(ProposedDates(railProps(session)));

    expect(html).toContain('class="sort-control" role="radiogroup" aria-label="Sort by"');
    expect(html).toContain('name="sort" value="date" checked');
    expect(html).toContain('hx-get="/edit/test-session"');
    expect(html).toContain('name="sort" value="availability"');
    expect(html).toContain('hx-target="#edit-grid"');
    expect(html).toContain('hx-push-url="true"');
  });

  it('renders the four domain band headers with counts in cascade order when sorted by availability', () => {
    const session = allBandsSession();
    const html = renderToString(ProposedDates(railProps(session, { sort: 'availability' })));

    for (const header of [
      '<span>Full strength (1)</span>',
      '<span>With if-necessary (1)</span>',
      '<span>Reduced strength (1)</span>',
      '<span>Not playable (1)</span>',
    ]) {
      expect(html).toContain(header);
    }
    // Every band header explains itself in a tooltip, reachable by keyboard and
    // wired to the heading label via aria-describedby.
    for (const [kind, tooltip] of [
      ['fullStrength', 'Enough firm Yes votes to field a full-strength side.'],
      ['withIfNecessary', 'Full strength only if the if-necessary votes come through.'],
      ['reducedStrength', 'Below full strength, but enough to play short-handed (2 players).'],
      ['notPlayable', 'Not enough available players, or a date you closed.'],
    ] as const) {
      expect(html).toContain(`id="rail-group-${kind}-tooltip"`);
      expect(html).toContain(`aria-describedby="rail-group-${kind}-tooltip"`);
      expect(html).toContain(`tabindex="0"`);
      const tooltipSpan = `${tooltip}</span>`;
      expect(html).toContain(tooltipSpan);
    }
    // The bands cascade strongest-first; the availability sort never shows ISO weeks.
    expect(html.indexOf('Full strength (1)')).toBeLessThan(html.indexOf('With if-necessary (1)'));
    expect(html.indexOf('With if-necessary (1)')).toBeLessThan(
      html.indexOf('Reduced strength (1)'),
    );
    expect(html.indexOf('Reduced strength (1)')).toBeLessThan(html.indexOf('Not playable (1)'));
    expect(html).not.toContain('>Week ');
  });

  it('explains the availability bands in German', () => {
    const deT = (key: TranslationKeys, params?: Record<string, string>): string =>
      getTranslation('de-CH', key, params);
    const html = renderToString(
      ProposedDates(railProps(allBandsSession(), { sort: 'availability', t: deT })),
    );

    for (const tooltip of [
      'Genug feste Ja-Stimmen für volle Besetzung.',
      'Volle Stärke nur, wenn die Notfall-Stimmen mitmachen.',
      'Unter voller Stärke, aber in reduzierter Besetzung spielbar (2 Spieler).',
      'Zu wenige verfügbare Spieler, oder ein geschlossenes Datum.',
    ]) {
      expect(html).toContain(tooltip);
    }
  });

  it('ranks each band by availability then start and drops empty bands', () => {
    const session = buildSession({ proposedDates: sortDates, votes: sortVotes });
    const html = renderToString(ProposedDates(railProps(session, { sort: 'availability' })));

    // Availability: pd-b=2, pd-c=2 (reduced), pd-a=1, pd-d=0 (not playable).
    expect(html).toContain('<span>Reduced strength (2)</span>');
    expect(html).toContain('<span>Not playable (2)</span>');
    // No band without dates is rendered.
    expect(html).not.toContain('Full strength (');
    expect(html).not.toContain('With if-necessary (');

    // Within reduced strength the equal-availability Sep 8 precedes Sep 15;
    // not playable follows, ordered by availability (Sep 1 before Sep 22).
    const sep8 = html.indexOf('>September 8<');
    const sep15 = html.indexOf('>September 15<');
    const sep1 = html.indexOf('>September 1<');
    const sep22 = html.indexOf('>September 22<');
    expect(sep8).toBeLessThan(sep15);
    expect(sep15).toBeLessThan(sep1);
    expect(sep1).toBeLessThan(sep22);
  });

  it('renders non-votable dates under Not playable and never drops them', () => {
    const session = buildSession({
      players: [
        aPlayer({ id: 'p1', name: 'Alice', teamId: 'home' }),
        aPlayer({ id: 'p2', name: 'Bob', teamId: 'home' }),
        aPlayer({ id: 'p3', name: 'Carol', teamId: 'home' }),
      ],
      proposedDates: [
        aProposedDate({
          id: 'pd-open',
          dateTimeRange: { start: '2026-09-01T20:00', end: '2026-09-01T22:00' },
          votable: true,
        }),
        aProposedDate({
          id: 'pd-closed',
          dateTimeRange: { start: '2026-09-08T20:00', end: '2026-09-08T22:00' },
          votable: false,
        }),
      ],
      votes: [
        // The closed date has a full-strength tally; it must still rank Not playable.
        aVote({ id: 'c1', proposedDateId: 'pd-closed', participantId: 'p1', type: 'Yes' }),
        aVote({ id: 'c2', proposedDateId: 'pd-closed', participantId: 'p2', type: 'Yes' }),
        aVote({ id: 'c3', proposedDateId: 'pd-closed', participantId: 'p3', type: 'Yes' }),
        aVote({ id: 'o1', proposedDateId: 'pd-open', participantId: 'p1', type: 'Yes' }),
        aVote({ id: 'o2', proposedDateId: 'pd-open', participantId: 'p2', type: 'Yes' }),
        aVote({ id: 'o3', proposedDateId: 'pd-open', participantId: 'p3', type: 'Yes' }),
      ],
    });
    const html = renderToString(ProposedDates(railProps(session, { sort: 'availability' })));

    expect(html).toContain('<span>Full strength (1)</span>');
    expect(html).toContain('<span>Not playable (1)</span>');
    // The closed date is still rendered, under Not playable.
    expect(html).toContain('>September 8<');
    expect(html.indexOf('Full strength (1)')).toBeLessThan(html.indexOf('Not playable (1)'));
  });

  it('restores ISO-week grouping when sorted by date', () => {
    const session = buildSession({ proposedDates: sortDates, votes: sortVotes });
    const html = renderToString(ProposedDates(railProps(session, { sort: 'date' })));

    expect(html).toContain('Week 36');
    expect(html).toContain('Week 37');
    expect(html).toContain('Week 38');
    expect(html).toContain('Week 39');
    expect(html).not.toContain('Not playable (');
    // Week heads are plain headings: no band tooltip, nothing keyboard-focusable.
    expect(html).not.toContain('rail-group-');
    expect(html).not.toContain('tabindex');
  });

  it('drives the availability bands from the away tallies when the organizer is away', () => {
    const session = buildSession({
      organizerTeam: 'away',
      proposedDates: sortDates,
      players: [
        aPlayer({ id: 'p3', name: 'Carol', teamId: 'away' }),
        aPlayer({ id: 'p4', name: 'Dave', teamId: 'away' }),
        aPlayer({ id: 'p5', name: 'Erin', teamId: 'away' }),
      ],
      votes: [
        aVote({ id: 'a1', proposedDateId: 'pd-c', participantId: 'p3', type: 'Yes' }),
        aVote({ id: 'a2', proposedDateId: 'pd-c', participantId: 'p4', type: 'IfNecessary' }),
      ],
    });
    const html = renderToString(
      ProposedDates(railProps(session, { sort: 'availability', organizerTeam: 'away' })),
    );

    expect(html).toContain('<span>Reduced strength (1)</span>');
    expect(html).toContain('<span>Not playable (3)</span>');
    // Only pd-c reaches a playable band, so it leads the list.
    expect(html.indexOf('>September 15<')).toBeLessThan(html.indexOf('>September 1<'));
  });
});

describe('ProposedDates availability band collapse', () => {
  const nDates = (n: number, voted: boolean): Postponement =>
    buildSession({
      players: [
        aPlayer({ id: 'p1', name: 'Alice', teamId: 'home' }),
        aPlayer({ id: 'p2', name: 'Bob', teamId: 'home' }),
        aPlayer({ id: 'p3', name: 'Carol', teamId: 'home' }),
      ],
      proposedDates: Array.from({ length: n }, (_, index) =>
        aProposedDate({
          id: `pd-${index}`,
          dateTimeRange: {
            start: `2026-09-${String(index + 1).padStart(2, '0')}T20:00`,
            end: `2026-09-${String(index + 1).padStart(2, '0')}T22:00`,
          },
          votable: true,
          venueNumber: 1,
        }),
      ),
      votes: voted
        ? Array.from({ length: n }, (_, index) => [
            aVote({
              id: `v-${index}-1`,
              proposedDateId: `pd-${index}`,
              participantId: 'p1',
              type: 'Yes',
            }),
            aVote({
              id: `v-${index}-2`,
              proposedDateId: `pd-${index}`,
              participantId: 'p2',
              type: 'Yes',
            }),
            aVote({
              id: `v-${index}-3`,
              proposedDateId: `pd-${index}`,
              participantId: 'p3',
              type: 'Yes',
            }),
          ]).flat()
        : [],
    });

  it('renders a playable band at the threshold as a plain section', () => {
    const html = renderToString(
      ProposedDates(railProps(nDates(6, true), { sort: 'availability' })),
    );

    expect(html).not.toContain('availability-band');
    expect(html).toContain('<span>Full strength (6)</span>');
    expect(html).toContain('class="date-row"');
  });

  it('collapses Not playable even when its row count is below the threshold', () => {
    const html = renderToString(
      ProposedDates(railProps(nDates(4, false), { sort: 'availability' })),
    );

    expect(html).toContain('<details class="availability-band">');
    expect(html).not.toContain('<details class="availability-band" open="">');
    expect(html).toContain('<span>Not playable (4)</span>');
    expect(html.match(/class="date-row"/g)).toHaveLength(4);
  });

  it('collapses a band over the threshold into a closed disclosure with the band heading', () => {
    const html = renderToString(
      ProposedDates(railProps(nDates(7, false), { sort: 'availability' })),
    );

    expect(html).toContain('<details class="availability-band">');
    // Not the full-strength band: closed by default.
    expect(html).not.toContain('<details class="availability-band" open="">');
    expect(html).toContain('<span>Not playable (7)</span>');
    // The heading is the disclosure summary, tooltip and all.
    expect(html).toContain('<summary>');
    expect(html).toContain('aria-describedby="rail-group-notPlayable-tooltip"');
    // All rows stay inside the disclosure, hidden while collapsed.
    expect(html.match(/class="date-row"/g)).toHaveLength(7);
    const detailsOpen = html.indexOf('<details class="availability-band">');
    const firstRow = html.indexOf('class="date-row"');
    const detailsClosed = html.indexOf('</details>');
    expect(firstRow).toBeGreaterThan(detailsOpen);
    expect(detailsClosed).toBeGreaterThan(firstRow);
  });

  it('opens the full-strength band by default once it exceeds the threshold', () => {
    const html = renderToString(
      ProposedDates(railProps(nDates(7, true), { sort: 'availability' })),
    );

    expect(html).toContain('<details class="availability-band" open="">');
    expect(html).toContain('<span>Full strength (7)</span>');
  });

  it('keeps the Hide / Delete / Confirm date controls inside the disclosure', () => {
    const html = renderToString(
      ProposedDates(railProps(nDates(7, false), { sort: 'availability' })),
    );

    const detailsOpen = html.indexOf('<details class="availability-band">');
    expect(detailsOpen).toBeGreaterThan(-1);
    // A row at the tail of the collapsed band keeps every per-row control,
    // so dates stay cleanable in place once the band is expanded.
    expect(html.indexOf('data-open-dialog="delete-proposed-date-pd-6"')).toBeGreaterThan(
      detailsOpen,
    );
    expect(html.indexOf('proposed-date-visibility?proposedDateId=pd-6')).toBeGreaterThan(
      detailsOpen,
    );
    expect(html.indexOf('proposed-date-confirm?proposedDateId=pd-6')).toBeGreaterThan(detailsOpen);
    expect(html).toContain('aria-label="Hide · ');
    expect(html).toContain('aria-label="Delete · ');
  });

  it('never collapses the week-grouped date list', () => {
    const html = renderToString(ProposedDates(railProps(nDates(7, false), { sort: 'date' })));

    expect(html).not.toContain('availability-band');
    expect(html).toContain('Week 36');
    expect(html).toContain('Week 37');
    expect(html).toContain('class="date-row"');
  });
});

describe('GenerateForm', () => {
  it('renders the Monday–Sunday weekday grid with the from/to/venue controls', () => {
    const html = renderToString(
      GenerateForm({
        sessionId: 'test-session',
        t,
        locale: 'en-US',
        venueOptions: [],
      }),
    );

    expect(html).toContain('hx-post="/edit/test-session/proposed-dates"');
    expect(html).toContain('hx-target="#edit-grid"');
    expect(html).toContain('id="fromDate"');
    expect(html).toContain('id="toDate"');
    expect(html).toContain('id="generateVenueNumber"');
    expect(html).toContain('class="generate-time-grid"');
    // ADR-0021: the generator grid is Monday–Sunday in the locale's order.
    expect(html).toContain('id="time-0"');
    expect(html).toContain('id="time-6"');
  });

  it('renders a no-limit default and one occupancy-limit dropdown for every weekday', () => {
    const html = renderToString(
      GenerateForm({
        sessionId: 'test-session',
        t,
        locale: 'en-US',
        venueOptions: [],
      }),
    );

    expect(html.match(/name="venueOccupancyLimit\[\]"/g)).toHaveLength(7);
    expect(html).toMatch(/<option value="" selected[^>]*>No limit<\/option>/);
    for (const limit of ['1', '2', '3', '4']) {
      expect(html).toContain(`<option value="${limit}">${limit}</option>`);
    }
  });

  it('renders one row per weekday with time and limit side by side under two column headers', () => {
    const html = renderToString(
      GenerateForm({
        sessionId: 'test-session',
        t,
        locale: 'en-US',
        venueOptions: [],
      }),
    );

    // Column headers name "Time" and the limit once each.
    expect(html.match(/>Time</g)).toHaveLength(1);
    expect(html.match(/>Venue occupancy limit</g)).toHaveLength(1);
    // Each row: visible weekday, then its time and its limit, named with the weekday.
    const rows = html.match(/<li[^>]*class="generate-time-row"[\s\S]*?<\/li>/g) ?? [];
    expect(rows).toHaveLength(7);
    for (const [index, weekday] of ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'].entries()) {
      const row = rows[index] ?? '';
      expect(row).toContain(`>${weekday}<`);
      expect(row).toMatch(
        new RegExp(`id="time-${String(index)}"[^>]*aria-label="Time \\(${weekday}\\)"`),
      );
      expect(row).toMatch(
        new RegExp(
          `id="venueOccupancyLimit-${String(index)}"[^>]*aria-label="Venue occupancy limit \\(${weekday}\\)"`,
        ),
      );
      // No visible per-row field label.
      expect(row).not.toContain('<label');
    }
  });

  it('names each time picker with its weekday', () => {
    const html = renderToString(
      GenerateForm({ sessionId: 'test-session', t, locale: 'en-US', venueOptions: [] }),
    );

    expect(html).toMatch(/id="time-0-picker"[^>]*aria-label="Open time picker \(Mo\)"/);
    expect(html).toMatch(/id="time-6-picker"[^>]*aria-label="Open time picker \(Su\)"/);
  });

  it('fills Generate only when it is the primary action', () => {
    const primary = renderToString(
      GenerateForm({ sessionId: 's', t, locale: 'en-US', venueOptions: [], primary: true }),
    );
    const secondary = renderToString(
      GenerateForm({ sessionId: 's', t, locale: 'en-US', venueOptions: [] }),
    );

    expect(primary).toContain('<button type="submit" id="generate-submit">Generate</button>');
    expect(secondary).toContain(
      '<button type="submit" id="generate-submit" class="button border">Generate</button>',
    );
  });

  it('hints From and To as dates people read, per locale', () => {
    const en = renderToString(
      GenerateForm({ sessionId: 's', t, locale: 'en-US', venueOptions: [] }),
    );
    const de = renderToString(
      GenerateForm({ sessionId: 's', t, locale: 'de-CH', venueOptions: [] }),
    );

    expect(en).toMatch(/id="fromDate"[^>]*placeholder="MM\/DD\/YYYY"/);
    expect(de).toMatch(/id="toDate"[^>]*placeholder="TT\.MM\.JJJJ"/);
  });

  it('shows the 12-hour marker as "am" in the time placeholder, not the raw token', () => {
    const en = renderToString(
      GenerateForm({ sessionId: 's', t, locale: 'en-US', venueOptions: [] }),
    );
    const de = renderToString(
      GenerateForm({ sessionId: 's', t, locale: 'de-CH', venueOptions: [] }),
    );

    expect(en).toMatch(/id="time-0"[^>]*placeholder="hh:mm am"/);
    expect(de).toMatch(/id="time-0"[^>]*placeholder="HH:mm"/);
  });

  it('drops the "days without a time are skipped" help text', () => {
    const html = renderToString(
      GenerateForm({
        sessionId: 'test-session',
        t,
        locale: 'en-US',
        venueOptions: [],
      }),
    );

    expect(html).not.toContain('skipped');
  });

  it('marks the invalid row and shows a success toast with the added count', () => {
    const html = renderToString(
      GenerateForm({
        sessionId: 'test-session',
        t,
        locale: 'en-US',
        venueOptions: [],
        invalidRow: 2,
        successCount: 5,
        times: ['8:00 pm', '9:00 pm', 'bad', '10:00 pm'],
      }),
    );

    expect(html).toMatch(/id="time-2"[^>]*aria-invalid="true"/);
    expect(html).toContain('id="time-2-error"');
    expect(html).toContain('>Enter a valid time</p>');
    expect(html).toContain('>5 dates added<');
  });

  it('renders the from/to field errors and the generator error', () => {
    const html = renderToString(
      GenerateForm({
        sessionId: 'test-session',
        t,
        locale: 'en-US',
        venueOptions: [],
        fromError: 'Enter a date',
        toError: 'Enter a date',
        error: 'No dates were added. Fill in a time for the days you want to propose.',
      }),
    );

    expect(html).toMatch(/id="fromDate"[^>]*aria-invalid="true"/);
    expect(html).toContain('id="fromDate-error"');
    expect(html).toMatch(/id="toDate"[^>]*aria-invalid="true"/);
    expect(html).toContain('id="toDate-error"');
    expect(html).toContain('role="alert"');
  });

  it('emits the memory key on the form when provided', () => {
    const html = renderToString(
      GenerateForm({
        sessionId: 'test-session',
        t,
        locale: 'en-US',
        venueOptions: [],
        generatorMemoryKey: 'postpony-generator-key',
      }),
    );

    expect(html).toContain('data-generator-memory-key="postpony-generator-key"');
  });

  it('omits the memory key on the form when undefined', () => {
    const html = renderToString(
      GenerateForm({
        sessionId: 'test-session',
        t,
        locale: 'en-US',
        venueOptions: [],
      }),
    );

    expect(html).not.toContain('data-generator-memory-key');
  });
});

describe('AddDateForm', () => {
  it('shows a human date-time hint in the placeholder, not the parser tokens', () => {
    const html = renderToString(
      AddDateForm({ sessionId: 's', t, locale: 'en-US', venueOptions: [] }),
    );

    expect(html).toContain('placeholder="MM/DD/YYYY hh:mm am"');
  });
});

describe('buildEditPartialsData page-head date', () => {
  it('formats the original match date like the date rows: weekday, day and month, time, year', () => {
    const data = buildEditPartialsData(
      buildSession({ originalMatchDateTime: '2027-01-14T20:00' }),
      'en-US',
      TODAY,
    );

    expect(data.originalMatchDateTimeDisplay).toBe('Th January 14 8:00 PM 2027');
  });

  it('shows the date alone when click-tt has no time yet: no made-up midnight', () => {
    const data = buildEditPartialsData(
      buildSession({ originalMatchDateTime: '2027-01-14' }),
      'en-US',
      TODAY,
    );

    expect(data.originalMatchDateTimeDisplay).toBe('Th January 14 2027');
  });
});
