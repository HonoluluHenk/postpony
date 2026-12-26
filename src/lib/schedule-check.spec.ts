import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Temporal } from '@js-temporal/polyfill';
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';
import {
  aCheckableSession,
  aConfirmedSession,
  aProposedDate,
  aSession,
} from './__test-utils__/builders';
import { httpPageSource } from './click-tt-http-source';
import { clickTTOver, type Match } from './click-tt-scraper';
import { type AppClock, fixedClock } from './clock';
import { ClickTTError, ClickTTTimeoutError, ConfirmedLockError } from './errors';
import { logger } from './logger';
import { type CheckTimes, DEFAULT_CLUB_ID, type Postponement, type Team } from './models';
import {
  canCheckVenueOccupancy,
  clickTtSchedules,
  runScheduleCheck,
  type ScheduleCheckReason,
  type ScheduleSource,
} from './schedule-check';

// The real port, for the cases that serve click-tt pages through a stub of the global `fetch`.
const clickTT = clickTTOver(httpPageSource(10_000));

const HOME_IDENTITY = { championship: 'MTTV 26/27', group: '219397', teamtable: '1732195' };
const AWAY_IDENTITY = { championship: 'MTTV 26/27', group: '219397', teamtable: '1732193' };

const CHECKED_AT = Temporal.Instant.from('2026-12-22T13:05:00Z');
const CHECKED_AT_ISO = '2026-12-22T13:05:00.000Z';
const EARLIER_CHECK_TIMES = {
  home: '2026-12-01T10:00:00.000Z',
  away: '2026-12-02T10:00:00.000Z',
  venueOccupancy: '2026-12-03T10:00:00.000Z',
} satisfies CheckTimes;

const RECHECK = { kind: 'organizer-recheck' } as const satisfies ScheduleCheckReason;
const OPPONENT_RECHECK = { kind: 'opponent-recheck' } as const satisfies ScheduleCheckReason;

function proposed(...proposedDateIds: string[]): ScheduleCheckReason {
  return { kind: 'dates-proposed', proposedDateIds };
}

/** Rules both of the Organizer's reasons share; the proposed date is `pd-1`. */
const BOTH_REASONS: [string, ScheduleCheckReason][] = [
  ['proposed dates', proposed('pd-1')],
  ['re-check', RECHECK],
];

/** What each request to click-tt answers: Matches, or the error it fails with. */
interface Answers {
  home?: Match[] | Error;
  away?: Match[] | Error;
  homeClub?: Match[] | Error;
}

/** A schedule source with fixed answers; `asked` lists what it was asked for. */
function fakeSource(answers: Answers = {}): { source: ScheduleSource; asked: string[] } {
  const asked: string[] = [];
  function answer(name: string, value: Match[] | Error = []): Promise<Match[]> {
    asked.push(name);
    return value instanceof Error ? Promise.reject(value) : Promise.resolve(value);
  }
  return {
    asked,
    source: {
      teamSchedule: ({ championship, group, teamtable }) =>
        answer(
          `team ${championship} ${group} ${teamtable}`,
          teamtable === HOME_IDENTITY.teamtable ? answers.home : answers.away,
        ),
      homeClubMatches: (clubId, { from, to }) =>
        answer(`club ${clubId} ${from}-${to}`, answers.homeClub),
    },
  };
}

function match(date: string, time: string, homeTeam: string, guestTeam: string): Match {
  return { day: 'Sa.', date, time, homeTeam, guestTeam };
}

function hallMatch(time: string, guestTeam: string): Match {
  return { ...match('05.09.2026', time, 'Thun II', guestTeam), venueNumber: 1 };
}

/** A Proposed Date on 5.9.2026, 18:00. */
function aDate(
  overrides: Parameters<typeof aProposedDate>[0] = {},
): Postponement['proposedDates'][0] {
  return aProposedDate({
    id: 'pd-1',
    dateTimeRange: { start: '2026-09-05T18:00', end: '2026-09-05T18:00' },
    ...overrides,
  });
}

/** A checkable Postponement in Voting, between the teams of the Matches below. */
function checkable(overrides: Parameters<typeof aSession>[0] = {}): Postponement {
  return aCheckableSession({
    status: 'Voting',
    homeTeam: 'Thun',
    guestTeam: 'Ostermundigen',
    proposedDates: [aDate()],
    ...overrides,
  });
}

const HOME_MATCH = match('05.09.2026', '17:00', 'Thun', 'Port');
const HOME_CLASH = { opponent: 'Port', start: '2026-09-05T17:00' };
const AWAY_MATCH = match('05.09.2026', '19:00', 'Solothurn', 'Ostermundigen');
const AWAY_CLASH = { opponent: 'Solothurn', start: '2026-09-05T19:00' };

/** Why the home club's schedule is missing while both teams' schedules arrive. */
const MISSING: [string, Parameters<typeof aSession>[0], () => Answers][] = [
  ['failed fetch', {}, (): Answers => ({ homeClub: new ClickTTError('click-tt is down') })],
  ['unknown home club', { clubId: DEFAULT_CLUB_ID }, (): Answers => ({})],
  [
    'unknown season',
    { homeTeamIdentity: { ...HOME_IDENTITY, championship: 'Sommerliga' } },
    (): Answers => ({}),
  ],
];

let clock: AppClock;

beforeEach(() => {
  clock = fixedClock(CHECKED_AT);
});

/** Catches the lines a failed fetch logs, so they do not clutter the test output. */
function silenceLogger(): { warn: MockInstance<typeof logger.warn> } {
  vi.spyOn(logger, 'error').mockImplementation(() => undefined);
  return { warn: vi.spyOn(logger, 'warn').mockImplementation(() => undefined) };
}

function fixture(name: string): string {
  return readFileSync(join(__dirname, '__fixtures__', name), 'utf-8');
}

/** A page with status 200 that is not click-tt's (bot protection). */
const ACCESS_DENIED = '<html><body>Access denied</body></html>';

/** click-tt answers every request with status 200 and the page `pageFor` returns. */
function stubClickTtPages(pageFor: (url: string) => string): void {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => Promise.resolve(new Response(pageFor(url)))),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('runScheduleCheck', () => {
  describe.each(BOTH_REASONS)('%s: every source answers', (_reason, reason) => {
    it("attaches both teams' Clashes and the Venue Occupancy to every Proposed Date", async () => {
      const session = checkable({
        proposedDates: [
          aDate({ clashes: { home: [], away: [HOME_CLASH] } }),
          aDate({
            id: 'pd-2',
            dateTimeRange: { start: '2026-09-12T18:00', end: '2026-09-12T18:00' },
            venueOccupancy: { count: 1, matches: [HOME_CLASH] },
          }),
        ],
      });
      const { source } = fakeSource({
        home: [HOME_MATCH],
        away: [AWAY_MATCH],
        homeClub: [hallMatch('19:30', 'Bern')],
      });

      const checked = await runScheduleCheck(session, reason, clock, source);

      expect(checked.report).toEqual({ fetched: true, notice: undefined });
      expect(checked.session.proposedDates).toMatchObject([
        {
          id: 'pd-1',
          clashes: { home: [HOME_CLASH], away: [AWAY_CLASH] },
          venueOccupancy: {
            count: 1,
            matches: [{ homeTeam: 'Thun II', opponent: 'Bern', start: '2026-09-05T19:30' }],
          },
        },
        { id: 'pd-2', clashes: { home: [], away: [] }, venueOccupancy: { count: 0, matches: [] } },
      ]);
    });

    it('sets the Check Time of all three sources to the one moment after the fetches', async () => {
      const events: string[] = [];
      const answered = (): Promise<Match[]> =>
        Promise.resolve([]).finally(() => {
          events.push('answer');
        });
      const recordingClock: AppClock = {
        ...clock,
        now: () => {
          events.push('clock');
          return CHECKED_AT;
        },
      };

      const checked = await runScheduleCheck(
        checkable({ checkTimes: EARLIER_CHECK_TIMES }),
        reason,
        recordingClock,
        { teamSchedule: answered, homeClubMatches: answered },
      );

      expect(checked.session.checkTimes).toEqual({
        home: CHECKED_AT_ISO,
        away: CHECKED_AT_ISO,
        venueOccupancy: CHECKED_AT_ISO,
      });
      expect(events).toEqual(['answer', 'answer', 'answer', 'clock']);
    });

    it("asks for both teams' schedules and the home club's season at the same time, once each", async () => {
      const { source, asked } = fakeSource();
      const allAsked = [
        'team MTTV 26/27 219397 1732195',
        'team MTTV 26/27 219397 1732193',
        'club 33282 01.07.2026-30.06.2027',
      ];

      const running = runScheduleCheck(checkable(), reason, clock, source);

      // No answer has arrived yet: none of the requests waited for another one.
      expect(asked).toEqual(allAsked);
      await running;
      expect(asked).toEqual(allAsked);
    });

    it('leaves the postponed Match itself out of Clashes and Venue Occupancy', async () => {
      const original = { ...match('02.09.2026', '16:00', 'Thun', 'Ostermundigen'), venueNumber: 1 };
      const session = checkable({
        proposedDates: [
          aDate({ dateTimeRange: { start: '2026-09-02T18:00', end: '2026-09-02T18:00' } }),
        ],
      });
      const { source } = fakeSource({ home: [original], away: [original], homeClub: [original] });

      const checked = await runScheduleCheck(session, reason, clock, source);

      expect(checked.session.proposedDates).toMatchObject([
        { votable: true, clashes: { home: [], away: [] }, venueOccupancy: { count: 0 } },
      ]);
    });

    it('closes a date whose fetched count is at or above its Venue Occupancy Limit, even one shown again', async () => {
      const session = checkable({
        proposedDates: [
          aDate({ id: 'pd-at-limit', venueOccupancyLimit: 2 }),
          aDate({ id: 'pd-over-limit', venueOccupancyLimit: 1 }),
          aDate({ id: 'pd-below-limit', venueOccupancyLimit: 3 }),
          aDate({ id: 'pd-no-limit' }),
        ],
      });
      const { source } = fakeSource({
        homeClub: [hallMatch('18:00', 'Bern'), hallMatch('19:30', 'Port')],
      });

      const checked = await runScheduleCheck(session, reason, clock, source);

      expect(checked.session.proposedDates).toMatchObject([
        { id: 'pd-at-limit', votable: false },
        { id: 'pd-over-limit', votable: false },
        { id: 'pd-below-limit', votable: true },
        { id: 'pd-no-limit', votable: true },
      ]);
    });

    it('never reopens a closed date, whatever the check finds', async () => {
      const session = checkable({
        proposedDates: [aDate({ votable: false, venueOccupancyLimit: 1 })],
      });

      const checked = await runScheduleCheck(session, reason, clock, fakeSource().source);

      expect(checked.session.proposedDates).toMatchObject([
        { votable: false, clashes: { home: [], away: [] }, venueOccupancy: { count: 0 } },
      ]);
    });
  });

  describe('a Clash', () => {
    let session: Postponement;

    beforeEach(() => {
      session = checkable({
        proposedDates: [
          aDate({ id: 'pd-earlier' }),
          aDate({ id: 'pd-new' }),
          aDate({
            id: 'pd-new-clear',
            dateTimeRange: { start: '2026-09-12T18:00', end: '2026-09-12T18:00' },
          }),
        ],
      });
    });

    it.each([
      ["the home team's", { home: [HOME_MATCH] }],
      ["the away team's", { away: [AWAY_MATCH] }],
    ])('closes only the proposed dates that clash (%s)', async (_team, answers) => {
      const checked = await runScheduleCheck(
        session,
        proposed('pd-new', 'pd-new-clear'),
        clock,
        fakeSource(answers).source,
      );

      expect(checked.session.proposedDates).toMatchObject([
        { id: 'pd-earlier', votable: true },
        { id: 'pd-new', votable: false },
        { id: 'pd-new-clear', votable: true },
      ]);
    });

    it('closes no date on a re-check', async () => {
      const { source } = fakeSource({ home: [HOME_MATCH] });

      const checked = await runScheduleCheck(session, RECHECK, clock, source);

      expect(checked.session.proposedDates.map((pd) => pd.votable)).toEqual([true, true, true]);
      expect(checked.session.proposedDates[0]?.clashes).toEqual({ home: [HOME_CLASH], away: [] });
    });
  });

  describe('a team schedule that cannot be fetched', () => {
    const FAILURES: [string, () => Answers][] = [
      [
        'the home team, click-tt error',
        (): Answers => ({ home: new ClickTTError('click-tt is down') }),
      ],
      [
        'the away team, timeout',
        (): Answers => ({ away: new ClickTTTimeoutError('https://www.click-tt.ch/x', 1) }),
      ],
      ['not a Scrape Failure', (): Answers => ({ home: new Error('unexpected markup') })],
    ];
    let withClashes: Postponement['proposedDates'];

    beforeEach(() => {
      withClashes = [aDate({ id: 'pd-0', clashes: { home: [], away: [] } }), aDate()];
    });

    it.each(FAILURES)(
      'proposed dates: unchanged, "check-failed" even over earlier results (%s)',
      async (_case, answersOf) => {
        silenceLogger();
        const session = checkable({ proposedDates: withClashes });

        const checked = await runScheduleCheck(
          session,
          proposed('pd-1'),
          clock,
          fakeSource(answersOf()).source,
        );

        expect(checked.session).toBe(session);
        expect(checked.report).toEqual({ fetched: false, notice: 'check-failed' });
      },
    );

    it.each(FAILURES)(
      're-check: unchanged, the notice tells whether there are earlier results (%s)',
      async (_case, answersOf) => {
        silenceLogger();
        const { source } = fakeSource(answersOf());
        const checkedBefore = checkable({ proposedDates: withClashes });
        const neverChecked = checkable();

        const again = await runScheduleCheck(checkedBefore, RECHECK, clock, source);
        const first = await runScheduleCheck(neverChecked, RECHECK, clock, source);

        expect(again.session).toBe(checkedBefore);
        expect(again.report).toEqual({ fetched: false, notice: 'refresh-failed' });
        expect(first.session).toBe(neverChecked);
        expect(first.report).toEqual({ fetched: false, notice: 'check-failed' });
      },
    );

    it('an unreadable team page with status 200 fails the check: stored results and Check Times stay', async () => {
      const { warn } = silenceLogger();
      stubClickTtPages((url) =>
        url.includes(`teamtable=${HOME_IDENTITY.teamtable}`)
          ? ACCESS_DENIED
          : fixture(url.includes('clubMeetings') ? 'club-meetings.html' : 'team.html'),
      );
      const session = checkable({
        proposedDates: [
          aDate({
            clashes: { home: [HOME_CLASH], away: [AWAY_CLASH] },
            venueOccupancy: { count: 2, matches: [] },
          }),
        ],
        checkTimes: EARLIER_CHECK_TIMES,
      });

      const checked = await runScheduleCheck(session, RECHECK, clock, clickTtSchedules(clickTT));

      expect(checked.session).toBe(session);
      expect(checked.report).toEqual({ fetched: false, notice: 'refresh-failed' });
      expect(warn).toHaveBeenCalledOnce();
    });

    it('an unreadable club page with status 200 keeps the Venue Occupancy and its Check Time', async () => {
      silenceLogger();
      stubClickTtPages((url) =>
        url.includes('clubMeetings') ? ACCESS_DENIED : fixture('team.html'),
      );
      const session = checkable({
        proposedDates: [
          aDate({ clashes: { home: [], away: [] }, venueOccupancy: { count: 2, matches: [] } }),
        ],
        checkTimes: EARLIER_CHECK_TIMES,
      });

      const checked = await runScheduleCheck(session, RECHECK, clock, clickTtSchedules(clickTT));

      expect(checked.report).toMatchObject({ fetched: true, notice: 'occupancy-kept' });
      expect(checked.session).toMatchObject({
        proposedDates: [{ venueOccupancy: { count: 2, matches: [] } }],
        checkTimes: {
          home: CHECKED_AT_ISO,
          away: CHECKED_AT_ISO,
          venueOccupancy: EARLIER_CHECK_TIMES.venueOccupancy,
        },
      });
    });

    it('is logged with what the check was asked for', async () => {
      const { warn } = silenceLogger();
      const { source } = fakeSource({ away: new ClickTTError('click-tt is down') });

      await runScheduleCheck(checkable(), RECHECK, clock, source);

      expect(warn.mock.calls).toEqual([
        [
          {
            sessionId: 'test-session',
            clubId: '33282',
            proposedDates: ['2026-09-05T18:00'],
            home: HOME_IDENTITY,
            guest: AWAY_IDENTITY,
            error: 'click-tt is down',
            cause: undefined,
          },
          'Clash check failed',
        ],
      ]);
    });
  });

  describe('a Match without team identities', () => {
    const CASES: [string, Parameters<typeof aSession>[0]][] = [
      ['neither team', {}],
      ['only the home team', { homeTeamIdentity: HOME_IDENTITY }],
      ['only the away team', { guestTeamIdentity: AWAY_IDENTITY }],
    ];

    it.each(CASES)(
      'asks for nothing and stays unchanged (identity of %s)',
      async (_case, identities) => {
        const { source, asked } = fakeSource();
        const session = aSession({ proposedDates: [aDate()], ...identities });

        const added = await runScheduleCheck(session, proposed('pd-1'), clock, source);
        const again = await runScheduleCheck(session, RECHECK, clock, source);

        expect(asked).toEqual([]);
        expect(added.session).toBe(session);
        expect(added.report).toEqual({ fetched: false, notice: undefined });
        expect(again.session).toBe(session);
        expect(again.report).toEqual({ fetched: false, notice: 'check-failed' });
      },
    );

    it('a re-check over earlier results says that they are shown', async () => {
      const session = aSession({ proposedDates: [aDate({ clashes: { home: [], away: [] } })] });

      const checked = await runScheduleCheck(session, RECHECK, clock, fakeSource().source);

      expect(checked.session).toBe(session);
      expect(checked.report).toEqual({ fetched: false, notice: 'refresh-failed' });
    });
  });

  describe.each(BOTH_REASONS)("%s: only the home club's schedule is missing", (_reason, reason) => {
    const kept = { count: 2, matches: [HOME_CLASH, AWAY_CLASH] };

    it.each(MISSING)(
      'keeps the counts and their Check Time, attaches the Clashes and says so (%s)',
      async (_case, overrides, answersOf) => {
        silenceLogger();
        const answers = answersOf();
        const session = checkable({
          checkTimes: EARLIER_CHECK_TIMES,
          proposedDates: [
            aDate({ id: 'pd-counted', venueOccupancy: kept }),
            aDate({ id: 'pd-uncounted' }),
          ],
          ...overrides,
        });
        const { source } = fakeSource({ away: [AWAY_MATCH], ...answers });

        const checked = await runScheduleCheck(session, reason, clock, source);

        expect(checked.report).toEqual({ fetched: true, notice: 'occupancy-kept' });
        expect(checked.session.checkTimes).toEqual({
          home: CHECKED_AT_ISO,
          away: CHECKED_AT_ISO,
          venueOccupancy: EARLIER_CHECK_TIMES.venueOccupancy,
        });
        expect(checked.session.proposedDates).toMatchObject([
          { venueOccupancy: kept, clashes: { home: [], away: [AWAY_CLASH] } },
          { clashes: { home: [], away: [AWAY_CLASH] } },
        ]);
        expect(checked.session.proposedDates[1]).not.toHaveProperty('venueOccupancy');
      },
    );

    it.each(MISSING)(
      'has no notice and invents no Check Time without an earlier count (%s)',
      async (_case, overrides, answersOf) => {
        silenceLogger();
        const answers = answersOf();
        const { source, asked } = fakeSource(answers);

        const checked = await runScheduleCheck(checkable(overrides), reason, clock, source);

        expect(checked.report).toEqual({ fetched: true, notice: undefined });
        expect(checked.session.checkTimes).toEqual({
          home: CHECKED_AT_ISO,
          away: CHECKED_AT_ISO,
        });
        expect(asked.filter((request) => request.startsWith('club'))).toHaveLength(
          answers.homeClub === undefined ? 0 : 1,
        );
      },
    );

    it('a kept count at its limit closes no date', async () => {
      silenceLogger();
      const session = checkable({
        proposedDates: [aDate({ venueOccupancyLimit: 2, venueOccupancy: kept })],
      });
      const { source } = fakeSource({ homeClub: new Error('unexpected markup') });

      const checked = await runScheduleCheck(session, reason, clock, source);

      expect(checked.session.proposedDates).toMatchObject([{ votable: true }]);
    });
  });

  it("logs a failed fetch of the home club's schedule with what the check was asked for", async () => {
    const { warn } = silenceLogger();
    const { source } = fakeSource({ homeClub: new ClickTTError('click-tt is down') });

    await runScheduleCheck(checkable(), RECHECK, clock, source);

    expect(warn.mock.calls).toEqual([
      [
        {
          sessionId: 'test-session',
          clubId: '33282',
          proposedDates: ['2026-09-05T18:00'],
          home: HOME_IDENTITY,
          error: 'click-tt is down',
          cause: undefined,
        },
        'Venue occupancy scrape failed',
      ],
    ]);
  });

  it.each([...BOTH_REASONS, ['opponent re-check', OPPONENT_RECHECK] as const])(
    'refuses a Confirmed Postponement before it asks for anything (%s)',
    async (_reason, reason) => {
      const { source, asked } = fakeSource();
      const session = aConfirmedSession({
        homeTeamIdentity: HOME_IDENTITY,
        guestTeamIdentity: AWAY_IDENTITY,
      });

      await expect(runScheduleCheck(session, reason, clock, source)).rejects.toBeInstanceOf(
        ConfirmedLockError,
      );

      expect(asked).toEqual([]);
    },
  );
});

describe("runScheduleCheck: the Opponent Captain's re-check", () => {
  const STALE_CLASH = { opponent: 'Stale', start: '2026-09-05T18:30' };
  const KEPT_COUNT = { count: 2, matches: [HOME_CLASH, AWAY_CLASH] };
  const TEAM_REQUEST = {
    home: 'team MTTV 26/27 219397 1732195',
    away: 'team MTTV 26/27 219397 1732193',
  } satisfies Record<Team, string>;
  const CLUB_REQUEST = 'club 33282 01.07.2026-30.06.2027';

  /** A checkable Postponement whose Opponent Captain is on the given side. */
  function opponentOn(side: Team, overrides: Parameters<typeof aSession>[0] = {}): Postponement {
    return checkable({ organizerTeam: side === 'home' ? 'away' : 'home', ...overrides });
  }

  describe.each([
    {
      side: 'home',
      other: 'away',
      ownMatch: HOME_MATCH,
      fresh: HOME_CLASH,
      identity: HOME_IDENTITY,
      ownIdentityOnly: { homeTeamIdentity: HOME_IDENTITY },
      otherIdentityOnly: { guestTeamIdentity: AWAY_IDENTITY },
    },
    {
      side: 'away',
      other: 'home',
      ownMatch: AWAY_MATCH,
      fresh: AWAY_CLASH,
      identity: AWAY_IDENTITY,
      ownIdentityOnly: { guestTeamIdentity: AWAY_IDENTITY },
      otherIdentityOnly: { homeTeamIdentity: HOME_IDENTITY },
    },
  ] as const)(
    'on the $side side',
    ({ side, other, ownMatch, fresh, identity, ownIdentityOnly, otherIdentityOnly }) => {
      it("replaces the own team's Clashes, keeps the other team's and changes no votable switch", async () => {
        const stale = { home: [STALE_CLASH], away: [STALE_CLASH] };
        const session = opponentOn(side, {
          proposedDates: [
            aDate({ id: 'pd-open', clashes: stale }),
            aDate({ id: 'pd-closed', votable: false, clashes: stale }),
          ],
        });
        const { source } = fakeSource({ [side]: [ownMatch] });

        const checked = await runScheduleCheck(session, OPPONENT_RECHECK, clock, source);

        expect(checked.report).toEqual({ fetched: true, notice: undefined });
        const clashes = { [side]: [fresh], [other]: [STALE_CLASH] };
        expect(checked.session.proposedDates).toMatchObject([
          { id: 'pd-open', votable: true, clashes },
          { id: 'pd-closed', votable: false, clashes },
        ]);
      });

      it('leaves a never checked other team unchecked, not clear', async () => {
        const { source } = fakeSource({ [side]: [ownMatch] });

        const checked = await runScheduleCheck(opponentOn(side), OPPONENT_RECHECK, clock, source);

        expect(checked.session.proposedDates[0]?.clashes).toStrictEqual({ [side]: [fresh] });
      });

      it('leaves the postponed Match itself out of the Clashes', async () => {
        const original = match('02.09.2026', '16:00', 'Thun', 'Ostermundigen');
        const session = opponentOn(side, {
          proposedDates: [
            aDate({ dateTimeRange: { start: '2026-09-02T18:00', end: '2026-09-02T18:00' } }),
          ],
        });
        const { source } = fakeSource({ [side]: [original] });

        const checked = await runScheduleCheck(session, OPPONENT_RECHECK, clock, source);

        expect(checked.session.proposedDates[0]?.clashes).toStrictEqual({ [side]: [] });
      });

      it.each([
        ['click-tt error', (): Error => new ClickTTError('click-tt is down')],
        ['timeout', (): Error => new ClickTTTimeoutError('https://www.click-tt.ch/x', 1)],
        ['not a Scrape Failure', (): Error => new Error('unexpected markup')],
      ])(
        'a failed team fetch asks for nothing more, changes nothing and tells whether there are earlier results (%s)',
        async (_case, errorOf) => {
          silenceLogger();
          const { source, asked } = fakeSource({ [side]: errorOf() });
          const checkedBefore = opponentOn(side, {
            proposedDates: [aDate({ id: 'pd-0', clashes: { [other]: [] } }), aDate()],
          });
          const neverChecked = opponentOn(side);

          const again = await runScheduleCheck(checkedBefore, OPPONENT_RECHECK, clock, source);
          const first = await runScheduleCheck(neverChecked, OPPONENT_RECHECK, clock, source);

          expect(again.session).toBe(checkedBefore);
          expect(again.report).toEqual({ fetched: false, notice: 'refresh-failed' });
          expect(first.session).toBe(neverChecked);
          expect(first.report).toEqual({ fetched: false, notice: 'check-failed' });
          expect(asked).toEqual([TEAM_REQUEST[side], TEAM_REQUEST[side]]);
        },
      );

      it('logs a failed team fetch with what the check was asked for', async () => {
        const { warn } = silenceLogger();
        const { source } = fakeSource({ [side]: new ClickTTError('click-tt is down') });

        await runScheduleCheck(opponentOn(side), OPPONENT_RECHECK, clock, source);

        expect(warn.mock.calls).toEqual([
          [
            {
              sessionId: 'test-session',
              clubId: '33282',
              proposedDates: ['2026-09-05T18:00'],
              side,
              identity,
              error: 'click-tt is down',
              cause: undefined,
            },
            'Own-side re-check failed',
          ],
        ]);
      });

      it('without an own team identity asks for nothing and answers like a failed fetch', async () => {
        const { source, asked } = fakeSource();
        const organizerTeam = other;
        const neverChecked = aSession({
          organizerTeam,
          proposedDates: [aDate()],
          ...otherIdentityOnly,
        });
        const checkedBefore = aSession({
          organizerTeam,
          proposedDates: [aDate({ clashes: { home: [], away: [] } })],
          ...otherIdentityOnly,
        });

        const first = await runScheduleCheck(neverChecked, OPPONENT_RECHECK, clock, source);
        const again = await runScheduleCheck(checkedBefore, OPPONENT_RECHECK, clock, source);

        expect(asked).toEqual([]);
        expect(first.session).toBe(neverChecked);
        expect(first.report).toEqual({ fetched: false, notice: 'check-failed' });
        expect(again.session).toBe(checkedBefore);
        expect(again.report).toEqual({ fetched: false, notice: 'refresh-failed' });
      });

      it('needs no identity of the other team', async () => {
        const session = aSession({
          organizerTeam: other,
          homeTeam: 'Thun',
          guestTeam: 'Ostermundigen',
          proposedDates: [aDate()],
          ...ownIdentityOnly,
        });

        const checked = await runScheduleCheck(
          session,
          OPPONENT_RECHECK,
          clock,
          fakeSource({ [side]: [ownMatch] }).source,
        );

        expect(checked.report).toEqual({ fetched: true, notice: undefined });
        expect(checked.session.proposedDates[0]?.clashes).toStrictEqual({ [side]: [fresh] });
      });
    },
  );

  describe('Venue Occupancy on the home side', () => {
    it("asks for the home club's schedule only after the team's arrived, and reads the clock last", async () => {
      const events: string[] = [];
      function answered(name: string): Promise<Match[]> {
        events.push(`${name} asked`);
        return Promise.resolve([]).finally(() => {
          events.push(`${name} arrived`);
        });
      }
      const recordingClock: AppClock = {
        ...clock,
        now: () => {
          events.push('clock');
          return CHECKED_AT;
        },
      };

      const checked = await runScheduleCheck(
        opponentOn('home', { checkTimes: EARLIER_CHECK_TIMES }),
        OPPONENT_RECHECK,
        recordingClock,
        { teamSchedule: () => answered('team'), homeClubMatches: () => answered('club') },
      );

      expect(events).toEqual(['team asked', 'team arrived', 'club asked', 'club arrived', 'clock']);
      expect(checked.session.checkTimes).toEqual({
        home: CHECKED_AT_ISO,
        away: EARLIER_CHECK_TIMES.away,
        venueOccupancy: CHECKED_AT_ISO,
      });
    });

    it('replaces the counts and changes no votable switch, not even at a Venue Occupancy Limit', async () => {
      const original = { ...match('05.09.2026', '18:00', 'Thun', 'Ostermundigen'), venueNumber: 1 };
      const session = opponentOn('home', {
        originalMatchDateTime: '2026-09-05T18:00',
        proposedDates: [
          aDate({ id: 'pd-at-limit', venueOccupancyLimit: 1, venueOccupancy: KEPT_COUNT }),
          aDate({ id: 'pd-closed', votable: false, venueOccupancyLimit: 2 }),
        ],
      });
      const { source, asked } = fakeSource({ homeClub: [original, hallMatch('19:30', 'Bern')] });

      const checked = await runScheduleCheck(session, OPPONENT_RECHECK, clock, source);

      expect(asked).toEqual([TEAM_REQUEST.home, CLUB_REQUEST]);
      const venueOccupancy = {
        count: 1,
        matches: [{ homeTeam: 'Thun II', opponent: 'Bern', start: '2026-09-05T19:30' }],
      };
      expect(checked.session.proposedDates).toMatchObject([
        { id: 'pd-at-limit', votable: true, venueOccupancy },
        { id: 'pd-closed', votable: false, venueOccupancy },
      ]);
    });

    it.each(MISSING)(
      "keeps the counts and their Check Time without a notice when the home club's schedule is missing (%s)",
      async (_case, overrides, answersOf) => {
        silenceLogger();
        const answers = answersOf();
        const session = opponentOn('home', {
          checkTimes: EARLIER_CHECK_TIMES,
          proposedDates: [
            aDate({ id: 'pd-counted', venueOccupancy: KEPT_COUNT }),
            aDate({ id: 'pd-uncounted' }),
          ],
          ...overrides,
        });
        const { source, asked } = fakeSource({ home: [HOME_MATCH], ...answers });

        const checked = await runScheduleCheck(session, OPPONENT_RECHECK, clock, source);

        expect(checked.report).toEqual({ fetched: true, notice: undefined });
        expect(checked.session.checkTimes).toEqual({
          ...EARLIER_CHECK_TIMES,
          home: CHECKED_AT_ISO,
        });
        expect(checked.session.proposedDates).toMatchObject([
          { clashes: { home: [HOME_CLASH] }, venueOccupancy: KEPT_COUNT },
          { clashes: { home: [HOME_CLASH] } },
        ]);
        expect(checked.session.proposedDates[1]).not.toHaveProperty('venueOccupancy');
        expect(asked.filter((request) => request.startsWith('club'))).toHaveLength(
          answers.homeClub === undefined ? 0 : 1,
        );
      },
    );

    it("logs a failed fetch of the home club's schedule with what the check was asked for", async () => {
      const { warn } = silenceLogger();
      const { source } = fakeSource({ homeClub: new ClickTTError('click-tt is down') });

      await runScheduleCheck(opponentOn('home'), OPPONENT_RECHECK, clock, source);

      expect(warn.mock.calls).toEqual([
        [
          {
            sessionId: 'test-session',
            clubId: '33282',
            proposedDates: ['2026-09-05T18:00'],
            home: HOME_IDENTITY,
            error: 'click-tt is down',
            cause: undefined,
          },
          'Venue occupancy scrape failed',
        ],
      ]);
    });
  });

  it('on the away side asks only for the team and leaves Venue Occupancy and its Check Time alone', async () => {
    const session = opponentOn('away', {
      checkTimes: EARLIER_CHECK_TIMES,
      proposedDates: [aDate({ venueOccupancyLimit: 2, venueOccupancy: KEPT_COUNT })],
    });
    const { source, asked } = fakeSource({ homeClub: [hallMatch('19:30', 'Bern')] });

    const checked = await runScheduleCheck(session, OPPONENT_RECHECK, clock, source);

    expect(asked).toEqual([TEAM_REQUEST.away]);
    expect(checked.session.checkTimes).toEqual({ ...EARLIER_CHECK_TIMES, away: CHECKED_AT_ISO });
    expect(checked.session.proposedDates).toMatchObject([
      { votable: true, venueOccupancy: KEPT_COUNT },
    ]);
  });
});

describe('canCheckVenueOccupancy', () => {
  it('holds for a known home club in a championship with a season', () => {
    expect(canCheckVenueOccupancy(aCheckableSession())).toBe(true);
  });

  it.each([
    ['the home club is unknown', { clubId: DEFAULT_CLUB_ID, homeTeamIdentity: HOME_IDENTITY }],
    [
      'the championship names no season',
      { clubId: '33282', homeTeamIdentity: { ...HOME_IDENTITY, championship: 'Sommerliga' } },
    ],
    ['the home team has no identity', { clubId: '33282' }],
  ])('does not hold when %s', (_case, overrides) => {
    expect(canCheckVenueOccupancy(aSession(overrides))).toBe(false);
  });
});
