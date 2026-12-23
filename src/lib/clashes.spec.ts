import { Temporal } from '@js-temporal/polyfill';
import { describe, expect, test } from 'vitest';
import { aProposedDate, aSession } from './__test-utils__/builders';
import type {
  ClashCheckResult,
  DateClashes,
  OriginalMatchIdentity,
  ScheduleResult,
} from './clashes';
import {
  applyClashCheckResult,
  CLASH_BUFFER_HOURS,
  computeClashes,
  isDateClashing,
  keepsVenueOccupancy,
  mergeOwnSideClashes,
  oldestCheckTime,
  scheduleResult,
  withVenueOccupancy,
} from './clashes';
import type { Match } from './click-tt-scraper';
import { type CheckTimes, TEAMS } from './models';

const CHECKED_AT = Temporal.Instant.from('2026-12-22T13:05:00Z');
const CHECKED_AT_ISO = '2026-12-22T13:05:00.000Z';
const EARLIER_CHECK_TIMES = {
  home: '2026-12-01T10:00:00.000Z',
  away: '2026-12-02T10:00:00.000Z',
  venueOccupancy: '2026-12-03T10:00:00.000Z',
} satisfies CheckTimes;

const HOME = 'Thun';
const AWAY = 'Ostermundigen';

const originalMatch = {
  start: '2026-08-29T16:00',
  homeTeam: HOME,
  guestTeam: AWAY,
} satisfies OriginalMatchIdentity;

function match(date: string, time: string, homeTeam: string, guestTeam: string): Match {
  return { day: 'Sa.', date, time, homeTeam, guestTeam };
}

function timeOf(isoDateTime: string): string {
  const dt = Temporal.PlainDateTime.from(isoDateTime);
  return `${String(dt.hour).padStart(2, '0')}:${String(dt.minute).padStart(2, '0')}`;
}

describe('computeClashes', () => {
  test('computes the exact clash sets per proposed date', () => {
    const proposedDates = [
      aProposedDate({
        id: 'pd-a',
        dateTimeRange: { start: '2026-09-05T18:00', end: '2026-09-05T18:00' },
      }),
      aProposedDate({
        id: 'pd-b',
        dateTimeRange: { start: '2026-09-12T18:00', end: '2026-09-12T18:00' },
      }),
    ];
    const homeSchedule = [
      match('29.08.2026', '16:00', HOME, AWAY), // the postponed match itself
      match('05.09.2026', '17:00', HOME, 'Port'), // in range
      match('05.09.2026', '18:30 v', HOME, 'Zollikofen'), // trailing junk after the time
      match('05.09.2026', '20:00', HOME, 'Bern'), // exactly end + 2h
      match('05.09.2026', '15:59', HOME, 'Heimberg'), // just below start - 2h
      match('12.09.2026', '18:00', HOME, 'Aarberg'), // clashes on pd-b only
    ];
    const awaySchedule = [
      match('29.08.2026', '16:00', HOME, AWAY), // the postponed match itself
      match('05.09.2026', '16:00', AWAY, 'Solothurn'), // exactly start - 2h
      match('05.09.2026', '20:01', AWAY, 'Burgdorf'), // just above end + 2h
    ];

    const clashes = computeClashes(proposedDates, homeSchedule, awaySchedule, originalMatch);

    expect(clashes).toEqual({
      'pd-a': {
        home: [
          { opponent: 'Port', start: '2026-09-05T17:00' },
          { opponent: 'Zollikofen', start: '2026-09-05T18:30' },
          { opponent: 'Bern', start: '2026-09-05T20:00' },
        ],
        away: [{ opponent: 'Solothurn', start: '2026-09-05T16:00' }],
      },
      'pd-b': {
        home: [{ opponent: 'Aarberg', start: '2026-09-12T18:00' }],
        away: [],
      },
    });
  });

  test('counts matches starting exactly at the ±2h buffer edges and skips just outside', () => {
    const rangeStart = '2026-09-05T18:00';
    const lowerEdge = Temporal.PlainDateTime.from(rangeStart)
      .subtract({ hours: CLASH_BUFFER_HOURS })
      .toString();
    const upperEdge = Temporal.PlainDateTime.from(rangeStart)
      .add({ hours: CLASH_BUFFER_HOURS })
      .toString();
    const justBefore = Temporal.PlainDateTime.from(lowerEdge).subtract({ minutes: 1 }).toString();
    const justAfter = Temporal.PlainDateTime.from(upperEdge).add({ minutes: 1 }).toString();

    const clashes = computeClashes(
      [aProposedDate({ id: 'pd-1', dateTimeRange: { start: rangeStart, end: rangeStart } })],
      [
        match('05.09.2026', timeOf(lowerEdge), HOME, 'AtLowerEdge'),
        match('05.09.2026', timeOf(justBefore), HOME, 'JustBefore'),
        match('05.09.2026', timeOf(upperEdge), HOME, 'AtUpperEdge'),
        match('05.09.2026', timeOf(justAfter), HOME, 'JustAfter'),
      ],
      [],
      originalMatch,
    );

    expect(clashes['pd-1']?.home).toEqual([
      { opponent: 'AtLowerEdge', start: `2026-09-05T${timeOf(lowerEdge)}` },
      { opponent: 'AtUpperEdge', start: `2026-09-05T${timeOf(upperEdge)}` },
    ]);
  });

  test('splits clashes per team and reports a match on both team pages on both sides', () => {
    const shared = match('05.09.2026', '19:00', HOME, AWAY); // a rematch listed on both pages
    const homeSchedule = [
      match('05.09.2026', '17:00', HOME, 'Port'), // Thun home match
      match('05.09.2026', '17:30', 'Bern', HOME), // Thun away match: opponent is Bern
      shared,
    ];
    const awaySchedule = [
      match('05.09.2026', '17:00', AWAY, 'Port'), // Ostermundigen home match: opponent is Port
      match('05.09.2026', '17:30', 'Burgdorf', AWAY), // Ostermundigen away match
      shared,
    ];

    const clashes = computeClashes(
      [
        aProposedDate({
          id: 'pd-1',
          dateTimeRange: { start: '2026-09-05T18:00', end: '2026-09-05T18:00' },
        }),
      ],
      homeSchedule,
      awaySchedule,
      originalMatch,
    );

    expect(clashes['pd-1']).toEqual({
      home: [
        { opponent: 'Port', start: '2026-09-05T17:00' },
        { opponent: 'Bern', start: '2026-09-05T17:30' },
        { opponent: AWAY, start: '2026-09-05T19:00' },
      ],
      away: [
        { opponent: 'Port', start: '2026-09-05T17:00' },
        { opponent: 'Burgdorf', start: '2026-09-05T17:30' },
        { opponent: HOME, start: '2026-09-05T19:00' },
      ],
    });
  });

  test('excludes the postponed match itself from both schedules', () => {
    const proposedDates = [
      aProposedDate({
        id: 'pd-1',
        dateTimeRange: { start: '2026-08-29T18:00', end: '2026-08-29T18:00' },
      }),
    ];
    // The postponed match at 16:00 falls exactly on the start - 2h edge of the
    // proposed range; a same-date match against a different team still clashes.
    const homeSchedule = [
      match('29.08.2026', '16:00', HOME, AWAY),
      match('29.08.2026', '16:00', HOME, 'Port'),
    ];
    const awaySchedule = [match('29.08.2026', '16:00', HOME, AWAY)];

    const clashes = computeClashes(proposedDates, homeSchedule, awaySchedule, originalMatch);

    expect(clashes['pd-1']).toEqual({
      home: [{ opponent: 'Port', start: '2026-08-29T16:00' }],
      away: [],
    });
  });

  test('reports every clashing match on a date, not just the first', () => {
    const clashes = computeClashes(
      [
        aProposedDate({
          id: 'pd-1',
          dateTimeRange: { start: '2026-09-05T18:00', end: '2026-09-05T18:00' },
        }),
      ],
      [
        match('05.09.2026', '16:30', HOME, 'Port'),
        match('05.09.2026', '17:15', HOME, 'Bern'),
        match('05.09.2026', '19:45', HOME, 'Heimberg'),
      ],
      [],
      originalMatch,
    );

    expect(clashes['pd-1']?.home).toEqual([
      { opponent: 'Port', start: '2026-09-05T16:30' },
      { opponent: 'Bern', start: '2026-09-05T17:15' },
      { opponent: 'Heimberg', start: '2026-09-05T19:45' },
    ]);
  });

  test('applies the buffer to both ends of a real date-time range', () => {
    const clashes = computeClashes(
      [
        aProposedDate({
          id: 'pd-1',
          dateTimeRange: { start: '2026-09-05T14:00', end: '2026-09-05T16:00' },
        }),
      ],
      [
        match('05.09.2026', '12:00', HOME, 'AtStartEdge'),
        match('05.09.2026', '18:00', HOME, 'AtEndEdge'),
        match('05.09.2026', '11:59', HOME, 'JustBefore'),
      ],
      [],
      originalMatch,
    );

    expect(clashes['pd-1']?.home).toEqual([
      { opponent: 'AtStartEdge', start: '2026-09-05T12:00' },
      { opponent: 'AtEndEdge', start: '2026-09-05T18:00' },
    ]);
  });

  test('counts a match without a time on the same day as a possible clash at any time of day', () => {
    const proposedDates = [
      aProposedDate({
        id: 'morning',
        dateTimeRange: { start: '2026-09-05T08:00', end: '2026-09-05T08:00' },
      }),
      aProposedDate({
        id: 'evening',
        dateTimeRange: { start: '2026-09-05T20:00', end: '2026-09-05T20:00' },
      }),
      aProposedDate({
        id: 'next-day',
        dateTimeRange: { start: '2026-09-06T00:30', end: '2026-09-06T00:30' },
      }),
    ];
    const untimed: Match = { day: 'Sa.', date: '05.09.2026', homeTeam: HOME, guestTeam: 'Port' };

    const clashes = computeClashes(proposedDates, [untimed], [], originalMatch);

    expect(clashes).toEqual({
      morning: { home: [{ opponent: 'Port', start: '2026-09-05' }], away: [] },
      evening: { home: [{ opponent: 'Port', start: '2026-09-05' }], away: [] },
      'next-day': { home: [], away: [] },
    });
  });

  test('yields empty clash sets for empty schedules, keyed per proposed date', () => {
    const proposedDates = [
      aProposedDate({
        id: 'pd-1',
        dateTimeRange: { start: '2026-09-05T18:00', end: '2026-09-05T18:00' },
      }),
      aProposedDate({
        id: 'pd-2',
        dateTimeRange: { start: '2026-09-12T18:00', end: '2026-09-12T18:00' },
      }),
    ];

    const clashes = computeClashes(proposedDates, [], [], originalMatch);

    expect(clashes).toEqual({
      'pd-1': { home: [], away: [] },
      'pd-2': { home: [], away: [] },
    });
  });

  test('handles a hand-entered match (no identity): nothing is excluded', () => {
    const clashes = computeClashes(
      [
        aProposedDate({
          id: 'pd-1',
          dateTimeRange: { start: '2026-08-29T18:00', end: '2026-08-29T18:00' },
        }),
      ],
      [match('29.08.2026', '16:00', HOME, AWAY)],
      [],
    );

    expect(clashes['pd-1']).toEqual({
      home: [{ opponent: AWAY, start: '2026-08-29T16:00' }],
      away: [],
    });
  });
});

describe('isDateClashing', () => {
  test('is true when either side carries a clash', () => {
    const clash = [{ opponent: 'Port', start: '2026-09-05T18:00' }];
    expect(isDateClashing({ home: clash, away: [] })).toBe(true);
    expect(isDateClashing({ home: [], away: clash })).toBe(true);
  });

  test('is false for a clean date or missing clash data', () => {
    expect(isDateClashing({ home: [], away: [] })).toBe(false);
    expect(isDateClashing(undefined)).toBe(false);
  });
});

describe('scheduleResult', () => {
  const port = { opponent: 'Port', start: '2026-09-05T18:00' };
  const bern = { opponent: 'Bern', start: '2026-09-05' };

  test.each<[string, DateClashes | undefined, ScheduleResult]>([
    ['no data', undefined, { state: 'not-checked' }],
    ['both sides absent', {}, { state: 'not-checked' }],
    ['home clear, away absent', { home: [] }, { state: 'not-checked' }],
    ['home absent, away clear', { away: [] }, { state: 'not-checked' }],
    ['both sides clear', { home: [], away: [] }, { state: 'clear' }],
    ['home clashes, away absent', { home: [port] }, { state: 'clash', count: 1 }],
    ['home absent, away clashes', { away: [port, bern] }, { state: 'clash', count: 2 }],
    ['home clashes, away clear', { home: [bern], away: [] }, { state: 'clash', count: 1 }],
    ['home clear, away clashes', { home: [], away: [port] }, { state: 'clash', count: 1 }],
    [
      'both sides clash, one Match on both',
      { home: [port, bern], away: [port] },
      { state: 'clash', count: 3 },
    ],
  ])('%s', (_case, clashes, expected) => {
    expect(scheduleResult(clashes)).toEqual(expected);
  });
});

describe('oldestCheckTime', () => {
  const checkTimes = {
    home: '2026-12-22T13:05:00.000Z',
    away: '2026-12-20T08:00:00.000Z',
    venueOccupancy: '2026-12-21T08:00:00.000Z',
  };

  test('names the earliest of all sources', () => {
    expect(oldestCheckTime(checkTimes)).toBe(checkTimes.away);
  });

  test('compares instants, not their text', () => {
    // 09:30+02:00 is 07:30Z, half an hour before 08:00Z.
    expect(
      oldestCheckTime({ home: '2026-09-01T08:00:00Z', away: '2026-09-01T09:30:00+02:00' }),
    ).toBe('2026-09-01T09:30:00+02:00');
  });

  test('skips a source without a Check Time', () => {
    expect(oldestCheckTime({ home: checkTimes.home })).toBe(checkTimes.home);
  });

  test('is absent when no source has a Check Time', () => {
    expect(oldestCheckTime({})).toBeUndefined();
  });
});

describe('applyClashCheckResult', () => {
  const clash = [{ opponent: 'Port', start: '2026-09-05T18:00' }];

  function result(): ClashCheckResult {
    return {
      clashes: {
        'pd-clash': { home: clash, away: [] },
        'pd-clean': { home: [], away: [] },
      },
      venueOccupancy: { 'pd-clean': { count: 1, matches: clash } },
    };
  }

  // Spec review 1: a stale re-check must never take the confirmed date out of the poll.
  test('never closes a date of a Confirmed Postponement, even at its occupancy limit', () => {
    const session = aSession({
      status: 'Confirmed',
      confirmedProposedDateId: 'pd-clean',
      proposedDates: [aProposedDate({ id: 'pd-clean', votable: true, venueOccupancyLimit: 1 })],
    });

    const updated = applyClashCheckResult(session, result(), CHECKED_AT);

    expect(updated.proposedDates).toMatchObject([
      { id: 'pd-clean', votable: true, venueOccupancy: { count: 1, matches: clash } },
    ]);
  });

  test('attaches the clash and occupancy snapshot to every proposed date', () => {
    const session = aSession({
      proposedDates: [aProposedDate({ id: 'pd-clash' }), aProposedDate({ id: 'pd-clean' })],
    });

    const updated = applyClashCheckResult(session, result(), CHECKED_AT);

    expect(updated.proposedDates).toMatchObject([
      { id: 'pd-clash', clashes: { home: clash, away: [] } },
      {
        id: 'pd-clean',
        clashes: { home: [], away: [] },
        venueOccupancy: { count: 1, matches: clash },
      },
    ]);
  });

  test('sets the Check Time of all three sources when the result carries occupancy', () => {
    const session = aSession({ checkTimes: EARLIER_CHECK_TIMES });

    expect(applyClashCheckResult(session, result(), CHECKED_AT).checkTimes).toEqual({
      home: CHECKED_AT_ISO,
      away: CHECKED_AT_ISO,
      venueOccupancy: CHECKED_AT_ISO,
    });
  });

  test.each([
    ['keeps', EARLIER_CHECK_TIMES, { venueOccupancy: EARLIER_CHECK_TIMES.venueOccupancy }],
    ['never invents', {}, {}],
  ])("%s the home club's Check Time when the result has no occupancy", (_verb, before, kept) => {
    const session = aSession({ checkTimes: before });

    expect(
      applyClashCheckResult(session, { clashes: result().clashes }, CHECKED_AT).checkTimes,
    ).toEqual({ home: CHECKED_AT_ISO, away: CHECKED_AT_ISO, ...kept });
  });

  test('auto-deselects only the named newly added clashing dates', () => {
    const session = aSession({
      proposedDates: [
        aProposedDate({ id: 'pd-clash' }),
        aProposedDate({ id: 'pd-clean' }),
        aProposedDate({ id: 'pd-existing', votable: false }),
      ],
    });

    const updated = applyClashCheckResult(session, result(), CHECKED_AT, ['pd-clash', 'pd-clean']);

    expect(updated.proposedDates).toMatchObject([
      { id: 'pd-clash', votable: false },
      { id: 'pd-clean', votable: true },
      { id: 'pd-existing', votable: false },
    ]);
  });

  test('without auto-deselect ids it only attaches, leaving votable untouched', () => {
    const session = aSession({ proposedDates: [aProposedDate({ id: 'pd-clash' })] });

    const updated = applyClashCheckResult(session, result(), CHECKED_AT);

    expect(updated.proposedDates[0]?.votable).toBe(true);
    expect(updated.proposedDates[0]?.clashes).toEqual({ home: clash, away: [] });
  });

  test('deselects existing dates on every organizer check at or above their venue occupancy limit', () => {
    const session = aSession({
      proposedDates: [
        aProposedDate({ id: 'pd-at-limit', venueOccupancyLimit: 1 }),
        aProposedDate({ id: 'pd-over-limit', venueOccupancyLimit: 2 }),
        aProposedDate({ id: 'pd-below-limit', venueOccupancyLimit: 2 }),
      ],
    });
    const checkResult: ClashCheckResult = {
      clashes: {
        'pd-at-limit': { home: [], away: [] },
        'pd-over-limit': { home: [], away: [] },
        'pd-below-limit': { home: [], away: [] },
      },
      venueOccupancy: {
        'pd-at-limit': { count: 1, matches: clash },
        'pd-over-limit': {
          count: 3,
          matches: [
            ...clash,
            { opponent: 'Bern', start: '2026-09-05T19:00' },
            { opponent: 'Köniz II', start: '2026-09-05T20:00' },
          ],
        },
        'pd-below-limit': { count: 1, matches: clash },
      },
    };

    const updated = applyClashCheckResult(session, checkResult, CHECKED_AT);

    expect(updated.proposedDates).toMatchObject([
      { id: 'pd-at-limit', votable: false },
      { id: 'pd-over-limit', votable: false },
      { id: 'pd-below-limit', votable: true },
    ]);
  });

  test('re-deselects a manually reopened over-limit date but never re-enables below-limit or unchecked dates', () => {
    const session = aSession({
      proposedDates: [
        aProposedDate({ id: 'pd-over-limit', venueOccupancyLimit: 1, votable: false }),
        aProposedDate({ id: 'pd-below-limit', venueOccupancyLimit: 2, votable: false }),
        aProposedDate({ id: 'pd-unchecked', venueOccupancyLimit: 1, votable: true }),
      ],
    });
    const checkResult: ClashCheckResult = {
      clashes: {
        'pd-over-limit': { home: [], away: [] },
        'pd-below-limit': { home: [], away: [] },
        'pd-unchecked': { home: [], away: [] },
      },
      venueOccupancy: {
        'pd-over-limit': { count: 1, matches: clash },
        'pd-below-limit': { count: 1, matches: clash },
      },
    };
    const manuallyReopened: typeof session = {
      ...session,
      proposedDates: session.proposedDates.map((pd) =>
        pd.id === 'pd-over-limit' ? { ...pd, votable: true } : pd,
      ),
    };

    const updated = applyClashCheckResult(manuallyReopened, checkResult, CHECKED_AT);

    expect(updated.proposedDates).toMatchObject([
      { id: 'pd-over-limit', votable: false },
      { id: 'pd-below-limit', votable: false },
      { id: 'pd-unchecked', votable: true },
    ]);
  });

  describe("when the home club's schedule could not be fetched", () => {
    const withoutOccupancy: ClashCheckResult = { clashes: result().clashes };
    const previous = {
      count: 2,
      matches: [...clash, { opponent: 'Bern', start: '2026-09-05T19:00' }],
    };

    test('keeps the previous count while the clash data is replaced', () => {
      const session = aSession({
        proposedDates: [
          aProposedDate({
            id: 'pd-clean',
            clashes: { home: clash, away: clash },
            venueOccupancy: previous,
          }),
        ],
      });

      const [date] = applyClashCheckResult(session, withoutOccupancy, CHECKED_AT).proposedDates;

      expect(date?.venueOccupancy).toEqual(previous);
      expect(date?.clashes).toEqual({ home: [], away: [] });
    });

    test('a kept count at the limit closes no date the Organizer has shown again', () => {
      const session = aSession({
        proposedDates: [
          aProposedDate({
            id: 'pd-clean',
            votable: true,
            venueOccupancyLimit: 2,
            venueOccupancy: previous,
          }),
        ],
      });

      const updated = applyClashCheckResult(session, withoutOccupancy, CHECKED_AT);

      expect(updated.proposedDates).toMatchObject([{ votable: true, venueOccupancy: previous }]);
    });

    test('a date that never had a count stays unchecked and votable', () => {
      const session = aSession({
        proposedDates: [aProposedDate({ id: 'pd-clean', votable: true, venueOccupancyLimit: 1 })],
      });

      const [date] = applyClashCheckResult(session, withoutOccupancy, CHECKED_AT).proposedDates;

      expect(date).not.toHaveProperty('venueOccupancy');
      expect(date?.votable).toBe(true);
    });
  });

  test('the next successful check replaces a kept count', () => {
    const session = aSession({
      proposedDates: [aProposedDate({ id: 'pd-clean', venueOccupancy: { count: 0, matches: [] } })],
    });

    const updated = applyClashCheckResult(session, result(), CHECKED_AT);

    expect(updated.proposedDates[0]?.venueOccupancy).toEqual({ count: 1, matches: clash });
  });
});

describe('keepsVenueOccupancy', () => {
  const counted = aProposedDate({ id: 'pd-1', venueOccupancy: { count: 0, matches: [] } });
  const unchecked = aProposedDate({ id: 'pd-2' });

  test.each([
    ['no fresh occupancy, one date has a count', [unchecked, counted], undefined, true],
    ['no fresh occupancy, no date has a count', [unchecked], undefined, false],
    ['fresh occupancy', [counted], { 'pd-1': { count: 1, matches: [] } }, false],
  ])('%s', (_case, proposedDates, venueOccupancy, expected) => {
    expect(keepsVenueOccupancy(aSession({ proposedDates }), { clashes: {}, venueOccupancy })).toBe(
      expected,
    );
  });
});

describe('withVenueOccupancy', () => {
  const previous = { count: 1, matches: [{ opponent: 'Old Hall Opp', start: '2026-09-05T17:00' }] };
  const fresh = { count: 0, matches: [] };

  test("replaces a counted date's snapshot and keeps an uncounted date's previous one", () => {
    const session = aSession({
      proposedDates: [
        aProposedDate({ id: 'pd-1', venueOccupancy: previous }),
        aProposedDate({ id: 'pd-2', venueOccupancy: previous }),
      ],
    });

    const updated = withVenueOccupancy(session, { 'pd-1': fresh }, CHECKED_AT);

    expect(updated.proposedDates.map((pd) => pd.venueOccupancy)).toEqual([fresh, previous]);
  });

  test("sets only the home club's Check Time", () => {
    const session = aSession({ checkTimes: EARLIER_CHECK_TIMES });

    expect(withVenueOccupancy(session, {}, CHECKED_AT).checkTimes).toEqual({
      ...EARLIER_CHECK_TIMES,
      venueOccupancy: CHECKED_AT_ISO,
    });
  });
});

describe('mergeOwnSideClashes', () => {
  const homeClash = [{ opponent: 'Port', start: '2026-09-05T17:00' }];
  const awayClash = [{ opponent: 'Solothurn', start: '2026-09-05T16:00' }];

  function storedSession(): ReturnType<typeof aSession> {
    return aSession({
      homeTeam: HOME,
      guestTeam: AWAY,
      originalMatchDateTime: originalMatch.start,
      proposedDates: [
        aProposedDate({
          id: 'pd-1',
          dateTimeRange: { start: '2026-09-05T18:00', end: '2026-09-05T18:00' },
          votable: false,
          clashes: { home: [{ opponent: 'Stale', start: '2026-09-05T19:00' }], away: awayClash },
          venueOccupancy: { count: 1, matches: homeClash },
        }),
      ],
    });
  }

  test('replaces only the named side and preserves the other side plus occupancy', () => {
    const updated = mergeOwnSideClashes(
      storedSession(),
      'home',
      [match('05.09.2026', '17:00', HOME, 'Port')],
      CHECKED_AT,
    );

    expect(updated.proposedDates[0]?.clashes).toEqual({ home: homeClash, away: awayClash });
    expect(updated.proposedDates[0]?.venueOccupancy).toEqual({ count: 1, matches: homeClash });
  });

  test('replaces only the away side when named', () => {
    const updated = mergeOwnSideClashes(
      storedSession(),
      'away',
      [match('05.09.2026', '16:00', AWAY, 'Solothurn')],
      CHECKED_AT,
    );

    expect(updated.proposedDates[0]?.clashes).toEqual({
      home: [{ opponent: 'Stale', start: '2026-09-05T19:00' }],
      away: awayClash,
    });
  });

  test.each(TEAMS)("sets only the %s team's Check Time", (side) => {
    const session = { ...storedSession(), checkTimes: EARLIER_CHECK_TIMES };

    expect(mergeOwnSideClashes(session, side, [], CHECKED_AT).checkTimes).toEqual({
      ...EARLIER_CHECK_TIMES,
      [side]: CHECKED_AT_ISO,
    });
  });

  test('never flips votable', () => {
    const updated = mergeOwnSideClashes(
      storedSession(),
      'home',
      [match('05.09.2026', '17:00', HOME, 'Port')],
      CHECKED_AT,
    );

    expect(updated.proposedDates[0]?.votable).toBe(false);
  });

  test('a first merge onto dates with no snapshot yields own-side lines and an absent other side', () => {
    const session = aSession({
      homeTeam: HOME,
      guestTeam: AWAY,
      originalMatchDateTime: originalMatch.start,
      proposedDates: [
        aProposedDate({
          id: 'pd-1',
          dateTimeRange: { start: '2026-09-05T18:00', end: '2026-09-05T18:00' },
        }),
      ],
    });

    const updated = mergeOwnSideClashes(
      session,
      'away',
      [match('05.09.2026', '16:00', AWAY, 'Solothurn')],
      CHECKED_AT,
    );

    expect(updated.proposedDates[0]?.clashes).toStrictEqual({ away: awayClash });
    expect(updated.proposedDates[0]?.venueOccupancy).toBeUndefined();
  });
});
