import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { App } from '../../../app';
import { aPlayer, aProposedDate, aSession, aVote } from '../../../lib/__test-utils__/builders';
import { Temporal } from '@js-temporal/polyfill';
import type { AppClock } from '../../../lib/clock';
import { zurichClockAt } from '../../../lib/__test-utils__/clock';
import {
  createApp as createMockApp,
  type MockOptions,
} from '../../../lib/__test-utils__/create-app';
import { fetchClubMeetings, fetchMatches } from '../../../lib/click-tt-scraper';
import { hashPassword } from '../../../lib/crypto-utils';
import { AppError, ClickTTError, ClickTTTimeoutError } from '../../../lib/errors';
import type { Player, Postponement } from '../../../lib/models';
import { generateProposedDates } from '../../../lib/proposed-dates-generator';
import { handleConfirmDatePost } from './confirm-date-post';
import { handleEditGet } from './edit-id-get';
import { handleEditPlayersPost } from './players-post';
import { handleProposedDateDeletePost } from './proposed-date-delete-post';
import { handleProposedDateVisibilityPost } from './proposed-date-visibility-post';
import { handleEditProposedDatesPost } from './proposed-dates-post';
import { handleRefreshClashesPost } from './refresh-clashes-post';
import { addFormDefaults, renderEditPartials } from './render-edit-partials';
import { handleReopenPost } from './reopen-post';
import { buildTeamVotesView } from './team-votes-view';

vi.mock('../../../lib/click-tt-scraper', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../lib/click-tt-scraper')>();
  return {
    ...actual,
    fetchMatches: vi.fn(),
    fetchClubMeetings: vi.fn(),
  };
});

const mockFetchMatches = vi.mocked(fetchMatches);
const mockFetchClubMeetings = vi.mocked(fetchClubMeetings);

const FIXED_TODAY_ISO = '2026-08-25T08:00';
let clock: AppClock = zurichClockAt(FIXED_TODAY_ISO);

/** The spec's apps read `clock`: FIXED_TODAY_ISO unless a test pins another day. */
function createApp(options: MockOptions = {}): App {
  return createMockApp({ clock, ...options });
}
// en-US date tokens the generator's From/To fields submit for the fixed "today"
// (2026-08-25) and the default windows: anchor+4w and today+4w respectively.
const FROM_TOKEN = '08/25/2026';
const TO_TOKEN_ANCHOR = '09/30/2026';
const TO_TOKEN_TODAY = '09/22/2026';

const ORGANIZER_PASSWORD = 'organizer-pw';
// ponytail: one precomputed hash shared by every seeded session, so the
// organizer-captain guard can be satisfied without a PBKDF2 derivation per test.
const organizerPasswordHash = await hashPassword(ORGANIZER_PASSWORD);

// A Postponement with Proposed Dates is never a Draft (the first date moves it to Voting).
function seedSession(overrides: Parameters<typeof aSession>[0] = {}): Postponement {
  const status = (overrides.proposedDates?.length ?? 0) > 0 ? 'Voting' : 'Draft';
  return aSession({ organizerCaptainPasswordHash: organizerPasswordHash, status, ...overrides });
}

function editApp(options: MockOptions = {}): App {
  return createApp({
    ...options,
    queries: { ...options.queries, organizerPassword: ORGANIZER_PASSWORD },
  });
}

async function expectConfirmedDateCreationRejected(body: Record<string, unknown>): Promise<void> {
  const confirmedDate = aProposedDate({ id: 'confirmed-date' });
  const session = seedSession({
    status: 'Confirmed',
    confirmedProposedDateId: confirmedDate.id,
    originalMatchDateTime: '2026-09-02T16:00',
    proposedDates: [confirmedDate],
  });
  const app = editApp({
    params: { id: session.id },
    headers: { 'HX-Request': 'true' },
    body,
  });
  await app.store.create(session);
  const saveSpy = vi.spyOn(app.store, 'save');

  await expect(handleEditProposedDatesPost(app)).rejects.toMatchObject({
    status: 409,
    message: 'Reopen the postponement to add proposed dates.',
  });

  expect((await app.store.get(session.id))?.session).toEqual(session);
  expect(saveSpy).not.toHaveBeenCalled();
}

const CHECK_FAILED_ALERT =
  'role="alert">Schedule check failed. Try again with &quot;Refresh schedule check&quot;.</p>';

/** Any Venue Occupancy text of a date row. */
const VENUE_OCCUPANCY_SHOWN = /Venue occupancy not checked|Venue limit reached/;

// A stale tab or a hand-made request must not change a Confirmed Postponement.
async function expectConfirmedChangeRejected(
  handler: (app: App) => Promise<Response>,
  options: Pick<MockOptions, 'body' | 'queries' | 'locale'>,
  {
    players = [],
    message = 'Reopen the postponement to change proposed dates or players.',
  }: { players?: Player[]; message?: string } = {},
): Promise<void> {
  const confirmedDate = aProposedDate({ id: 'confirmed-date', votable: true, accepted: true });
  const session = seedSession({
    status: 'Confirmed',
    confirmedProposedDateId: confirmedDate.id,
    proposedDates: [confirmedDate, aProposedDate({ id: 'other-date' })],
    players,
  });
  const app = editApp({
    params: { id: session.id },
    headers: { 'HX-Request': 'true' },
    ...options,
  });
  await app.store.create(session);
  const saveSpy = vi.spyOn(app.store, 'save');

  await expect(handler(app)).rejects.toMatchObject({
    status: 409,
    message,
  });

  expect(saveSpy).not.toHaveBeenCalled();
}

async function expectForbidden(promise: Promise<Response>): Promise<void> {
  const error = await promise.catch((e: unknown) => e);
  expect(error).toBeInstanceOf(AppError);
  expect((error as AppError).status).toBe(403);
  expect((error as AppError).message).toBe('Invalid organizer password.');
}

describe('edit handlers', () => {
  beforeEach(() => {
    clock = zurichClockAt(FIXED_TODAY_ISO);
    mockFetchMatches.mockReset();
    mockFetchClubMeetings.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('handleEditPlayersPost', () => {
    test('adds a player to a session that has none', async () => {
      const session = seedSession();
      const app = editApp({ params: { id: session.id }, body: { playerName: 'Alice' } });
      await app.store.create(session);

      await handleEditPlayersPost(app);

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.players).toHaveLength(1);
      expect(stored?.players[0]?.name).toBe('Alice');
      expect(stored?.players[0]?.teamId).toBe('home');
    });

    test('appends to the existing players', async () => {
      const session = seedSession({ players: [aPlayer()] });
      const app = editApp({ params: { id: session.id }, body: { playerName: 'Bob' } });
      await app.store.create(session);

      await handleEditPlayersPost(app);

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.players.map((p) => p.name)).toEqual(['Test Player', 'Bob']);
      expect(stored?.players[1]?.name).toBe('Bob');
    });

    test('answers a plain request without a name with the full page and the error', async () => {
      const session = seedSession({ status: 'Voting' });
      const app = editApp({ params: { id: session.id }, body: { playerName: ' ' } });
      await app.store.create(session);

      const response = await handleEditPlayersPost(app);
      const html = await response.text();

      expect((await app.store.get(session.id))?.session.players).toHaveLength(0);
      expect(response.status).toBe(400);
      expect(html).toContain('<html');
      expect(html).toContain('role="alert">Player name is required</span>');
    });

    test('rejects adding a player while Confirmed', async () => {
      await expectConfirmedChangeRejected(handleEditPlayersPost, {
        body: { playerName: 'Alice', teamId: 'away' },
      });
    });

    // The roster form is not rendered in Confirmed, so a 400 would show no message in a stale tab.
    test.each([
      ['en-US', 'Reopen the postponement to change proposed dates or players.'],
      ['de-CH', 'Öffne die Verschiebung wieder, bevor du Termine oder Spieler änderst.'],
    ] as const)(
      'names the lock, not the taken name, while Confirmed (%s)',
      async (locale, message) => {
        await expectConfirmedChangeRejected(
          handleEditPlayersPost,
          { body: { playerName: 'anna meier' }, locale },
          { players: [aPlayer({ name: 'Anna Meier' })], message },
        );
      },
    );

    test("adds a name that only the other team's roster holds", async () => {
      const session = seedSession({ players: [aPlayer({ name: 'Anna Meier', teamId: 'home' })] });
      const app = editApp({
        params: { id: session.id },
        body: { playerName: 'Anna Meier', teamId: 'away' },
      });
      await app.store.create(session);

      await handleEditPlayersPost(app);

      expect((await app.store.get(session.id))?.session.players).toMatchObject([
        { name: 'Anna Meier', teamId: 'home' },
        { name: 'Anna Meier', teamId: 'away' },
      ]);
    });

    test('answers a plain request with a taken name with the full page and the error', async () => {
      const session = seedSession({
        status: 'Voting',
        players: [aPlayer({ name: 'Anna Meier' })],
      });
      const app = editApp({ params: { id: session.id }, body: { playerName: 'Anna Meier' } });
      await app.store.create(session);

      const response = await handleEditPlayersPost(app);
      const html = await response.text();

      expect(response.status).toBe(400);
      expect(html).toContain('<html');
      expect(html).toContain('role="alert">Player name is already on this team</span>');
      expect((await app.store.get(session.id))?.session.players).toEqual(session.players);
    });
  });

  describe('handleEditProposedDatesPost', () => {
    test('adds a proposed date to the session', async () => {
      const session = seedSession();
      const app = editApp({
        params: { id: session.id },
        body: { proposedDateTime: '09/01/2026 08:00 pm' },
      });
      await app.store.create(session);

      await handleEditProposedDatesPost(app);

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.proposedDates).toHaveLength(1);
      const proposedDate = stored?.proposedDates[0];
      expect(proposedDate?.sessionId).toBe(session.id);
      expect(proposedDate?.proposerId).toBe('organizer');
      expect(proposedDate?.dateTimeRange.start).toBe(proposedDate?.dateTimeRange.end);
      expect(proposedDate?.dateTimeRange.start.toString()).toBe('2026-09-01T20:00:00');
    });

    test('accepts a tolerant en-US input (no leading zeros, no space before pm) and normalizes to ISO on save', async () => {
      const session = seedSession();
      const app = editApp({
        params: { id: session.id },
        body: { proposedDateTime: '9/1/2026 8:00pm' },
      });
      await app.store.create(session);

      await handleEditProposedDatesPost(app);

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.proposedDates).toHaveLength(1);
      expect(stored?.proposedDates[0]?.dateTimeRange.start.toString()).toBe('2026-09-01T20:00:00');
    });

    test('appends to the existing proposed dates', async () => {
      const session = seedSession({ proposedDates: [aProposedDate()] });
      const app = editApp({
        params: { id: session.id },
        body: { proposedDateTime: '09/02/2026 06:30 pm' },
      });
      await app.store.create(session);

      await handleEditProposedDatesPost(app);

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.proposedDates.map((d) => d.dateTimeRange.start)).toEqual([
        '2025-09-01T20:00:00',
        '2026-09-02T18:30:00',
      ]);
    });

    test('moves a Draft session to Voting when the first date is added', async () => {
      const session = seedSession();
      const app = editApp({
        params: { id: session.id },
        body: { proposedDateTime: '09/01/2026 08:00 pm' },
      });
      await app.store.create(session);

      await handleEditProposedDatesPost(app);

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.status).toBe('Voting');
      expect(stored?.proposedDates[0]?.votable).toBe(true);
    });

    test('answers a plain request with an invalid datetime with the full page and the error', async () => {
      const session = seedSession();
      const app = editApp({ params: { id: session.id }, body: { proposedDateTime: 'not-a-date' } });
      await app.store.create(session);

      const response = await handleEditProposedDatesPost(app);
      const html = await response.text();

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.proposedDates).toHaveLength(0);
      expect(response.status).toBe(400);
      expect(html).toContain('<html');
      expect(html).toContain('Enter the date and time as MM/DD/YYYY hh:mm am');
    });

    test('answers a missing datetime with the page and its password when that only travels in HX-Current-URL', async () => {
      const session = seedSession();
      const app = createApp({
        params: { id: session.id },
        headers: {
          'HX-Current-URL': `https://example.test/edit/${session.id}?organizerPassword=${ORGANIZER_PASSWORD}`,
        },
      });
      await app.store.create(session);

      const response = await handleEditProposedDatesPost(app);
      const html = await response.text();

      expect((await app.store.get(session.id))?.session.proposedDates).toHaveLength(0);
      expect(response.status).toBe(400);
      expect(html).toContain('<html');
      expect(html).toContain('Enter the date and time as MM/DD/YYYY hh:mm am');
      expect(html).toContain(`organizerPassword=${ORGANIZER_PASSWORD}`);
    });

    test('rejects a single-date submission while Confirmed without changing the session', async () => {
      await expectConfirmedDateCreationRejected({ proposedDateTime: '09/01/2026 08:00 pm' });
    });

    test('rejects a generator submission while Confirmed without changing the session', async () => {
      await expectConfirmedDateCreationRejected({
        generate: 'tuple',
        'time[]': ['8:00 pm'],
        fromDate: FROM_TOKEN,
        toDate: TO_TOKEN_ANCHOR,
      });
    });

    describe('single-date venue number', () => {
      const twoVenues = [
        {
          venueNumber: 1,
          name: 'Turnhalle orange',
          shortName: 'Turnhalle orange',
          address: 'Dennigkofenweg 169',
          postalCode: '3072',
          city: 'Ostermundigen',
        },
        {
          venueNumber: 2,
          name: 'Turnhalle grün',
          shortName: 'Turnhalle grün',
          address: 'Dennigkofenweg 170',
          postalCode: '3072',
          city: 'Ostermundigen',
        },
      ];

      test('single add with a valid venue number stores it on the ProposedDate', async () => {
        const session = seedSession({ venues: twoVenues });
        const app = editApp({
          params: { id: session.id },
          body: { proposedDateTime: '09/01/2026 08:00 pm', venueNumber: '2' },
        });
        await app.store.create(session);

        await handleEditProposedDatesPost(app);

        const stored = (await app.store.get(session.id))?.session;
        expect(stored?.proposedDates).toHaveLength(1);
        expect(stored?.proposedDates[0]?.venueNumber).toBe(2);
      });

      test('single add with an out-of-range venue number rejects with a translated error in the error container', async () => {
        const session = seedSession({ venues: twoVenues });
        const app = editApp({
          params: { id: session.id },
          headers: { 'HX-Request': 'true' },
          body: { proposedDateTime: '09/01/2026 08:00 pm', venueNumber: '3' },
        });
        await app.store.create(session);

        const response = await handleEditProposedDatesPost(app);
        const html = await response.text();
        expect(response.status).toBe(400);
        const stored = (await app.store.get(session.id))?.session;
        expect(stored?.proposedDates).toHaveLength(0);
        expect(html).toContain('id="error-container" hx-swap-oob="true"');
        expect(html).toContain('Choose a venue from the list');
        // the datetime round-trips so the organizer only fixes the venue
        expect(html).toContain('value="09/01/2026 08:00 pm"');
      });

      test('single add with no venues accepts any venue number in 1..10', async () => {
        const session = seedSession();
        const app = editApp({
          params: { id: session.id },
          body: { proposedDateTime: '09/01/2026 08:00 pm', venueNumber: '10' },
        });
        await app.store.create(session);

        await handleEditProposedDatesPost(app);

        const stored = (await app.store.get(session.id))?.session;
        expect(stored?.proposedDates).toHaveLength(1);
        expect(stored?.proposedDates[0]?.venueNumber).toBe(10);
      });

      test('single add with no venues rejects 11 as out of range', async () => {
        const session = seedSession();
        const app = editApp({
          params: { id: session.id },
          headers: { 'HX-Request': 'true' },
          body: { proposedDateTime: '09/01/2026 08:00 pm', venueNumber: '11' },
        });
        await app.store.create(session);

        const response = await handleEditProposedDatesPost(app);
        expect(response.status).toBe(400);
        const stored = (await app.store.get(session.id))?.session;
        expect(stored?.proposedDates).toHaveLength(0);
      });

      test('single add without a venue number leaves venueNumber undefined (legacy default = venue 1)', async () => {
        const session = seedSession({ venues: twoVenues });
        const app = editApp({
          params: { id: session.id },
          body: { proposedDateTime: '09/01/2026 08:00 pm' },
        });
        await app.store.create(session);

        await handleEditProposedDatesPost(app);

        const stored = (await app.store.get(session.id))?.session;
        expect(stored?.proposedDates).toHaveLength(1);
        expect(stored?.proposedDates[0]?.venueNumber).toBeUndefined();
      });

      test('re-renders the list with the venue badge after a successful add', async () => {
        const session = seedSession({ venues: twoVenues });
        const app = editApp({
          params: { id: session.id },
          headers: { 'HX-Request': 'true' },
          body: { proposedDateTime: '09/01/2026 08:00 pm', venueNumber: '2' },
        });
        await app.store.create(session);

        const response = await handleEditProposedDatesPost(app);
        const html = await response.text();
        expect(html).toContain(
          '>(2) Turnhalle grün<span class="visually-hidden">2 – Turnhalle grün</span>',
        );
      });
    });

    describe('generator venue number', () => {
      const twoVenues = [
        {
          venueNumber: 1,
          name: 'Turnhalle orange',
          shortName: 'Turnhalle orange',
          address: 'Dennigkofenweg 169',
          postalCode: '3072',
          city: 'Ostermundigen',
        },
        {
          venueNumber: 2,
          name: 'Turnhalle grün',
          shortName: 'Turnhalle grün',
          address: 'Dennigkofenweg 170',
          postalCode: '3072',
          city: 'Ostermundigen',
        },
      ];

      test('generator with a valid venue number stores it on every generated date', async () => {
        const session = seedSession({
          venues: twoVenues,
          originalMatchDateTime: '2026-09-02T16:00',
          proposedDates: [],
          status: 'Draft',
        });
        const app = editApp({
          params: { id: session.id },
          headers: { 'HX-Request': 'true' },
          body: {
            generate: 'tuple',
            'time[]': ['8:00 pm', '9:00 pm'],
            venueNumber: '2',
            fromDate: FROM_TOKEN,
            toDate: TO_TOKEN_ANCHOR,
          },
        });
        await app.store.create(session);

        await handleEditProposedDatesPost(app);

        const stored = (await app.store.get(session.id))?.session;
        expect(stored?.proposedDates.length).toBeGreaterThan(0);
        for (const proposedDate of stored?.proposedDates ?? []) {
          expect(proposedDate.venueNumber).toBe(2);
        }
      });

      test('generator with an out-of-range venue number rejects with a translated error and preserves the submitted times', async () => {
        const session = seedSession({
          venues: twoVenues,
          originalMatchDateTime: '2026-09-02T16:00',
          proposedDates: [],
          status: 'Draft',
        });
        const app = editApp({
          params: { id: session.id },
          headers: { 'HX-Request': 'true' },
          body: {
            generate: 'tuple',
            'time[]': ['8:00 pm', '9:00 pm'],
            venueNumber: '3',
            fromDate: FROM_TOKEN,
            toDate: TO_TOKEN_ANCHOR,
          },
        });
        await app.store.create(session);

        const response = await handleEditProposedDatesPost(app);
        const html = await response.text();
        expect(response.status).toBe(400);
        const stored = (await app.store.get(session.id))?.session;
        expect(stored?.proposedDates).toHaveLength(0);
        expect(stored?.status).toBe('Draft');
        expect(html).toContain('Choose a venue from the list');
        // the submitted times round-trip so the organizer only fixes the venue
        expect(html).toContain('value="8:00 pm"');
        expect(html).toContain('value="9:00 pm"');
      });
    });

    test('generator persists distinct venue occupancy limits on every date generated from each row', async () => {
      const session = seedSession({
        originalMatchDateTime: '2026-09-02T16:00',
        proposedDates: [],
        status: 'Draft',
      });
      const app = editApp({
        params: { id: session.id },
        headers: { 'HX-Request': 'true' },
        body: {
          generate: 'tuple',
          'time[]': ['8:00 pm', '9:00 pm', '10:00 pm'],
          'venueOccupancyLimit[]': ['1', '3', '', '', '', '', ''],
          fromDate: FROM_TOKEN,
          toDate: TO_TOKEN_ANCHOR,
        },
      });
      await app.store.create(session);

      const mondayDates = generateProposedDates({
        fromIso: '2026-08-25T00:00',
        toIso: '2026-09-30T23:59',
        todayIso: FIXED_TODAY_ISO,
        tuples: [{ weekday: 1, hour: 20, minute: 0 }],
        existingStarts: [],
      });
      const tuesdayDates = generateProposedDates({
        fromIso: '2026-08-25T00:00',
        toIso: '2026-09-30T23:59',
        todayIso: FIXED_TODAY_ISO,
        tuples: [{ weekday: 2, hour: 21, minute: 0 }],
        existingStarts: [],
      });
      const wednesdayDates = generateProposedDates({
        fromIso: '2026-08-25T00:00',
        toIso: '2026-09-30T23:59',
        todayIso: FIXED_TODAY_ISO,
        tuples: [{ weekday: 3, hour: 22, minute: 0 }],
        existingStarts: [],
      });

      await handleEditProposedDatesPost(app);

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.proposedDates).toMatchObject([
        ...mondayDates.added.map((start) => ({ dateTimeRange: { start }, venueOccupancyLimit: 1 })),
        ...tuesdayDates.added.map((start) => ({
          dateTimeRange: { start },
          venueOccupancyLimit: 3,
        })),
        ...wednesdayDates.added.map((start) => ({ dateTimeRange: { start } })),
      ]);
      const noLimitStarts = new Set(wednesdayDates.added);
      for (const proposedDate of stored?.proposedDates.filter((date) =>
        noLimitStarts.has(date.dateTimeRange.start),
      ) ?? []) {
        expect(proposedDate).not.toHaveProperty('venueOccupancyLimit');
      }
    });

    test('rejects an out-of-range venue occupancy limit without adding dates', async () => {
      const session = seedSession({
        originalMatchDateTime: '2026-09-02T16:00',
        proposedDates: [],
        status: 'Draft',
      });
      const app = editApp({
        params: { id: session.id },
        headers: { 'HX-Request': 'true' },
        body: {
          generate: 'tuple',
          'time[]': ['8:00 pm', '9:00 pm'],
          'venueOccupancyLimit[]': ['5', '3', '', '', '', '', ''],
          fromDate: FROM_TOKEN,
          toDate: TO_TOKEN_ANCHOR,
        },
      });
      await app.store.create(session);
      const saveSpy = vi.spyOn(app.store, 'save');

      const response = await handleEditProposedDatesPost(app);
      const html = await response.text();

      expect(response.status).toBe(400);
      expect((await app.store.get(session.id))?.session.proposedDates).toHaveLength(0);
      expect(saveSpy).not.toHaveBeenCalled();
      expect(html).toContain('Select a valid venue occupancy limit');
      expect(html).toContain('<option value="3" selected');
    });

    describe('venue-aware dedup', () => {
      const existingDateIso = '2026-08-31T20:00';

      function sessionWithExistingDate(): Postponement {
        return seedSession({
          originalMatchDateTime: '2026-09-02T16:00',
          status: 'Draft',
          proposedDates: [
            aProposedDate({
              id: 'pd-existing',
              dateTimeRange: { start: existingDateIso, end: existingDateIso },
              venueNumber: 1,
            }),
          ],
        });
      }

      test('duplicate datetime + same venue → only one exists', async () => {
        const session = sessionWithExistingDate();
        const app = editApp({
          params: { id: session.id },
          headers: { 'HX-Request': 'true' },
          body: {
            generate: 'tuple',
            'time[]': ['8:00 pm'],
            venueNumber: '1',
            fromDate: FROM_TOKEN,
            toDate: TO_TOKEN_ANCHOR,
          },
        });
        await app.store.create(session);

        const html = await (await handleEditProposedDatesPost(app)).text();

        const stored = (await app.store.get(session.id))?.session;
        // the same-datetime/same-venue duplicate is skipped, so only the
        // remaining 4 weekdays are added to the existing date
        expect(
          stored?.proposedDates.filter((d) => d.dateTimeRange.start === existingDateIso),
        ).toHaveLength(1);
        expect(stored?.proposedDates).toHaveLength(5);
        expect(html).toContain('>4 dates added<');
      });

      test('duplicate datetime + different venue → both exist', async () => {
        const session = sessionWithExistingDate();
        const app = editApp({
          params: { id: session.id },
          headers: { 'HX-Request': 'true' },
          body: {
            generate: 'tuple',
            'time[]': ['8:00 pm'],
            venueNumber: '2',
            fromDate: FROM_TOKEN,
            toDate: TO_TOKEN_ANCHOR,
          },
        });
        await app.store.create(session);

        const html = await (await handleEditProposedDatesPost(app)).text();

        const stored = (await app.store.get(session.id))?.session;
        // the same datetime at venue 2 is a distinct date, so all 5 weekdays
        // are added alongside the existing venue-1 date
        expect(
          stored?.proposedDates.filter((d) => d.dateTimeRange.start === existingDateIso),
        ).toHaveLength(2);
        expect(stored?.proposedDates).toHaveLength(6);
        expect(html).toContain('>5 dates added<');
      });

      test('generator skipped count is venue-aware (same venue counts, different venue does not)', () => {
        // the handler only passes composite keys of existing dates at the form
        // venue, so venue-1 generation dedups against the existing venue-1 date
        const sameVenue = generateProposedDates({
          fromIso: '2026-08-25T08:00',
          toIso: '2026-09-30T16:00',
          todayIso: FIXED_TODAY_ISO,
          tuples: [{ weekday: 1, hour: 20, minute: 0 }],
          existingStarts: [`${existingDateIso}|1`],
        });
        expect(sameVenue.skipped).toBe(1);
        expect(sameVenue.added).not.toContain(existingDateIso);

        // venue-2 generation filters the venue-1 date out, so nothing is skipped
        const differentVenue = generateProposedDates({
          fromIso: '2026-08-25T08:00',
          toIso: '2026-09-30T16:00',
          todayIso: FIXED_TODAY_ISO,
          tuples: [{ weekday: 1, hour: 20, minute: 0 }],
          existingStarts: [],
        });
        expect(differentVenue.skipped).toBe(0);
        expect(differentVenue.added).toContain(existingDateIso);
      });
    });

    test('tuple branch: persists the expected count and renders a success toast with the count', async () => {
      const session = seedSession({
        originalMatchDateTime: '2026-09-02T16:00',
        proposedDates: [],
        status: 'Draft',
      });
      const app = editApp({
        params: { id: session.id },
        headers: { 'HX-Request': 'true' },
        body: {
          generate: 'tuple',
          'time[]': ['8:00 pm'],
          fromDate: FROM_TOKEN,
          toDate: TO_TOKEN_ANCHOR,
        },
      });
      await app.store.create(session);

      const expected = generateProposedDates({
        fromIso: '2026-08-25T08:00',
        toIso: '2026-09-30T16:00',
        todayIso: FIXED_TODAY_ISO,
        tuples: [{ weekday: 1, hour: 20, minute: 0 }],
        existingStarts: [],
      });
      expect(expected.added.length).toBeGreaterThan(0);

      const html = await (await handleEditProposedDatesPost(app)).text();

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.proposedDates.map((d) => d.dateTimeRange.start)).toEqual(expected.added);
      expect(stored?.status).toBe('Voting');
      expect(html).toContain('id="proposed-dates-management"');
      expect(html).toContain(`>${expected.added.length} dates added<`);
      // The generator outcome is announced via the shared OOB status element too.
      expect(html).toContain(
        `<p id="clipboard-status" class="visually-hidden" role="status" hx-swap-oob="true">${expected.added.length} dates added</p>`,
      );
      // US 14: the submitted time survives the success re-render.
      expect(html).toContain('value="8:00 pm"');
    });

    test('tuple branch: empty rows are skipped at the parse boundary', async () => {
      const session = seedSession({
        originalMatchDateTime: '2026-09-02T16:00',
        proposedDates: [],
        status: 'Draft',
      });
      const app = editApp({
        params: { id: session.id },
        headers: { 'HX-Request': 'true' },
        body: {
          generate: 'tuple',
          'time[]': ['8:00 pm', '', '9:00 pm'],
          fromDate: FROM_TOKEN,
          toDate: TO_TOKEN_ANCHOR,
        },
      });
      await app.store.create(session);

      // time[0] -> weekday 1 (Mon), time[2] -> weekday 3 (Wed); time[1] is empty.
      const expected = generateProposedDates({
        fromIso: '2026-08-25T08:00',
        toIso: '2026-09-30T23:59',
        todayIso: FIXED_TODAY_ISO,
        tuples: [
          { weekday: 1, hour: 20, minute: 0 },
          { weekday: 3, hour: 21, minute: 0 },
        ],
        existingStarts: [],
      });
      expect(expected.added.length).toBeGreaterThan(0);

      const html = await (await handleEditProposedDatesPost(app)).text();

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.proposedDates.map((d) => d.dateTimeRange.start)).toEqual(expected.added);
      expect(html).toContain(`>${expected.added.length} dates added<`);
      expect(html).toContain('value="8:00 pm"');
      expect(html).toContain('value="9:00 pm"');
    });

    test('tuple branch: a row with a bad time returns 400 with a per-row error and preserves the other rows', async () => {
      const session = seedSession({ originalMatchDateTime: '2026-09-02T16:00' });
      const app = editApp({
        params: { id: session.id },
        headers: { 'HX-Request': 'true' },
        body: {
          generate: 'tuple',
          'time[]': ['8:00 pm', 'not-a-time', '9:00 pm'],
          fromDate: FROM_TOKEN,
          toDate: TO_TOKEN_ANCHOR,
        },
      });
      await app.store.create(session);

      const response = await handleEditProposedDatesPost(app);
      const html = await response.text();
      expect(response.status).toBe(400);
      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.proposedDates).toHaveLength(0);
      expect(stored?.originalMatchDateTime).toBe('2026-09-02T16:00');
      // Row 1 is the offending row: marked invalid, linked to its inline error.
      expect(html).toMatch(/id="time-1"[^>]*aria-invalid="true"/);
      expect(html).toMatch(/id="time-1"[^>]*aria-describedby="time-1-error"/);
      expect(html).toContain('id="time-1-error"');
      expect(html).toContain('>Enter a valid time</p>');
      // The other rows' submitted values round-trip through the partial.
      expect(html).toContain('value="8:00 pm"');
      expect(html).toContain('value="9:00 pm"');
      expect(html).not.toMatch(/id="time-0"[^>]*aria-invalid/);
      expect(html).not.toMatch(/id="time-2"[^>]*aria-invalid/);
    });

    test('tuple branch all-empty submit: no store write and the inline empty-result message', async () => {
      const session = seedSession({ originalMatchDateTime: '2026-09-02T16:00' });
      const app = editApp({
        params: { id: session.id },
        headers: { 'HX-Request': 'true' },
        body: {
          generate: 'tuple',
          'time[]': ['', '', '', '', '', '', ''],
          fromDate: FROM_TOKEN,
          toDate: TO_TOKEN_ANCHOR,
        },
      });
      await app.store.create(session);

      const before = (await app.store.get(session.id))?.session;
      const response = await handleEditProposedDatesPost(app);
      const html = await response.text();
      const after = (await app.store.get(session.id))?.session;

      expect(before).toEqual(after);
      expect(after?.proposedDates).toHaveLength(0);
      expect(response.status).toBe(400);
      expect(html).toContain('No dates were added');
      expect(html).not.toContain('dates added<');
      // The single-date form keeps the start value it has in the initial render.
      expect(html).toMatch(
        /id="proposedDateTime" name="proposedDateTime" value="(09\/02\/2026 04:00 pm|02\.09\.2026 16:00)"/,
      );
    });

    test('tuple branch over-cap POST: 15 times are rejected at the handler seam rather than truncated', async () => {
      const session = seedSession({ originalMatchDateTime: '2026-09-02T16:00' });
      const times = Array.from({ length: 15 }, (): string => '8:00 pm');
      const app = editApp({
        params: { id: session.id },
        headers: { 'HX-Request': 'true' },
        body: {
          generate: 'tuple',
          'time[]': times,
          fromDate: FROM_TOKEN,
          toDate: TO_TOKEN_ANCHOR,
        },
      });
      await app.store.create(session);

      const response = await handleEditProposedDatesPost(app);
      const html = await response.text();
      expect(response.status).toBe(400);
      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.proposedDates).toHaveLength(0);
      expect(html).toContain('Enter the date and time as MM/DD/YYYY hh:mm am');
    });

    test('tuple branch anchor missing: uses today-based window and shows success toast', async () => {
      const session = seedSession({
        status: 'Draft',
        proposedDates: [],
      });
      const app = editApp({
        params: { id: session.id },
        headers: { 'HX-Request': 'true' },
        body: {
          generate: 'tuple',
          'time[]': ['8:00 pm'],
          fromDate: FROM_TOKEN,
          toDate: TO_TOKEN_TODAY,
        },
      });
      await app.store.create(session);

      const expected = generateProposedDates({
        fromIso: '2026-08-25T08:00',
        toIso: '2026-09-22T08:00',
        todayIso: FIXED_TODAY_ISO,
        tuples: [{ weekday: 1, hour: 20, minute: 0 }],
        existingStarts: [],
      });
      expect(expected.added.length).toBeGreaterThan(0);

      const html = await (await handleEditProposedDatesPost(app)).text();

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.proposedDates.map((d) => d.dateTimeRange.start)).toEqual(expected.added);
      expect(html).toContain(`>${expected.added.length} dates added<`);
    });

    test('tuple branch zero-result path: no store write, renders the inline empty-result message', async () => {
      const session = seedSession();
      const app = editApp({
        params: { id: session.id },
        headers: { 'HX-Request': 'true' },
        body: {
          generate: 'tuple',
          'time[]': ['8:00 pm'],
          fromDate: FROM_TOKEN,
          toDate: '08/26/2026',
        },
      });
      await app.store.create(session);

      const before = (await app.store.get(session.id))?.session;
      const response = await handleEditProposedDatesPost(app);
      const html = await response.text();
      const after = (await app.store.get(session.id))?.session;

      expect(before).toEqual(after);
      expect(after?.proposedDates).toHaveLength(0);
      expect(response.status).toBe(400);
      expect(html).toContain('No dates were added');
      expect(html).not.toContain('dates added<');
    });

    test('tuple branch with an empty time[] array: inline empty-result message, no store write', async () => {
      const session = seedSession({ originalMatchDateTime: '2026-09-02T16:00' });
      const app = editApp({
        params: { id: session.id },
        headers: { 'HX-Request': 'true' },
        body: {
          generate: 'tuple',
          'time[]': [],
          fromDate: FROM_TOKEN,
          toDate: TO_TOKEN_ANCHOR,
        },
      });
      await app.store.create(session);

      const response = await handleEditProposedDatesPost(app);
      const html = await response.text();

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.proposedDates).toHaveLength(0);
      expect(response.status).toBe(400);
      expect(html).toContain('No dates were added');
    });

    test('tuple branch empty From: required message on the From field, no Proposed Dates added', async () => {
      const session = seedSession({
        originalMatchDateTime: '2026-09-02T16:00',
        proposedDates: [],
        status: 'Draft',
      });
      const app = editApp({
        params: { id: session.id },
        headers: { 'HX-Request': 'true' },
        body: {
          generate: 'tuple',
          'time[]': ['8:00 pm'],
          fromDate: '',
          toDate: TO_TOKEN_ANCHOR,
        },
      });
      await app.store.create(session);

      const response = await handleEditProposedDatesPost(app);
      const html = await response.text();
      expect(response.status).toBe(400);
      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.proposedDates).toHaveLength(0);
      expect(html).toMatch(/id="fromDate"[^>]*aria-invalid="true"/);
      expect(html).toMatch(/id="fromDate"[^>]*aria-describedby="fromDate-error"/);
      expect(html).toContain('id="fromDate-error"');
      expect(html).toContain('>Enter a date</span>');
      // The error sits at the From field only, not repeated as a form-level message.
      expect(html).not.toContain('Enter the date and time as MM/DD/YYYY hh:mm am');
    });

    test('tuple branch empty To: required message on the To field, no Proposed Dates added', async () => {
      const session = seedSession({
        originalMatchDateTime: '2026-09-02T16:00',
        proposedDates: [],
        status: 'Draft',
      });
      const app = editApp({
        params: { id: session.id },
        headers: { 'HX-Request': 'true' },
        body: {
          generate: 'tuple',
          'time[]': ['8:00 pm'],
          fromDate: FROM_TOKEN,
          toDate: '',
        },
      });
      await app.store.create(session);

      const response = await handleEditProposedDatesPost(app);
      const html = await response.text();
      expect(response.status).toBe(400);
      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.proposedDates).toHaveLength(0);
      expect(html).toMatch(/id="toDate"[^>]*aria-invalid="true"/);
      expect(html).toMatch(/id="toDate"[^>]*aria-describedby="toDate-error"/);
      expect(html).toContain('id="toDate-error"');
      expect(html).toContain('>Enter a date</span>');
    });

    test('answers a plain tuple submit with the full page and the number added', async () => {
      const session = seedSession({ originalMatchDateTime: '2026-09-02T16:00' });
      const app = editApp({
        params: { id: session.id },
        body: {
          generate: 'tuple',
          'time[]': ['8:00 pm'],
          fromDate: FROM_TOKEN,
          toDate: TO_TOKEN_ANCHOR,
        },
      });
      await app.store.create(session);

      const response = await handleEditProposedDatesPost(app);
      const html = await response.text();

      expect(response.status).toBe(200);
      expect(html).toContain('<html');
      const expected = generateProposedDates({
        fromIso: '2026-08-25T08:00',
        toIso: '2026-09-30T16:00',
        todayIso: FIXED_TODAY_ISO,
        tuples: [{ weekday: 1, hour: 20, minute: 0 }],
        existingStarts: [],
      });
      expect(expected.added.length).toBeGreaterThan(0);
      expect(html).toContain(`>${expected.added.length} dates added<`);
      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.proposedDates.map((d) => d.dateTimeRange.start)).toEqual(expected.added);
    });

    test('answers a plain tuple submit with an invalid row with the full page and the error', async () => {
      const session = seedSession({ originalMatchDateTime: '2026-09-02T16:00' });
      const app = editApp({
        params: { id: session.id },
        body: {
          generate: 'tuple',
          'time[]': ['not-a-time'],
          fromDate: FROM_TOKEN,
          toDate: TO_TOKEN_ANCHOR,
        },
      });
      await app.store.create(session);

      const response = await handleEditProposedDatesPost(app);
      const html = await response.text();

      expect(response.status).toBe(400);
      expect(html).toContain('<html');
      expect(html).toMatch(/id="time-0"[^>]*aria-invalid="true"/);
      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.proposedDates).toHaveLength(0);
    });

    test('answers a plain over-cap POST with the full page and the error', async () => {
      const session = seedSession({ originalMatchDateTime: '2026-09-02T16:00' });
      const times = Array.from({ length: 16 }, (): string => '8:00 pm');
      const app = editApp({
        params: { id: session.id },
        body: {
          generate: 'tuple',
          'time[]': times,
          fromDate: FROM_TOKEN,
          toDate: TO_TOKEN_ANCHOR,
        },
      });
      await app.store.create(session);

      const response = await handleEditProposedDatesPost(app);
      const html = await response.text();

      expect(response.status).toBe(400);
      expect(html).toContain('<html');
      expect(html).toContain('Enter the date and time as MM/DD/YYYY hh:mm am');
      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.proposedDates).toHaveLength(0);
    });

    test('tuple branch with existing proposedDates: dedupes against existingStarts and adds the survivors', async () => {
      const existingDateIso = '2026-08-31T20:00';
      const session = seedSession({
        originalMatchDateTime: '2026-09-02T16:00',
        proposedDates: [
          aProposedDate({
            id: 'pd-existing',
            dateTimeRange: { start: existingDateIso, end: existingDateIso },
          }),
        ],
      });
      const app = editApp({
        params: { id: session.id },
        headers: { 'HX-Request': 'true' },
        body: {
          generate: 'tuple',
          'time[]': ['8:00 pm'],
          fromDate: FROM_TOKEN,
          toDate: TO_TOKEN_ANCHOR,
        },
      });
      await app.store.create(session);

      const expected = generateProposedDates({
        fromIso: '2026-08-25T08:00',
        toIso: '2026-09-30T16:00',
        todayIso: FIXED_TODAY_ISO,
        tuples: [{ weekday: 1, hour: 20, minute: 0 }],
        existingStarts: [existingDateIso],
      });

      await handleEditProposedDatesPost(app);

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.proposedDates.map((d) => d.dateTimeRange.start)).toEqual([
        existingDateIso,
        ...expected.added,
      ]);
      expect(stored?.proposedDates[0]?.id).toBe('pd-existing');
    });

    test('tuple submit with a mismatched-bound-shape payload: 400 error (overrides default single-date fallthrough)', async () => {
      const session = seedSession({ originalMatchDateTime: '2026-09-02T16:00' });
      const app = editApp({
        params: { id: session.id },
        headers: { 'HX-Request': 'true' },
        body: {
          generate: 'tuple',
          // deliberately omit 'time[]'
        },
      });
      await app.store.create(session);

      const response = await handleEditProposedDatesPost(app);
      const html = await response.text();
      expect(response.status).toBe(400);
      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.proposedDates).toHaveLength(0);
      expect(html).toContain('Enter the date and time as MM/DD/YYYY hh:mm am');
    });

    test('rogue POST combining tuple branch and proposedDateTime: rejected with 400, no store write', async () => {
      const session = seedSession({ originalMatchDateTime: '2026-09-02T16:00', status: 'Draft' });
      const app = editApp({
        params: { id: session.id },
        headers: { 'HX-Request': 'true' },
        body: {
          generate: 'tuple',
          'time[]': ['8:00 pm', '9:00 pm'],
          proposedDateTime: '09/05/2026 08:00 pm',
        },
      });
      await app.store.create(session);

      const response = await handleEditProposedDatesPost(app);
      const html = await response.text();
      expect(response.status).toBe(400);
      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.proposedDates).toHaveLength(0);
      expect(stored?.status).toBe('Draft');
      expect(html).toContain('Enter the date and time as MM/DD/YYYY hh:mm am');
    });

    describe('schedule clash check', () => {
      const identities = {
        home: { championship: 'MTTV 26/27', group: '219397', teamtable: '1732195' },
        away: { championship: 'MTTV 26/27', group: '219397', teamtable: '1732193' },
      };

      function clashSession(overrides: Parameters<typeof aSession>[0] = {}): Postponement {
        return seedSession({
          homeTeam: 'Home Team',
          guestTeam: 'Guest Team',
          homeTeamIdentity: identities.home,
          guestTeamIdentity: identities.away,
          ...overrides,
        });
      }

      test("single add: fetches each team's schedule once, attaches the clash data, saves once, and renders the clash line", async () => {
        const session = clashSession();
        mockFetchMatches.mockResolvedValue([
          {
            day: 'Di',
            date: '01.09.2026',
            time: '19:00',
            homeTeam: 'Home Team',
            guestTeam: 'Guest Team',
          },
        ]);
        const app = editApp({
          params: { id: session.id },
          headers: { 'HX-Request': 'true' },
          body: { proposedDateTime: '09/01/2026 08:00 pm' },
        });
        await app.store.create(session);
        const saveSpy = vi.spyOn(app.store, 'save');

        const html = await (await handleEditProposedDatesPost(app)).text();

        expect(mockFetchMatches).toHaveBeenCalledTimes(2);
        expect(mockFetchMatches).toHaveBeenCalledWith('MTTV 26/27', '219397', '1732195');
        expect(mockFetchMatches).toHaveBeenCalledWith('MTTV 26/27', '219397', '1732193');
        const stored = (await app.store.get(session.id))?.session;
        expect(stored?.proposedDates[0]?.clashes).toEqual({
          home: [{ opponent: 'Guest Team', start: '2026-09-01T19:00' }],
          away: [{ opponent: 'Home Team', start: '2026-09-01T19:00' }],
        });
        expect(saveSpy).toHaveBeenCalledTimes(1);
        expect(html).toContain('<span>2 clashes</span>');
        expect(html).toContain('<li>7:00 PM vs Guest Team</li>');
        expect(html).toContain('<li>7:00 PM vs Home Team</li>');
      });

      test('generator run: fetches once per team, attaches the clash data to every added date, and saves once', async () => {
        const session = clashSession();
        session.originalMatchDateTime = '2026-09-02T16:00';
        session.proposedDates = [];
        session.status = 'Draft';
        const expected = generateProposedDates({
          fromIso: '2026-08-25T08:00',
          toIso: '2026-09-30T16:00',
          todayIso: FIXED_TODAY_ISO,
          tuples: [{ weekday: 1, hour: 20, minute: 0 }],
          existingStarts: [],
        });
        expect(expected.added.length).toBeGreaterThan(0);
        const addedStart = expected.added[0];
        if (addedStart === undefined) {
          throw new Error('generator produced no dates');
        }
        mockFetchMatches.mockResolvedValue(
          expected.added.map((start) => {
            const [matchYear, matchMonth, matchDay] = start.split('T')[0]?.split('-') ?? [];
            const matchStartTime = start.split('T')[1]?.slice(0, 5);
            return {
              day: 'Mo',
              date: `${matchDay}.${matchMonth}.${matchYear}`,
              time: matchStartTime ?? '',
              homeTeam: 'Home Team',
              guestTeam: 'Guest Team',
            };
          }),
        );
        const app = editApp({
          params: { id: session.id },
          headers: { 'HX-Request': 'true' },
          body: {
            generate: 'tuple',
            'time[]': ['8:00 pm'],
            fromDate: FROM_TOKEN,
            toDate: TO_TOKEN_ANCHOR,
          },
        });
        await app.store.create(session);
        const saveSpy = vi.spyOn(app.store, 'save');

        await handleEditProposedDatesPost(app);

        expect(mockFetchMatches).toHaveBeenCalledTimes(2);
        const stored = (await app.store.get(session.id))?.session;
        expect(stored?.proposedDates.map((pd) => pd.clashes)).toEqual(
          expected.added.map((start) => ({
            home: [{ opponent: 'Guest Team', start }],
            away: [{ opponent: 'Home Team', start }],
          })),
        );
        expect(saveSpy).toHaveBeenCalledTimes(1);
      });

      test('single add: a newly added clashing date is auto-deselected but still persisted with its clash data', async () => {
        const session = clashSession();
        mockFetchMatches.mockResolvedValue([
          {
            day: 'Di',
            date: '01.09.2026',
            time: '19:00',
            homeTeam: 'Home Team',
            guestTeam: 'Guest Team',
          },
        ]);
        const app = editApp({
          params: { id: session.id },
          headers: { 'HX-Request': 'true' },
          body: { proposedDateTime: '09/01/2026 08:00 pm' },
        });
        await app.store.create(session);

        await handleEditProposedDatesPost(app);

        const stored = (await app.store.get(session.id))?.session;
        expect(stored?.proposedDates).toHaveLength(1);
        expect(stored?.proposedDates[0]?.votable).toBe(false);
        expect(stored?.proposedDates[0]?.clashes).toEqual({
          home: [{ opponent: 'Guest Team', start: '2026-09-01T19:00' }],
          away: [{ opponent: 'Home Team', start: '2026-09-01T19:00' }],
        });
      });

      test('single add: a clean date stays votable', async () => {
        const session = clashSession();
        mockFetchMatches.mockResolvedValue([
          {
            day: 'Sa',
            date: '05.09.2026',
            time: '10:00',
            homeTeam: 'Some Team',
            guestTeam: 'Other Team',
          },
        ]);
        const app = editApp({
          params: { id: session.id },
          headers: { 'HX-Request': 'true' },
          body: { proposedDateTime: '09/01/2026 08:00 pm' },
        });
        await app.store.create(session);

        await handleEditProposedDatesPost(app);

        const stored = (await app.store.get(session.id))?.session;
        expect(stored?.proposedDates).toHaveLength(1);
        expect(stored?.proposedDates[0]?.votable).toBe(true);
        expect(stored?.proposedDates[0]?.clashes).toEqual({ home: [], away: [] });
      });

      test('generator run: only the newly generated dates that clash are auto-deselected', async () => {
        const session = clashSession();
        session.originalMatchDateTime = '2026-09-02T16:00';
        session.proposedDates = [];
        session.status = 'Draft';
        const expected = generateProposedDates({
          fromIso: '2026-08-25T08:00',
          toIso: '2026-09-30T16:00',
          todayIso: FIXED_TODAY_ISO,
          tuples: [
            { weekday: 1, hour: 20, minute: 0 },
            { weekday: 2, hour: 20, minute: 0 },
          ],
          existingStarts: [],
        });
        expect(expected.added.length).toBeGreaterThan(1);
        const clashStart = expected.added[0];
        if (clashStart === undefined) {
          throw new Error('generator produced no dates');
        }
        const [matchYear, matchMonth, matchDay] = clashStart.split('T')[0]?.split('-') ?? [];
        const matchStartTime = clashStart.split('T')[1]?.slice(0, 5);
        mockFetchMatches.mockResolvedValue([
          {
            day: 'Mo',
            date: `${matchDay}.${matchMonth}.${matchYear}`,
            time: matchStartTime ?? '',
            homeTeam: 'Home Team',
            guestTeam: 'Guest Team',
          },
        ]);
        const app = editApp({
          params: { id: session.id },
          headers: { 'HX-Request': 'true' },
          body: {
            generate: 'tuple',
            'time[]': ['8:00 pm', '8:00 pm'],
            fromDate: FROM_TOKEN,
            toDate: TO_TOKEN_ANCHOR,
          },
        });
        await app.store.create(session);

        await handleEditProposedDatesPost(app);

        const stored = (await app.store.get(session.id))?.session;
        expect(stored?.proposedDates.map((pd) => pd.votable)).toEqual(
          expected.added.map((start) => start !== clashStart),
        );
      });

      test("a later proposal leaves pre-existing dates' votable untouched (including a manual flip)", async () => {
        const session = clashSession({
          status: 'Voting',
          proposedDates: [
            aProposedDate({
              id: 'pd-open',
              dateTimeRange: { start: '2025-09-10T20:00', end: '2025-09-10T20:00' },
              votable: true,
            }),
            aProposedDate({
              id: 'pd-flipped',
              dateTimeRange: { start: '2025-09-11T20:00', end: '2025-09-11T20:00' },
              votable: false,
            }),
          ],
        });
        mockFetchMatches.mockResolvedValue([
          {
            day: 'Di',
            date: '01.09.2026',
            time: '19:00',
            homeTeam: 'Home Team',
            guestTeam: 'Guest Team',
          },
        ]);
        const app = editApp({
          params: { id: session.id },
          headers: { 'HX-Request': 'true' },
          body: { proposedDateTime: '09/01/2026 08:00 pm' },
        });
        await app.store.create(session);

        await handleEditProposedDatesPost(app);

        const stored = (await app.store.get(session.id))?.session;
        expect(stored?.proposedDates).toHaveLength(3);
        expect(stored?.proposedDates.find((pd) => pd.id === 'pd-open')?.votable).toBe(true);
        expect(stored?.proposedDates.find((pd) => pd.id === 'pd-flipped')?.votable).toBe(false);
        const added = stored?.proposedDates.find(
          (pd) => pd.id !== 'pd-open' && pd.id !== 'pd-flipped',
        );
        expect(added?.votable).toBe(false);
      });

      test('single add: a failed scrape leaves the date clash-free, votable, marked not checked, still saves and renders', async () => {
        const session = clashSession();
        mockFetchMatches.mockRejectedValue(new ClickTTError('click-tt is down'));
        const app = editApp({
          params: { id: session.id },
          headers: { 'HX-Request': 'true' },
          body: { proposedDateTime: '09/01/2026 08:00 pm' },
        });
        await app.store.create(session);
        const saveSpy = vi.spyOn(app.store, 'save');

        const html = await (await handleEditProposedDatesPost(app)).text();

        const stored = (await app.store.get(session.id))?.session;
        expect(stored?.proposedDates).toHaveLength(1);
        expect(stored?.proposedDates[0]?.clashes).toBeUndefined();
        expect(stored?.proposedDates[0]?.votable).toBe(true);
        expect(saveSpy).toHaveBeenCalledTimes(1);
        expect(html).toContain('id="proposed-dates-management"');
        expect(html).toContain('<span>Schedule not checked</span>');
      });

      test.each([
        ['an upstream error', new ClickTTError('click-tt is down')],
        ['a timeout', new ClickTTTimeoutError('https://www.click-tt.ch/x', 10_000)],
        ['an unexpected error', new Error('unexpected markup')],
      ])(
        'single add: a failed check is reported once and leaves no trace (%s)',
        async (_kind, failure) => {
          const session = clashSession();
          mockFetchMatches.mockRejectedValue(failure);
          const app = editApp({
            params: { id: session.id },
            headers: { 'HX-Request': 'true' },
            body: { proposedDateTime: '09/01/2026 08:00 pm' },
          });
          await app.store.create(session);

          const html = await (await handleEditProposedDatesPost(app)).text();

          const stored = (await app.store.get(session.id))?.session;
          expect(stored?.proposedDates[0]?.clashes).toBeUndefined();
          expect(stored?.checkTimes).toEqual({});
          expect(html).toContain(CHECK_FAILED_ALERT);
          expect(html).toContain('Proposed date added');

          // After a reload nothing says that the attempt failed.
          const reloaded = await (await handleEditGet(app)).text();
          expect(reloaded).toContain('Schedule not checked');
          expect(reloaded).not.toContain('Schedule check failed');
        },
      );

      test('single add: a match without team identities has nothing to check, so no failure is reported', async () => {
        const { homeTeamIdentity: _home, guestTeamIdentity: _guest, ...session } = clashSession();
        const app = editApp({
          params: { id: session.id },
          headers: { 'HX-Request': 'true' },
          body: { proposedDateTime: '09/01/2026 08:00 pm' },
        });
        await app.store.create(session);

        const html = await (await handleEditProposedDatesPost(app)).text();

        expect(html).toContain('Proposed date added');
        expect(html).not.toContain('Schedule check failed');
      });

      test('single add without a partial update: the full page shows the notice, a reload does not', async () => {
        const session = clashSession();
        mockFetchMatches.mockRejectedValue(new ClickTTError('click-tt is down'));
        const app = editApp({
          params: { id: session.id },
          body: { proposedDateTime: '09/01/2026 08:00 pm' },
        });
        await app.store.create(session);

        const html = await (await handleEditProposedDatesPost(app)).text();

        expect(html).toContain('<html');
        expect(html).toContain(CHECK_FAILED_ALERT);
        const page = await (await handleEditGet(app)).text();
        expect(page).toContain('Schedule not checked');
        expect(page).not.toContain('Schedule check failed');
      });

      test('generator run: a failed scrape still saves the generated dates without clash data', async () => {
        const session = clashSession();
        session.originalMatchDateTime = '2026-09-02T16:00';
        session.proposedDates = [];
        session.status = 'Draft';
        mockFetchMatches.mockRejectedValue(new ClickTTError('click-tt is down'));
        const app = editApp({
          params: { id: session.id },
          headers: { 'HX-Request': 'true' },
          body: {
            generate: 'tuple',
            'time[]': ['8:00 pm'],
            fromDate: FROM_TOKEN,
            toDate: TO_TOKEN_ANCHOR,
          },
        });
        await app.store.create(session);
        const saveSpy = vi.spyOn(app.store, 'save');

        const html = await (await handleEditProposedDatesPost(app)).text();

        const stored = (await app.store.get(session.id))?.session;
        expect(stored?.proposedDates.length).toBeGreaterThan(0);
        expect(stored?.proposedDates.every((pd) => pd.clashes === undefined)).toBe(true);
        expect(saveSpy).toHaveBeenCalledTimes(1);
        expect(html).toContain(CHECK_FAILED_ALERT);
      });

      test('hand-entered session: never fetches and renders the "not checked" hint', async () => {
        const session = seedSession();
        const app = editApp({
          params: { id: session.id },
          headers: { 'HX-Request': 'true' },
          body: { proposedDateTime: '09/01/2026 08:00 pm' },
        });
        await app.store.create(session);

        const html = await (await handleEditProposedDatesPost(app)).text();

        expect(mockFetchMatches).not.toHaveBeenCalled();
        const stored = (await app.store.get(session.id))?.session;
        expect(stored?.proposedDates[0]?.clashes).toBeUndefined();
        expect(stored?.proposedDates[0]?.votable).toBe(true);
        expect(html).toContain('Schedule not checked');
      });

      describe('venue occupancy', () => {
        function occupancySession(overrides: Parameters<typeof aSession>[0] = {}): Postponement {
          return clashSession({ clubId: '33282', ...overrides });
        }

        test("single add: fetches the home club's meetings in the same pass and attaches the occupancy snapshot", async () => {
          const session = occupancySession();
          mockFetchMatches.mockResolvedValue([]);
          mockFetchClubMeetings.mockResolvedValue([
            {
              day: 'Di',
              date: '01.09.2026',
              time: '19:30',
              homeTeam: 'Ostermundigen',
              guestTeam: 'Köniz II',
              venueNumber: 1,
            },
          ]);
          const app = editApp({
            params: { id: session.id },
            headers: { 'HX-Request': 'true' },
            body: { proposedDateTime: '09/01/2026 08:00 pm' },
          });
          await app.store.create(session);

          const html = await (await handleEditProposedDatesPost(app)).text();

          // The occupancy fetch runs in parallel with the two team fetches,
          // deriving its season window from the home team's championship.
          expect(mockFetchClubMeetings).toHaveBeenCalledTimes(1);
          expect(mockFetchClubMeetings).toHaveBeenCalledWith('33282', '01.07.2026', '30.06.2027');
          const stored = (await app.store.get(session.id))?.session;
          expect(stored?.proposedDates).toHaveLength(1);
          expect(stored?.proposedDates[0]?.venueOccupancy).toEqual({
            count: 1,
            matches: [
              { homeTeam: 'Ostermundigen', opponent: 'Köniz II', start: '2026-09-01T19:30' },
            ],
          });
          // The clash snapshot still attaches in the same pass.
          expect(stored?.proposedDates[0]?.clashes).toEqual({ home: [], away: [] });
          // A single date carries no Venue Occupancy Limit, so a busy venue is no exception chip.
          expect(html).not.toMatch(VENUE_OCCUPANCY_SHOWN);
        });

        test.each([
          ['an upstream error', new ClickTTError('click-tt is down')],
          ['a timeout', new ClickTTTimeoutError('https://www.click-tt.ch/x', 10_000)],
        ])(
          'single add: a failed occupancy scrape still saves the date and still attaches the clash snapshot (%s)',
          async (_kind, failure) => {
            const session = occupancySession();
            mockFetchMatches.mockResolvedValue([
              {
                day: 'Di',
                date: '01.09.2026',
                time: '19:00',
                homeTeam: 'Home Team',
                guestTeam: 'Guest Team',
              },
            ]);
            mockFetchClubMeetings.mockRejectedValue(failure);
            const app = editApp({
              params: { id: session.id },
              headers: { 'HX-Request': 'true' },
              body: { proposedDateTime: '09/01/2026 08:00 pm' },
            });
            await app.store.create(session);
            const saveSpy = vi.spyOn(app.store, 'save');

            await handleEditProposedDatesPost(app);

            const stored = (await app.store.get(session.id))?.session;
            expect(stored?.proposedDates).toHaveLength(1);
            expect(stored?.proposedDates[0]?.venueOccupancy).toBeUndefined();
            expect(stored?.proposedDates[0]?.clashes).toEqual({
              home: [{ opponent: 'Guest Team', start: '2026-09-01T19:00' }],
              away: [{ opponent: 'Home Team', start: '2026-09-01T19:00' }],
            });
            expect(saveSpy).toHaveBeenCalledTimes(1);
          },
        );

        test('a club-id-less session (DEFAULT_CLUB_ID placeholder) never fires the occupancy fetch', async () => {
          const session = clashSession({ clubId: 'default-club' });
          mockFetchMatches.mockResolvedValue([]);
          const app = editApp({
            params: { id: session.id },
            headers: { 'HX-Request': 'true' },
            body: { proposedDateTime: '09/01/2026 08:00 pm' },
          });
          await app.store.create(session);

          const html = await (await handleEditProposedDatesPost(app)).text();

          expect(mockFetchClubMeetings).not.toHaveBeenCalled();
          const stored = (await app.store.get(session.id))?.session;
          expect(stored?.proposedDates[0]?.venueOccupancy).toBeUndefined();
          // clashes still attach: the session has team identities
          expect(stored?.proposedDates[0]?.clashes).toEqual({ home: [], away: [] });
          expect(html).toContain('<span class="chip-text">Venue occupancy not checked</span>');
        });

        test('a clean occupancy (zero count) renders no occupancy chip', async () => {
          const session = occupancySession();
          mockFetchMatches.mockResolvedValue([]);
          mockFetchClubMeetings.mockResolvedValue([
            {
              day: 'Fr',
              date: '05.09.2026',
              time: '10:00',
              homeTeam: 'Ostermundigen',
              guestTeam: 'Bern',
              venueNumber: 1,
            },
          ]);
          const app = editApp({
            params: { id: session.id },
            headers: { 'HX-Request': 'true' },
            body: { proposedDateTime: '09/01/2026 08:00 pm' },
          });
          await app.store.create(session);

          const html = await (await handleEditProposedDatesPost(app)).text();

          const stored = (await app.store.get(session.id))?.session;
          expect(stored?.proposedDates[0]?.venueOccupancy).toEqual({ count: 0, matches: [] });
          expect(html).not.toMatch(VENUE_OCCUPANCY_SHOWN);
        });

        test('a home championship without a season window skips the occupancy fetch, clashes still attach', async () => {
          const session = occupancySession({
            homeTeamIdentity: { ...identities.home, championship: 'Sommerliga' },
          });
          mockFetchMatches.mockResolvedValue([]);
          const app = editApp({
            params: { id: session.id },
            headers: { 'HX-Request': 'true' },
            body: { proposedDateTime: '09/01/2026 08:00 pm' },
          });
          await app.store.create(session);

          const html = await (await handleEditProposedDatesPost(app)).text();

          expect(mockFetchClubMeetings).not.toHaveBeenCalled();
          const stored = (await app.store.get(session.id))?.session;
          expect(stored?.proposedDates[0]?.venueOccupancy).toBeUndefined();
          expect(stored?.proposedDates[0]?.clashes).toEqual({ home: [], away: [] });
          expect(html).toContain('<span class="chip-text">Venue occupancy not checked</span>');
        });
      });
    });
  });

  test('answers a plain tuple submit with a malformed body with the full page and the error', async () => {
    const session = seedSession({ originalMatchDateTime: '2026-09-02T16:00' });
    const app = editApp({
      params: { id: session.id },
      body: {
        generate: 'tuple',
        // deliberately omit 'time[]'
      },
    });
    await app.store.create(session);

    const response = await handleEditProposedDatesPost(app);
    const html = await response.text();

    expect(response.status).toBe(400);
    expect(html).toContain('<html');
    expect(html).toContain('Enter the date and time as MM/DD/YYYY hh:mm am');
    const stored = (await app.store.get(session.id))?.session;
    expect(stored?.proposedDates).toHaveLength(0);
  });

  describe('generator date-window validation', () => {
    function windowSession(overrides: Parameters<typeof aSession>[0] = {}): Postponement {
      return seedSession({
        originalMatchDateTime: '2026-09-02T16:00',
        proposedDates: [],
        status: 'Draft',
        ...overrides,
      });
    }

    test('fromDate before today: redraws the partial with the from-field error, no write', async () => {
      const session = windowSession();
      const app = editApp({
        params: { id: session.id },
        headers: { 'HX-Request': 'true' },
        body: {
          generate: 'tuple',
          'time[]': ['8:00 pm'],
          fromDate: '08/01/2026',
          toDate: '09/15/2026',
        },
      });
      await app.store.create(session);

      const response = await handleEditProposedDatesPost(app);
      const html = await response.text();

      expect(response.status).toBe(400);
      expect(html).toContain('Date must be today or later');
      expect(html).toMatch(/id="fromDate"[^>]*aria-invalid="true"/);
      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.proposedDates).toHaveLength(0);
    });

    test('toDate on or before fromDate: redraws the partial with the to-field error', async () => {
      const session = windowSession();
      const app = editApp({
        params: { id: session.id },
        headers: { 'HX-Request': 'true' },
        body: {
          generate: 'tuple',
          'time[]': ['8:00 pm'],
          fromDate: '09/01/2026',
          toDate: '09/01/2026',
        },
      });
      await app.store.create(session);

      const response = await handleEditProposedDatesPost(app);
      const html = await response.text();

      expect(response.status).toBe(400);
      expect(html).toContain(
        'Date must be after &#39;From&#39; and at most 4 weeks after the original match',
      );
      expect(html).toMatch(/id="toDate"[^>]*aria-invalid="true"/);
    });

    test('toDate beyond the anchor-based cap: redraws the partial with the to-field error', async () => {
      const session = windowSession();
      const app = editApp({
        params: { id: session.id },
        headers: { 'HX-Request': 'true' },
        body: {
          generate: 'tuple',
          'time[]': ['8:00 pm'],
          fromDate: '09/01/2026',
          toDate: '10/15/2026',
        },
      });
      await app.store.create(session);

      const response = await handleEditProposedDatesPost(app);
      const html = await response.text();

      expect(response.status).toBe(400);
      expect(html).toContain(
        'Date must be after &#39;From&#39; and at most 4 weeks after the original match',
      );
    });

    test('toDate on or before fromDate without an anchor: redraws with the no-anchor to-field error', async () => {
      const { originalMatchDateTime: _anchor, ...session } = windowSession();
      const app = editApp({
        params: { id: session.id },
        headers: { 'HX-Request': 'true' },
        body: {
          generate: 'tuple',
          'time[]': ['8:00 pm'],
          fromDate: '09/01/2026',
          toDate: '09/01/2026',
        },
      });
      await app.store.create(session);

      const response = await handleEditProposedDatesPost(app);
      const html = await response.text();

      expect(response.status).toBe(400);
      expect(html).toContain('Date must be after &#39;From&#39; and at most 4 weeks from today');
    });

    test('toDate beyond the today-based cap without an anchor: redraws with the no-anchor to-field error', async () => {
      const { originalMatchDateTime: _anchor, ...session } = windowSession();
      const app = editApp({
        params: { id: session.id },
        headers: { 'HX-Request': 'true' },
        body: {
          generate: 'tuple',
          'time[]': ['8:00 pm'],
          fromDate: '09/01/2026',
          toDate: '10/15/2026',
        },
      });
      await app.store.create(session);

      const response = await handleEditProposedDatesPost(app);
      const html = await response.text();

      expect(response.status).toBe(400);
      expect(html).toContain('Date must be after &#39;From&#39; and at most 4 weeks from today');
    });

    test('answers a plain tuple submit from before today with the full page and the error', async () => {
      const session = windowSession();
      const app = editApp({
        params: { id: session.id },
        body: {
          generate: 'tuple',
          'time[]': ['8:00 pm'],
          fromDate: '08/01/2026',
          toDate: '09/15/2026',
        },
      });
      await app.store.create(session);

      const response = await handleEditProposedDatesPost(app);
      const html = await response.text();

      expect(response.status).toBe(400);
      expect(html).toContain('<html');
      expect(html).toMatch(/id="fromDate"[^>]*aria-invalid="true"/);
    });
  });

  describe('partial (HX-Request) fragment rendering', () => {
    const partialHeaders = { 'HX-Request': 'true' };

    test('players: renders the team section with an empty error-container on success', async () => {
      const session = seedSession({ status: 'Voting' });
      const app = editApp({
        params: { id: session.id },
        headers: partialHeaders,
        body: { playerName: 'Alice' },
      });
      await app.store.create(session);

      const html = await (await handleEditPlayersPost(app)).text();

      expect(html).toContain('<div id="team-management"');
      // The closed "Players" disclosure stays open on the response, so the new name is in view.
      expect(html).toContain('<details id="players" class="edit-section" open="">');
      expect(html).toContain('Alice');
      expect(html).toContain('id="error-container" hx-swap-oob="true"');
      // No proposed dates → no vote-dots rail is rendered.
      expect(html).not.toContain('class="vote-dots"');
      expect(html).not.toContain('error padding white-text');
      expect(html).not.toContain('Your team votes');
      // The success outcome is announced once via the shared OOB status element.
      expect(html).toContain(
        '<p id="clipboard-status" class="visually-hidden" role="status" hx-swap-oob="true">Player added</p>',
      );
    });

    test('players: renders the error-container and keeps the invalid input on failure', async () => {
      const session = seedSession({ status: 'Voting' });
      const app = editApp({
        params: { id: session.id },
        headers: partialHeaders,
        body: { playerName: '' },
      });
      await app.store.create(session);

      const response = await handleEditPlayersPost(app);
      const html = await response.text();
      expect(response.status).toBe(400);
      expect(html).toContain('id="error-container" hx-swap-oob="true"');
      expect(html).toContain('Player name is required');
      expect(html).toContain('invalid');
      expect(html).toContain('<details id="players" class="edit-section" open="">');
      // Errors stay in the error container; the status element is not touched.
      expect(html).not.toContain('id="clipboard-status"');
    });

    test('players: shows the missing-name error on the away form when the name field is absent', async () => {
      const session = seedSession({ status: 'Voting' });
      const app = editApp({
        params: { id: session.id },
        headers: partialHeaders,
        body: { teamId: 'away' },
      });
      await app.store.create(session);

      const response = await handleEditPlayersPost(app);
      const html = await response.text();
      expect(response.status).toBe(400);
      expect(html).toContain('id="playerNameAway-error"');
    });

    test('players: refuses a whitespace-only name and saves no player', async () => {
      const session = seedSession({ status: 'Voting' });
      const app = editApp({
        params: { id: session.id },
        headers: partialHeaders,
        body: { playerName: '   ' },
      });
      await app.store.create(session);

      const response = await handleEditPlayersPost(app);
      expect(response.status).toBe(400);
      expect(await response.text()).toContain('Player name is required');
      expect((await app.store.get(session.id))?.session.players).toEqual(session.players);
    });

    test('players: refuses a name already on the team in another letter case, at the field', async () => {
      const session = seedSession({
        status: 'Voting',
        players: [aPlayer({ name: 'Anna Meier', teamId: 'home' })],
      });
      const app = editApp({
        params: { id: session.id },
        headers: partialHeaders,
        body: { playerName: 'anna meier', teamId: 'home' },
      });
      await app.store.create(session);

      const response = await handleEditPlayersPost(app);
      const html = await response.text();

      expect(response.status).toBe(400);
      expect((await app.store.get(session.id))?.session.players).toEqual(session.players);
      expect(html).toContain('<details id="players" class="edit-section" open="">');
      expect(html).toMatch(
        /<input [^>]*id="playerName"[^>]* value="anna meier"[^>]* aria-invalid="true" aria-describedby="playerName-error"/,
      );
      expect(html).toContain(
        '<span id="playerName-error" class="error" role="alert">Player name is already on this team</span>',
      );
      expect(html).not.toContain('id="playerNameAway-error"');
    });

    test('players: words the taken-name error in German', async () => {
      const session = seedSession({ status: 'Voting', players: [aPlayer({ name: 'Anna Meier' })] });
      const app = editApp({
        params: { id: session.id },
        headers: partialHeaders,
        body: { playerName: 'Anna Meier' },
        locale: 'de-CH',
      });
      await app.store.create(session);

      expect(await (await handleEditPlayersPost(app)).text()).toContain(
        '>Spielername ist schon in der Mannschaft</span>',
      );
    });

    test('players: a new Player takes their place in the alphabet, in the update and after a reload', async () => {
      const session = seedSession({
        players: [aPlayer({ id: 'p1', name: 'Carla' }), aPlayer({ id: 'p2', name: 'Anna' })],
        proposedDates: [aProposedDate()],
      });
      const app = editApp({
        params: { id: session.id },
        headers: partialHeaders,
        body: { playerName: 'Bruno' },
      });
      await app.store.create(session);

      const partial = await (await handleEditPlayersPost(app)).text();
      const reload = editApp({ params: { id: session.id }, store: app.store });
      const fullPage = await (await handleEditGet(reload)).text();

      for (const html of [partial, fullPage]) {
        expect(html).toContain('<li>Anna</li><li>Bruno</li><li>Carla</li>');
        // The vote dots follow the roster.
        const dots = /<ul class="vote-dots-list".*?<\/ul>/s.exec(html)?.[0] ?? '';
        expect(dots).toMatch(/Anna.*Bruno.*Carla/s);
      }
    });

    // Spec review 8 (story 69): the message follows the UI language.
    test('players: words the missing-name error in the UI language', async () => {
      const session = seedSession({ status: 'Voting' });
      const app = editApp({
        params: { id: session.id },
        headers: partialHeaders,
        body: { playerName: ' ' },
        locale: 'de-CH',
      });
      await app.store.create(session);

      expect(await (await handleEditPlayersPost(app)).text()).toContain('Spielername fehlt');
    });

    test('players: a missing player name is rendered as an empty field on a partial failure', async () => {
      const session = seedSession({ status: 'Voting' });
      const app = editApp({ params: { id: session.id }, headers: partialHeaders, body: {} });
      await app.store.create(session);

      const response = await handleEditPlayersPost(app);
      const html = await response.text();
      expect(response.status).toBe(400);
      expect(html).toContain('id="error-container" hx-swap-oob="true"');
      expect(html).toContain('id="playerName-error"');
      expect(html).toContain('id="playerName" name="playerName" value=""');
    });

    test('proposed dates: renders the section and a success toast on success', async () => {
      const session = seedSession();
      const app = editApp({
        params: { id: session.id },
        headers: partialHeaders,
        body: { proposedDateTime: '09/01/2026 08:00 pm' },
      });
      await app.store.create(session);

      const html = await (await handleEditProposedDatesPost(app)).text();

      expect(html).toContain('<div id="proposed-dates-management"');
      expect(html).toContain('<p class="mt-2">Proposed date added</p>');
      expect(html).toContain('<article class="date-row');
      // The success outcome is announced once via the shared OOB status element.
      expect(html).toContain(
        '<p id="clipboard-status" class="visually-hidden" role="status" hx-swap-oob="true">Proposed date added</p>',
      );
      // The re-rendered generator keeps a populated (never empty) From/To
      // range formatted as locale tokens — today and today+4w for an anchorless
      // session under the fixed test clock.
      expect(html).toContain('id="fromDate" type="text" name="fromDate" value="08/25/2026"');
      expect(html).toContain('id="toDate" type="text" name="toDate" value="09/22/2026"');
    });

    test('proposed dates: renders the error-container on an invalid datetime', async () => {
      const session = seedSession();
      const app = editApp({
        params: { id: session.id },
        headers: partialHeaders,
        body: { proposedDateTime: 'not-a-date' },
      });
      await app.store.create(session);

      const response = await handleEditProposedDatesPost(app);
      const html = await response.text();
      expect(response.status).toBe(400);
      expect(html).toContain('id="error-container" hx-swap-oob="true"');
      expect(html).toContain('invalid');
      expect(html).toContain('id="fromDate" type="text" name="fromDate" value="08/25/2026"');
      expect(html).toContain('id="toDate" type="text" name="toDate" value="09/22/2026"');
      // Errors stay in the error container; the status element is not touched.
      expect(html).not.toContain('id="clipboard-status"');
    });

    test.each([
      ['en-US', 'Enter the date and time as MM/DD/YYYY hh:mm am'],
      ['de-CH', 'Gib Datum und Uhrzeit als TT.MM.JJJJ HH:mm ein'],
    ] as const)(
      'proposed dates: an invalid datetime names the expected format (%s)',
      async (locale, message) => {
        const session = seedSession();
        const app = editApp({
          params: { id: session.id },
          headers: partialHeaders,
          body: { proposedDateTime: 'not-a-date' },
          locale,
        });
        await app.store.create(session);

        const html = await (await handleEditProposedDatesPost(app)).text();

        expect(html).toContain(`>${message}</`);
      },
    );

    test.each([
      ['en-US', 'Enter the date as MM/DD/YYYY'],
      ['de-CH', 'Gib das Datum als TT.MM.JJJJ ein'],
    ] as const)(
      'proposed dates: an invalid generator From date names the date format (%s)',
      async (locale, message) => {
        const session = seedSession({ originalMatchDateTime: '2026-09-02T16:00', status: 'Draft' });
        const app = editApp({
          params: { id: session.id },
          headers: partialHeaders,
          body: {
            generate: 'tuple',
            'time[]': ['', '', '', '', '', '', ''],
            fromDate: 'not-a-date',
            toDate: 'not-a-date',
          },
          locale,
        });
        await app.store.create(session);

        const html = await (await handleEditProposedDatesPost(app)).text();

        expect(html).toContain('id="fromDate-error"');
        expect(html).toContain(`>${message}</span>`);
      },
    );
  });

  describe('handleConfirmDatePost', () => {
    test('confirms a votable date and locks the session', async () => {
      const session = seedSession({
        status: 'Voting',
        proposedDates: [aProposedDate({ id: 'pd-1', votable: true, accepted: true })],
      });
      const app = editApp({ params: { id: session.id }, queries: { proposedDateId: 'pd-1' } });
      await app.store.create(session);

      await handleConfirmDatePost(app);

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.status).toBe('Confirmed');
      expect(stored?.confirmedProposedDateId).toBe('pd-1');
    });

    test('is a no-op for a date that is not votable', async () => {
      const session = seedSession({
        status: 'Voting',
        proposedDates: [aProposedDate({ id: 'pd-1', votable: false })],
      });
      const app = editApp({ params: { id: session.id }, queries: { proposedDateId: 'pd-1' } });
      await app.store.create(session);

      await handleConfirmDatePost(app);

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.status).toBe('Voting');
      expect(stored?.confirmedProposedDateId).toBeUndefined();
    });

    test('is idempotent: confirming the same date again keeps the locked state', async () => {
      const session = seedSession({
        status: 'Confirmed',
        confirmedProposedDateId: 'pd-1',
        proposedDates: [aProposedDate({ id: 'pd-1', votable: true, accepted: true })],
      });
      const app = editApp({ params: { id: session.id }, queries: { proposedDateId: 'pd-1' } });
      await app.store.create(session);

      await handleConfirmDatePost(app);

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.status).toBe('Confirmed');
      expect(stored?.confirmedProposedDateId).toBe('pd-1');
    });

    test('confirming a clashing date renders the inline warning and moves to Confirmed', async () => {
      const session = seedSession({
        status: 'Voting',
        proposedDates: [
          aProposedDate({
            id: 'pd-1',
            votable: true,
            accepted: true,
            clashes: { home: [{ opponent: 'Thun', start: '2025-09-01T18:00' }], away: [] },
          }),
        ],
      });
      const app = editApp({
        params: { id: session.id },
        queries: { proposedDateId: 'pd-1' },
        headers: { 'HX-Request': 'true' },
      });
      await app.store.create(session);

      const html = await (await handleConfirmDatePost(app)).text();

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.status).toBe('Confirmed');
      expect(stored?.confirmedProposedDateId).toBe('pd-1');
      expect(html).toContain('A scheduled match clashes with this date.');
      // The clash warning is the single polite status announcement; the plain
      // confirmation is not also announced.
      expect(html).toContain(
        '<p id="clipboard-status" class="visually-hidden" role="status" hx-swap-oob="true">A scheduled match clashes with this date.</p>',
      );
      expect(html).not.toContain(
        '<p id="clipboard-status" class="visually-hidden" role="status" hx-swap-oob="true">Date confirmed</p>',
      );
    });

    test('confirming a clash-free date renders no warning', async () => {
      const session = seedSession({
        status: 'Voting',
        proposedDates: [
          aProposedDate({
            id: 'pd-1',
            votable: true,
            accepted: true,
            clashes: { home: [], away: [] },
          }),
        ],
      });
      const app = editApp({
        params: { id: session.id },
        queries: { proposedDateId: 'pd-1' },
        headers: { 'HX-Request': 'true' },
      });
      await app.store.create(session);

      const html = await (await handleConfirmDatePost(app)).text();

      expect(html).not.toContain('A scheduled match clashes with this date.');
      expect(html).toContain(
        '<p id="clipboard-status" class="visually-hidden" role="status" hx-swap-oob="true">Date confirmed</p>',
      );
    });

    test('judges the warning from the date found via confirmedProposedDateId, not the query', async () => {
      const session = seedSession({
        status: 'Voting',
        proposedDates: [
          aProposedDate({
            id: 'pd-clashing',
            votable: true,
            accepted: true,
            clashes: { home: [{ opponent: 'Thun', start: '2025-09-01T18:00' }], away: [] },
          }),
          aProposedDate({
            id: 'pd-clean',
            votable: true,
            accepted: true,
            clashes: { home: [], away: [] },
          }),
        ],
      });
      const app = editApp({
        params: { id: session.id },
        queries: { proposedDateId: 'pd-clean' },
        headers: { 'HX-Request': 'true' },
      });
      await app.store.create(session);

      const html = await (await handleConfirmDatePost(app)).text();

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.confirmedProposedDateId).toBe('pd-clean');
      expect(html).not.toContain('A scheduled match clashes with this date.');
    });

    test('renders the partial with the reopen control and no confirm control when partial', async () => {
      const session = seedSession({
        status: 'Voting',
        proposedDates: [aProposedDate({ id: 'pd-1', votable: true, accepted: true })],
      });
      const app = editApp({
        params: { id: session.id },
        queries: { proposedDateId: 'pd-1' },
        headers: { 'HX-Request': 'true' },
      });
      await app.store.create(session);

      const html = await (await handleConfirmDatePost(app)).text();

      expect(html).toContain(
        `hx-post="/edit/${session.id}/reopen?organizerPassword=${ORGANIZER_PASSWORD}"`,
      );
      expect(html).not.toContain('proposed-date-confirm');
      expect(html).toContain('<span>Status: Confirmed</span>');
      expect(html).toContain(
        '<li>Export the date to your calendar.</li><li>To change the date, reopen the postponement.</li>',
      );
      expect(html.match(/id="status-chip"/g)).toHaveLength(1);
      // The confirmed date leads as the h1; with no other date there is no date list.
      expect(html).not.toContain('<article class="date-row');
      // The confirmed outcome is announced via the shared OOB status element.
      expect(html).toContain(
        '<p id="clipboard-status" class="visually-hidden" role="status" hx-swap-oob="true">Date confirmed</p>',
      );
    });

    test('re-renders the page head out of band because the status changed', async () => {
      const session = seedSession({
        status: 'Voting',
        homeTeam: 'Home Team',
        guestTeam: 'Guest Team',
        originalMatchDateTime: '2026-09-02T16:00',
        proposedDates: [aProposedDate({ id: 'pd-1', votable: true, accepted: true })],
      });
      const app = editApp({
        params: { id: session.id },
        queries: { proposedDateId: 'pd-1' },
        headers: { 'HX-Request': 'true' },
      });
      await app.store.create(session);

      const html = await (await handleConfirmDatePost(app)).text();

      expect(html).toMatch(
        /<header id="edit-head" class="edit-head" hx-swap-oob="true">\s*<h1>Mo September 1 8:00 PM 2025<\/h1>\s*<p class="edit-head-matchup">Home Team vs Guest Team<\/p>\s*<div class="edit-head-meta">\s*<span>Originally We September 2 4:00 PM 2026<\/span>\s*<button type="button" id="status-chip" class="chip" [^>]*><span>Status: Confirmed<\/span>/,
      );
      expect(html).not.toContain('class="bookmark-line"');
    });

    test('confirming with a missing proposedDateId is a no-op (no save, voting stays unlocked)', async () => {
      const session = seedSession({
        status: 'Voting',
        proposedDates: [aProposedDate({ id: 'pd-1', votable: true })],
      });
      const app = editApp({ params: { id: session.id }, headers: { 'HX-Request': 'true' } });
      await app.store.create(session);
      const saveSpy = vi.spyOn(app.store, 'save');

      const html = await (await handleConfirmDatePost(app)).text();

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.status).toBe('Voting');
      expect(stored?.confirmedProposedDateId).toBeUndefined();
      expect(saveSpy).not.toHaveBeenCalled();
      expect(html).toContain(
        '<p id="clipboard-status" class="visually-hidden" role="status" hx-swap-oob="true">You can confirm a date once the opponent captain has accepted it and neither side has hidden it.</p>',
      );
    });

    test('is a no-op for a date that is not accepted and announces the feedback', async () => {
      const session = seedSession({
        status: 'Voting',
        proposedDates: [aProposedDate({ id: 'pd-1', votable: true, accepted: false })],
      });
      const app = editApp({
        params: { id: session.id },
        queries: { proposedDateId: 'pd-1' },
        headers: { 'HX-Request': 'true' },
      });
      await app.store.create(session);
      const saveSpy = vi.spyOn(app.store, 'save');

      const html = await (await handleConfirmDatePost(app)).text();

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.status).toBe('Voting');
      expect(stored?.confirmedProposedDateId).toBeUndefined();
      expect(saveSpy).not.toHaveBeenCalled();
      expect(html).toContain(
        '<p id="clipboard-status" class="visually-hidden" role="status" hx-swap-oob="true">You can confirm a date once the opponent captain has accepted it and neither side has hidden it.</p>',
      );
      expect(html).not.toContain('Date confirmed');
    });

    test('is a no-op for a date the opponent made non-votable and announces the feedback', async () => {
      const session = seedSession({
        status: 'Voting',
        proposedDates: [
          aProposedDate({ id: 'pd-1', votable: true, accepted: true, opponentVotable: false }),
        ],
      });
      const app = editApp({
        params: { id: session.id },
        queries: { proposedDateId: 'pd-1' },
        headers: { 'HX-Request': 'true' },
      });
      await app.store.create(session);

      const html = await (await handleConfirmDatePost(app)).text();

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.status).toBe('Voting');
      expect(stored?.confirmedProposedDateId).toBeUndefined();
      expect(html).toContain(
        '<p id="clipboard-status" class="visually-hidden" role="status" hx-swap-oob="true">You can confirm a date once the opponent captain has accepted it and neither side has hidden it.</p>',
      );
    });

    test('does not replace a confirmed date when a direct request targets another eligible date', async () => {
      const session = seedSession({
        status: 'Confirmed',
        confirmedProposedDateId: 'pd-1',
        proposedDates: [
          aProposedDate({ id: 'pd-1', votable: true, opponentVotable: true, accepted: true }),
          aProposedDate({ id: 'pd-2', votable: true, opponentVotable: true, accepted: true }),
        ],
      });
      const app = editApp({
        params: { id: session.id },
        queries: { proposedDateId: 'pd-2' },
      });
      await app.store.create(session);
      const saveSpy = vi.spyOn(app.store, 'save');

      const response = await handleConfirmDatePost(app);
      const html = await response.text();

      const stored = (await app.store.get(session.id))?.session;
      expect(response.status).toBe(200);
      expect(stored?.status).toBe('Confirmed');
      expect(stored?.confirmedProposedDateId).toBe('pd-1');
      expect(saveSpy).not.toHaveBeenCalled();
      expect(html).toContain(
        '<p id="clipboard-status" class="visually-hidden" role="status">You can confirm a date once the opponent captain has accepted it and neither side has hidden it.</p>',
      );
      expect(html).not.toContain('Date confirmed');
    });
  });

  describe('handleProposedDateDeletePost', () => {
    test('removes the date and its votes', async () => {
      const session = seedSession({
        status: 'Voting',
        players: [aPlayer({ id: 'player-1' })],
        proposedDates: [aProposedDate({ id: 'pd-1' }), aProposedDate({ id: 'pd-2' })],
        votes: [aVote({ proposedDateId: 'pd-1', participantId: 'player-1', type: 'Yes' })],
      });
      const app = editApp({ params: { id: session.id }, queries: { proposedDateId: 'pd-1' } });
      await app.store.create(session);

      await handleProposedDateDeletePost(app);

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.proposedDates.map((pd) => pd.id)).toEqual(['pd-2']);
      expect(stored?.votes).toHaveLength(0);
    });

    test('renders the partial with the remaining date-management controls when partial', async () => {
      const session = seedSession({
        status: 'Voting',
        proposedDates: [
          aProposedDate({ id: 'pd-1', votable: true }),
          aProposedDate({ id: 'pd-2', votable: false }),
        ],
      });
      const app = editApp({
        params: { id: session.id },
        queries: { proposedDateId: 'pd-1' },
        headers: { 'HX-Request': 'true' },
      });
      await app.store.create(session);

      const html = await (await handleProposedDateDeletePost(app)).text();

      expect(html).toContain('<div id="proposed-dates-management"');
      expect(html).not.toContain('proposedDateId=pd-1');
      expect(html).toContain('proposedDateId=pd-2');
      // The deleted outcome is announced via the shared OOB status element.
      expect(html).toContain(
        '<p id="clipboard-status" class="visually-hidden" role="status" hx-swap-oob="true">Proposed date deleted</p>',
      );
    });

    test('deleting the last date returns to the Draft view and re-sends the page head', async () => {
      const session = seedSession({
        status: 'Voting',
        proposedDates: [aProposedDate({ id: 'pd-1', votable: true })],
      });
      const app = editApp({
        params: { id: session.id },
        queries: { proposedDateId: 'pd-1' },
        headers: { 'HX-Request': 'true' },
      });
      await app.store.create(session);

      const html = await (await handleProposedDateDeletePost(app)).text();

      expect((await app.store.get(session.id))?.session.status).toBe('Draft');
      expect(html).toContain('<span>Status: Draft</span>');
      expect(html).toContain('<header id="edit-head" class="edit-head" hx-swap-oob="true">');
      expect(html).toContain('<h2>Generate proposed dates</h2>');
      expect(html).not.toContain('Sharing links');
    });

    test('deleting with a missing proposedDateId is a no-op', async () => {
      const session = seedSession({
        status: 'Voting',
        proposedDates: [aProposedDate({ id: 'pd-1', votable: true })],
      });
      const app = editApp({ params: { id: session.id }, headers: { 'HX-Request': 'true' } });
      await app.store.create(session);
      const saveSpy = vi.spyOn(app.store, 'save');

      const html = await (await handleProposedDateDeletePost(app)).text();

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.proposedDates).toHaveLength(1);
      expect(saveSpy).not.toHaveBeenCalled();
      expect(html).toContain(
        '<p id="clipboard-status" class="visually-hidden" role="status" hx-swap-oob="true">Proposed date deleted</p>',
      );
    });

    test.each(['confirmed-date', 'other-date'])(
      'rejects deleting %s while Confirmed',
      async (proposedDateId) => {
        await expectConfirmedChangeRejected(handleProposedDateDeletePost, {
          queries: { proposedDateId },
        });
      },
    );
  });

  describe('handleProposedDateVisibilityPost', () => {
    test('flips the votable flag on for a closed date', async () => {
      const session = seedSession({
        status: 'Voting',
        proposedDates: [aProposedDate({ id: 'pd-1', votable: false })],
      });
      const app = editApp({
        params: { id: session.id },
        queries: { proposedDateId: 'pd-1', votable: 'true' },
      });
      await app.store.create(session);

      await handleProposedDateVisibilityPost(app);

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.proposedDates[0]?.votable).toBe(true);
    });

    test('flips the votable flag off for an open date', async () => {
      const session = seedSession({
        status: 'Voting',
        proposedDates: [aProposedDate({ id: 'pd-1', votable: true })],
      });
      const app = editApp({
        params: { id: session.id },
        queries: { proposedDateId: 'pd-1', votable: 'false' },
      });
      await app.store.create(session);

      await handleProposedDateVisibilityPost(app);

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.proposedDates[0]?.votable).toBe(false);
    });

    test('renders the partial with the updated switch state when partial', async () => {
      const session = seedSession({
        status: 'Voting',
        proposedDates: [aProposedDate({ id: 'pd-1', votable: false })],
      });
      const app = editApp({
        params: { id: session.id },
        queries: { proposedDateId: 'pd-1', votable: 'true' },
        headers: { 'HX-Request': 'true' },
      });
      await app.store.create(session);

      const html = await (await handleProposedDateVisibilityPost(app)).text();

      expect(html).toContain('<div id="proposed-dates-management"');
      expect(html).toContain('proposed-date-visibility?proposedDateId=pd-1&amp;votable=false');
      expect(html).toContain('proposed-date-confirm?proposedDateId=pd-1');
      expect(html).toContain(
        '<p id="clipboard-status" class="visually-hidden" role="status" hx-swap-oob="true">Date shown</p>',
      );
    });

    test.each([
      ['hiding the last visible date adds the step', false, true, 'false', true],
      ['showing the first date drops the step', false, false, 'true', false],
    ])('%s "Show a date." in the head', async (_case, other, votable, query, stepShown) => {
      const session = seedSession({
        status: 'Voting',
        proposedDates: [
          aProposedDate({ id: 'pd-1', votable }),
          aProposedDate({ id: 'pd-2', votable: other }),
        ],
      });
      const app = editApp({
        params: { id: session.id },
        queries: { proposedDateId: 'pd-1', votable: query },
        headers: { 'HX-Request': 'true' },
      });
      await app.store.create(session);

      const html = await (await handleProposedDateVisibilityPost(app)).text();

      expect(html).toContain('<header id="edit-head" class="edit-head" hx-swap-oob="true">');
      expect(html.includes('<li>Show a date.</li>')).toBe(stepShown);
      // A collapsed "How it works" stays as it is.
      expect(html).not.toContain('id="organizer-workflow"');
    });

    test('hiding one of several visible dates leaves the head alone', async () => {
      const session = seedSession({
        status: 'Voting',
        proposedDates: [aProposedDate({ id: 'pd-1' }), aProposedDate({ id: 'pd-2' })],
      });
      const app = editApp({
        params: { id: session.id },
        queries: { proposedDateId: 'pd-1', votable: 'false' },
        headers: { 'HX-Request': 'true' },
      });
      await app.store.create(session);

      const html = await (await handleProposedDateVisibilityPost(app)).text();

      expect(html).not.toContain('id="edit-head"');
    });

    test('updating visibility with a missing proposedDateId is a no-op', async () => {
      const session = seedSession({
        status: 'Voting',
        proposedDates: [aProposedDate({ id: 'pd-1', votable: true })],
      });
      const app = editApp({
        params: { id: session.id },
        queries: { votable: 'false' },
        headers: { 'HX-Request': 'true' },
      });
      await app.store.create(session);

      const html = await (await handleProposedDateVisibilityPost(app)).text();

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.proposedDates[0]?.votable).toBe(true);
      expect(html).toContain(
        '<p id="clipboard-status" class="visually-hidden" role="status" hx-swap-oob="true">Date hidden</p>',
      );
    });

    test.each([
      ['hiding', 'confirmed-date', 'false'],
      ['showing', 'other-date', 'true'],
    ])('rejects %s a date while Confirmed', async (_action, proposedDateId, votable) => {
      await expectConfirmedChangeRejected(handleProposedDateVisibilityPost, {
        queries: { proposedDateId, votable },
      });
    });
  });

  describe('handleReopenPost', () => {
    test('reopens a confirmed session: Voting, count + 1, history, votes, and flags kept', async () => {
      const session = seedSession({
        status: 'Confirmed',
        reopenCount: 0,
        confirmedProposedDateId: 'pd-1',
        players: [aPlayer({ id: 'player-1' })],
        proposedDates: [
          aProposedDate({ id: 'pd-1', votable: true }),
          aProposedDate({ id: 'pd-2', votable: false }),
        ],
        votes: [aVote({ proposedDateId: 'pd-1', participantId: 'player-1', type: 'Yes' })],
      });
      const app = editApp({ params: { id: session.id } });
      await app.store.create(session);

      await handleReopenPost(app);

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.status).toBe('Voting');
      expect(stored?.reopenCount).toBe(1);
      expect(stored?.confirmedProposedDateId).toBe('pd-1');
      expect(stored?.proposedDates).toEqual(session.proposedDates);
      expect(stored?.votes).toEqual(session.votes);
    });

    test('renders the partial with the date-management controls and reopen count when partial', async () => {
      const session = seedSession({
        status: 'Confirmed',
        reopenCount: 0,
        confirmedProposedDateId: 'pd-1',
        proposedDates: [aProposedDate({ id: 'pd-1', votable: true })],
      });
      const app = editApp({ params: { id: session.id }, headers: { 'HX-Request': 'true' } });
      await app.store.create(session);

      const html = await (await handleReopenPost(app)).text();

      expect(html).toContain(
        `hx-post="/edit/${session.id}/proposed-date-confirm?proposedDateId=pd-1&amp;organizerPassword=${ORGANIZER_PASSWORD}"`,
      );
      expect(html).toContain('Times reopened: 1');
      expect(html).toContain('<span>Status: Voting</span>');
      expect(html).toContain('<li>Confirm an accepted date.</li>');
      expect(html.match(/id="status-chip"/g)).toHaveLength(1);
      expect(html).toContain(
        '<p id="clipboard-status" class="visually-hidden" role="status" hx-swap-oob="true">Postponement reopened</p>',
      );
      expect(html).not.toContain(`hx-post="/edit/${session.id}/reopen"`);
    });
  });

  describe('handleRefreshClashesPost', () => {
    const identities = {
      home: { championship: 'MTTV 26/27', group: '219397', teamtable: '1732195' },
      away: { championship: 'MTTV 26/27', group: '219397', teamtable: '1732193' },
    };

    function checkedSession(): Postponement {
      return seedSession({
        homeTeam: 'Home Team',
        guestTeam: 'Guest Team',
        homeTeamIdentity: identities.home,
        guestTeamIdentity: identities.away,
        proposedDates: [
          aProposedDate({
            id: 'pd-1',
            clashes: { home: [{ opponent: 'Old Opp', start: '2025-09-01T08:00' }], away: [] },
          }),
        ],
      });
    }

    // Spec review 1: a stale Voting tab must not re-check (and close dates of) a Confirmed Postponement.
    test('rejects a re-check while Confirmed without scraping', async () => {
      await expectConfirmedChangeRejected(handleRefreshClashesPost, {});
      expect(mockFetchMatches).not.toHaveBeenCalled();
    });

    test('re-fetches both schedules, recomputes all clashes, replaces the stored snapshot, and saves once', async () => {
      const session = checkedSession();
      mockFetchMatches.mockResolvedValue([
        {
          day: 'Mo',
          date: '01.09.2025',
          time: '19:00',
          homeTeam: 'Home Team',
          guestTeam: 'Guest Team',
        },
      ]);
      const app = editApp({ params: { id: session.id }, headers: { 'HX-Request': 'true' } });
      await app.store.create(session);
      const saveSpy = vi.spyOn(app.store, 'save');

      const html = await (await handleRefreshClashesPost(app)).text();

      expect(mockFetchMatches).toHaveBeenCalledTimes(2);
      expect(mockFetchMatches).toHaveBeenCalledWith('MTTV 26/27', '219397', '1732195');
      expect(mockFetchMatches).toHaveBeenCalledWith('MTTV 26/27', '219397', '1732193');
      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.proposedDates[0]?.clashes).toEqual({
        home: [{ opponent: 'Guest Team', start: '2025-09-01T19:00' }],
        away: [{ opponent: 'Home Team', start: '2025-09-01T19:00' }],
      });
      // The manual refresh re-attaches the clash snapshot but never touches votable.
      expect(stored?.proposedDates[0]?.votable).toBe(true);
      expect(saveSpy).toHaveBeenCalledTimes(1);
      // The refreshed rows render immediately, without a failure notice.
      expect(html).toContain('<li>7:00 PM vs Guest Team</li>');
      expect(html).not.toContain('showing the previous results');
      // A successful refresh announces a short polite status.
      expect(html).toContain(
        '<p id="clipboard-status" class="visually-hidden" role="status" hx-swap-oob="true">Schedule check refreshed</p>',
      );
    });

    test.each([
      ['transient', new ClickTTError('click-tt is down')],
      ['non-transient', new Error('unexpected markup')],
    ])(
      'a failed refresh (%s) keeps the previous snapshot, saves nothing and says so',
      async (_kind, failure) => {
        const session = checkedSession();
        mockFetchMatches.mockRejectedValue(failure);
        const app = editApp({ params: { id: session.id }, headers: { 'HX-Request': 'true' } });
        await app.store.create(session);
        const saveSpy = vi.spyOn(app.store, 'save');

        const html = await (await handleRefreshClashesPost(app)).text();

        const stored = (await app.store.get(session.id))?.session;
        expect(stored?.proposedDates[0]?.clashes).toEqual({
          home: [{ opponent: 'Old Opp', start: '2025-09-01T08:00' }],
          away: [],
        });
        expect(saveSpy).not.toHaveBeenCalled();
        // The previous snapshot still renders, and the organizer sees the failure notice.
        expect(html).toContain('<li>8:00 AM vs Old Opp</li>');
        expect(html).toContain('showing the previous results');
        expect(html).not.toContain('Schedule check failed');
        expect(html).not.toContain('Schedule check refreshed');
      },
    );

    test('hand-entered session: a hand-made request never fetches and announces no refresh', async () => {
      const session = seedSession({ proposedDates: [aProposedDate()] });
      const app = editApp({ params: { id: session.id }, headers: { 'HX-Request': 'true' } });
      await app.store.create(session);

      const html = await (await handleRefreshClashesPost(app)).text();

      expect(mockFetchMatches).not.toHaveBeenCalled();
      expect(html).not.toContain('showing the previous results');
      expect(html).not.toContain('Schedule check refreshed');
    });

    test.each([
      ['transient', new ClickTTError('click-tt is down')],
      ['non-transient', new Error('unexpected markup')],
    ])('first check fails (%s): the notice claims no previous results', async (_kind, failure) => {
      const session = seedSession({
        homeTeam: 'Home Team',
        guestTeam: 'Guest Team',
        homeTeamIdentity: identities.home,
        guestTeamIdentity: identities.away,
        proposedDates: [aProposedDate({ id: 'pd-1' })],
      });
      mockFetchMatches.mockRejectedValue(failure);
      const app = editApp({ params: { id: session.id }, headers: { 'HX-Request': 'true' } });
      await app.store.create(session);

      const saveSpy = vi.spyOn(app.store, 'save');

      const html = await (await handleRefreshClashesPost(app)).text();

      expect(saveSpy).not.toHaveBeenCalled();
      expect(html).toContain(CHECK_FAILED_ALERT);
      expect(html).not.toContain('showing the previous results');
      expect(html).not.toContain('Schedule check refreshed');
    });

    test('re-fetches the club meetings and replaces the stored occupancy snapshot alongside the clashes', async () => {
      const session = seedSession({
        homeTeam: 'Home Team',
        guestTeam: 'Guest Team',
        clubId: '33282',
        homeTeamIdentity: identities.home,
        guestTeamIdentity: identities.away,
        proposedDates: [
          aProposedDate({
            id: 'pd-1',
            clashes: { home: [], away: [] },
            venueOccupancyLimit: 1,
            venueOccupancy: { count: 0, matches: [] },
          }),
        ],
      });
      mockFetchMatches.mockResolvedValue([]);
      mockFetchClubMeetings.mockResolvedValue([
        {
          day: 'Di',
          date: '01.09.2025',
          time: '19:30',
          homeTeam: 'Ostermundigen',
          guestTeam: 'Köniz II',
          venueNumber: 1,
        },
      ]);
      const app = editApp({ params: { id: session.id }, headers: { 'HX-Request': 'true' } });
      await app.store.create(session);

      const html = await (await handleRefreshClashesPost(app)).text();

      expect(mockFetchClubMeetings).toHaveBeenCalledTimes(1);
      expect(mockFetchClubMeetings).toHaveBeenCalledWith('33282', '01.07.2026', '30.06.2027');
      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.proposedDates[0]?.venueOccupancy).toEqual({
        count: 1,
        matches: [{ homeTeam: 'Ostermundigen', opponent: 'Köniz II', start: '2025-09-01T19:30' }],
      });
      expect(stored?.proposedDates[0]?.clashes).toEqual({ home: [], away: [] });
      expect(html).toContain('Venue limit reached: 1 match');
    });
  });

  describe('Check Times of an organizer-side check', () => {
    // FIXED_TODAY_ISO, 08:00 Swiss summer time.
    const NOW = '2026-08-25T06:00:00.000Z';
    const EARLIER = '2026-08-01T10:00:00.000Z';
    const PATHS = [
      ['single add', handleEditProposedDatesPost, { proposedDateTime: '09/01/2026 08:00 pm' }],
      [
        'generator run',
        handleEditProposedDatesPost,
        {
          generate: 'tuple',
          'time[]': ['8:00 pm'],
          fromDate: FROM_TOKEN,
          toDate: TO_TOKEN_ANCHOR,
        },
      ],
      ['re-check', handleRefreshClashesPost, {}],
    ] as const;

    async function checkTimesAfter(
      handler: (app: App) => Promise<Response>,
      body: Record<string, unknown>,
    ): Promise<Postponement['checkTimes'] | undefined> {
      const session = seedSession({
        clubId: '33282',
        originalMatchDateTime: '2026-09-02T16:00',
        homeTeamIdentity: { championship: 'MTTV 26/27', group: '219397', teamtable: '1732195' },
        guestTeamIdentity: { championship: 'MTTV 26/27', group: '219397', teamtable: '1732193' },
        checkTimes: { home: EARLIER, away: EARLIER, venueOccupancy: EARLIER },
        proposedDates: [aProposedDate({ id: 'pd-1' })],
      });
      const app = editApp({
        params: { id: session.id },
        headers: { 'HX-Request': 'true' },
        body,
      });
      await app.store.create(session);
      await handler(app);
      return (await app.store.get(session.id))?.session.checkTimes;
    }

    test.each(PATHS)('%s: every fetched source gets the time of the check', async (...path) => {
      const [, handler, body] = path;
      mockFetchMatches.mockResolvedValue([]);
      mockFetchClubMeetings.mockResolvedValue([]);

      expect(await checkTimesAfter(handler, body)).toEqual({
        home: NOW,
        away: NOW,
        venueOccupancy: NOW,
      });
    });

    test.each(PATHS)(
      "%s: a failed home club's schedule keeps its earlier Check Time",
      async (...path) => {
        const [, handler, body] = path;
        mockFetchMatches.mockResolvedValue([]);
        mockFetchClubMeetings.mockRejectedValue(new ClickTTError('click-tt is down'));

        expect(await checkTimesAfter(handler, body)).toEqual({
          home: NOW,
          away: NOW,
          venueOccupancy: EARLIER,
        });
      },
    );

    test.each(PATHS)('%s: failed team schedules move no Check Time', async (...path) => {
      const [, handler, body] = path;
      mockFetchMatches.mockRejectedValue(new ClickTTError('click-tt is down'));
      mockFetchClubMeetings.mockResolvedValue([]);

      expect(await checkTimesAfter(handler, body)).toEqual({
        home: EARLIER,
        away: EARLIER,
        venueOccupancy: EARLIER,
      });
    });
  });

  test('the refresh tooltip names the Check Time in the re-check response and after a reload', async () => {
    const session = seedSession({
      status: 'Voting',
      homeTeamIdentity: { championship: 'MTTV 26/27', group: '219397', teamtable: '1732195' },
      guestTeamIdentity: { championship: 'MTTV 26/27', group: '219397', teamtable: '1732193' },
      proposedDates: [aProposedDate({ id: 'pd-1' })],
    });
    mockFetchMatches.mockResolvedValue([]);
    const app = editApp({ params: { id: session.id }, headers: { 'HX-Request': 'true' } });
    await app.store.create(session);
    const lastChecked = 'Last checked: Tu August 25 8:00 AM 2026.</span>';

    expect(await (await handleEditGet(app)).text()).not.toContain('Last checked');
    expect(await (await handleRefreshClashesPost(app)).text()).toContain(lastChecked);
    expect(await (await handleEditGet(app)).text()).toContain(lastChecked);
  });

  describe("an organizer-side check without the home club's schedule", () => {
    const KEPT_ALERT =
      '<p class="error-text mt-2" role="alert">Couldn&#39;t refresh venue occupancy — the previous counts are kept.</p>';
    const count = {
      count: 1,
      matches: [{ opponent: 'Köniz II', start: '2025-09-01T19:30' }],
    };

    async function checkWithoutOccupancy(
      handler: (app: App) => Promise<Response>,
      body: Record<string, unknown>,
      existing: Parameters<typeof aProposedDate>[0],
    ): Promise<{ html: string; stored: Postponement | undefined }> {
      const session = seedSession({
        clubId: '33282',
        originalMatchDateTime: '2026-09-02T16:00',
        homeTeamIdentity: { championship: 'MTTV 26/27', group: '219397', teamtable: '1732195' },
        guestTeamIdentity: { championship: 'MTTV 26/27', group: '219397', teamtable: '1732193' },
        proposedDates: [aProposedDate({ id: 'pd-1', ...existing })],
      });
      mockFetchMatches.mockResolvedValue([]);
      mockFetchClubMeetings.mockRejectedValue(new ClickTTError('click-tt is down'));
      const app = editApp({
        params: { id: session.id },
        headers: { 'HX-Request': 'true' },
        body,
      });
      await app.store.create(session);
      const html = await (await handler(app)).text();
      return { html, stored: (await app.store.get(session.id))?.session };
    }

    test('re-check: keeps the count, says so once, and still announces the refresh', async () => {
      const { html, stored } = await checkWithoutOccupancy(
        handleRefreshClashesPost,
        {},
        {
          venueOccupancy: count,
        },
      );

      expect(stored?.proposedDates).toMatchObject([
        { venueOccupancy: count, clashes: { home: [], away: [] } },
      ]);
      expect(html).toContain(KEPT_ALERT);
      expect(html.match(/role="alert"/g)).toHaveLength(1);
      expect(html).toContain('Schedule check refreshed');
    });

    test('re-check: without an earlier count there is nothing to report', async () => {
      const { html } = await checkWithoutOccupancy(handleRefreshClashesPost, {}, {});

      expect(html).not.toContain('previous counts are kept');
      expect(html).toContain('Schedule check refreshed');
    });

    test.each([
      ['single add', { proposedDateTime: '09/01/2026 08:00 pm' }, 'Proposed date added'],
      [
        'generator run',
        {
          generate: 'tuple',
          'time[]': ['8:00 pm'],
          fromDate: FROM_TOKEN,
          toDate: TO_TOKEN_ANCHOR,
        },
        'dates added',
      ],
    ])(
      '%s: the new date is unchecked, the earlier date keeps its count',
      async (_path, body, announcement) => {
        const { html, stored } = await checkWithoutOccupancy(handleEditProposedDatesPost, body, {
          venueOccupancy: count,
        });

        expect(stored?.proposedDates[0]?.venueOccupancy).toEqual(count);
        expect(stored?.proposedDates.length).toBeGreaterThan(1);
        for (const added of stored?.proposedDates.slice(1) ?? []) {
          expect(added).not.toHaveProperty('venueOccupancy');
        }
        expect(html).toContain('Venue occupancy not checked');
        expect(html).toContain(KEPT_ALERT);
        expect(html).toContain(announcement);
      },
    );
  });

  describe('buildTeamVotesView', () => {
    test("returns the organizer team's per-date results with a localized display", () => {
      const session = seedSession({
        organizerTeam: 'home',
        players: [
          aPlayer({ id: 'p1', name: 'Voter', teamId: 'home' }),
          aPlayer({ id: 'p2', name: 'SitsOut', teamId: 'home' }),
          aPlayer({ id: 'a1', name: 'Away', teamId: 'away' }),
        ],
        proposedDates: [aProposedDate({ id: 'pd-1' })],
        votes: [aVote({ proposedDateId: 'pd-1', participantId: 'p1', type: 'Yes' })],
      });

      const view = buildTeamVotesView(session, 'en-US');

      expect(view.ownTeamResults).toHaveLength(1);
      expect(view.ownTeamResults[0]).toMatchObject({
        dateId: 'pd-1',
        display: expect.stringContaining('2025'),
        voted: 1,
        total: 2,
        votes: [
          { playerId: 'p2', playerName: 'SitsOut', vote: null },
          { playerId: 'p1', playerName: 'Voter', vote: 'Yes' },
        ],
        nonVoters: [{ playerId: 'p2', playerName: 'SitsOut', joined: false }],
      });
    });

    test('uses the organizer team even when it is the away side', () => {
      const session = seedSession({
        organizerTeam: 'away',
        players: [
          aPlayer({ id: 'h1', name: 'Home', teamId: 'home' }),
          aPlayer({ id: 'a1', name: 'AwayPlayer', teamId: 'away' }),
        ],
        proposedDates: [aProposedDate({ id: 'pd-1' })],
        votes: [aVote({ proposedDateId: 'pd-1', participantId: 'a1', type: 'No' })],
      });

      const view = buildTeamVotesView(session, 'en-US');

      expect(view.ownTeamResults[0]).toMatchObject({
        voted: 1,
        total: 1,
        votes: [{ playerId: 'a1', playerName: 'AwayPlayer', vote: 'No' }],
      });
    });

    test('returns no dates when the organizer team has no proposed dates', () => {
      const session = seedSession({
        organizerTeam: 'home',
        players: [aPlayer({ id: 'p1', name: 'Voter', teamId: 'home' })],
      });

      const view = buildTeamVotesView(session, 'en-US');

      expect(view.ownTeamResults).toEqual([]);
    });
  });

  describe('sort persistence', () => {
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
    ];

    test('handleEditGet defaults to date grouping without a sort query', async () => {
      const session = seedSession({ proposedDates: sortDates });
      const app = editApp({ params: { id: session.id } });
      await app.store.create(session);

      const html = await (await handleEditGet(app)).text();

      expect(html).toContain('value="date" checked');
      expect(html).toContain('Week 36');
    });

    test('handleEditGet renders availability grouping when ?sort=availability', async () => {
      const session = seedSession({ proposedDates: sortDates });
      const app = editApp({ params: { id: session.id }, queries: { sort: 'availability' } });
      await app.store.create(session);

      const html = await (await handleEditGet(app)).text();

      expect(html).toContain('value="availability" checked');
      expect(html).toContain('<span>Not playable (2)</span>');
    });

    test('handleEditGet answers an HTMX sort request with the bare grid fragment', async () => {
      const session = seedSession({ proposedDates: sortDates });
      const app = editApp({
        params: { id: session.id },
        queries: { sort: 'availability' },
        headers: { 'HX-Request': 'true' },
      });
      await app.store.create(session);

      const html = await (await handleEditGet(app)).text();

      expect(html).toContain(
        '<div id="edit-grid" class="edit-grid" data-focus-heading="#proposed-dates-management h2">',
      );
      expect(html).not.toContain('<main id="main-content"');
      expect(html).not.toContain('<!DOCTYPE html>');
    });

    test('renderEditPartials keeps the availability sort from the HX-Current-URL header', () => {
      const session = seedSession({ proposedDates: sortDates });
      const app = editApp({
        headers: {
          'HX-Current-URL':
            'https://game-scheduler.localhost:3000/edit/test-session?sort=availability',
        },
      });

      const html = renderEditPartials(app, session);

      expect(html).toContain('value="availability" checked');
      expect(html).toContain('<span>Not playable (2)</span>');
    });

    test('renderEditPartials re-sends "How it works" out of band with the new status default', () => {
      const app = editApp({ headers: { 'HX-Request': 'true' } });

      const voting = renderEditPartials(app, seedSession({ proposedDates: [aProposedDate()] }), {
        statusChanged: true,
      });
      const draft = renderEditPartials(app, seedSession(), { statusChanged: true });

      expect(voting).toMatch(/<details id="organizer-workflow"[^>]*hx-swap-oob="true">/);
      expect(draft).toMatch(/<details id="organizer-workflow"[^>]*hx-swap-oob="true" open="">/);
    });

    test('renderEditPartials leaves the page head alone when the status did not change', () => {
      const session = seedSession();
      const app = editApp({ headers: { 'HX-Request': 'true' } });

      const html = renderEditPartials(app, session);

      expect(html).not.toContain('id="edit-head"');
      expect(html).not.toContain('id="organizer-workflow"');
    });

    test('renderEditPartials defaults to date grouping without the header', () => {
      const session = seedSession({ proposedDates: sortDates });
      const app = editApp();

      const html = renderEditPartials(app, session);

      expect(html).toContain('value="date" checked');
      expect(html).toContain('Week 36');
    });

    test('renderEditPartials falls back to date grouping when the header URL is invalid', () => {
      const session = seedSession({ proposedDates: sortDates });
      const app = editApp({ headers: { 'HX-Current-URL': 'not a url' } });

      const html = renderEditPartials(app, session);

      expect(html).toContain('value="date" checked');
    });

    test('renderEditPartials treats an unknown sort value as date', () => {
      const session = seedSession({ proposedDates: sortDates });
      const app = editApp({
        headers: {
          'HX-Current-URL': 'https://game-scheduler.localhost:3000/edit/test-session?sort=bogus',
        },
      });

      const html = renderEditPartials(app, session);

      expect(html).toContain('value="date" checked');
    });

    test('handleEditGet renders the original match datetime when the session has one', async () => {
      const session = seedSession({
        proposedDates: sortDates,
        originalMatchDateTime: '2026-09-01T20:00',
      });
      const app = editApp({ params: { id: session.id } });
      await app.store.create(session);

      const html = await (await handleEditGet(app)).text();

      expect(html).toContain('Tu, Sep 1, 2026, 8:00 PM');
    });
  });

  describe('the answer to a change', () => {
    interface ChangeCase {
      readonly name: string;
      readonly handler: (app: App) => Promise<Response>;
      readonly session: Parameters<typeof aSession>[0];
      readonly request: Pick<MockOptions, 'queries' | 'body'>;
      readonly message: string;
    }
    const identity = { championship: 'MTTV 26/27', group: '219397', teamtable: '1732195' };
    const eligibleDate = aProposedDate({ id: 'pd-1', votable: true, accepted: true });
    const changes: ChangeCase[] = [
      {
        name: 'propose a date',
        handler: handleEditProposedDatesPost,
        session: {},
        request: { body: { proposedDateTime: '09/01/2026 08:00 pm' } },
        message: 'Proposed date added',
      },
      {
        name: 'show or hide a date',
        handler: handleProposedDateVisibilityPost,
        session: { proposedDates: [eligibleDate] },
        request: { queries: { proposedDateId: 'pd-1', votable: 'false' } },
        message: 'Date hidden',
      },
      {
        name: 'delete a date',
        handler: handleProposedDateDeletePost,
        session: { proposedDates: [eligibleDate] },
        request: { queries: { proposedDateId: 'pd-1' } },
        message: 'Proposed date deleted',
      },
      {
        name: 'confirm',
        handler: handleConfirmDatePost,
        session: { proposedDates: [eligibleDate] },
        request: { queries: { proposedDateId: 'pd-1' } },
        message: 'Date confirmed',
      },
      {
        name: 'reopen',
        handler: handleReopenPost,
        session: {
          status: 'Confirmed',
          confirmedProposedDateId: 'pd-1',
          proposedDates: [eligibleDate],
        },
        request: {},
        message: 'Postponement reopened',
      },
      {
        name: 'add a Player',
        handler: handleEditPlayersPost,
        session: {},
        request: { body: { playerName: 'Alice' } },
        message: 'Player added',
      },
      {
        name: 're-check',
        handler: handleRefreshClashesPost,
        session: {
          homeTeamIdentity: identity,
          guestTeamIdentity: { ...identity, teamtable: '1732193' },
          proposedDates: [eligibleDate],
        },
        request: {},
        message: 'Schedule check refreshed',
      },
    ];

    describe.each(changes)('$name', ({ handler, session: overrides, request, message }) => {
      test.each<[string, Record<string, string>, boolean]>([
        ['an HTMX request with the partial', { 'HX-Request': 'true' }, false],
        ['a plain request with the full page', {}, true],
      ])('saves once and answers %s', async (_case, headers, fullPage) => {
        mockFetchMatches.mockResolvedValue([]);
        const session = seedSession(overrides);
        const app = editApp({ params: { id: session.id }, headers, ...request });
        await app.store.create(session);
        const saveSpy = vi.spyOn(app.store, 'save');

        const response = await handler(app);
        const html = await response.text();

        expect(response.status).toBe(200);
        expect(saveSpy).toHaveBeenCalledTimes(1);
        expect(html.includes('<html')).toBe(fullPage);
        expect(html.match(/id="clipboard-status"/g)).toHaveLength(1);
        expect(html).toMatch(
          new RegExp(`<p id="clipboard-status"[^>]* role="status"[^>]*>${message}</p>`),
        );
      });
    });

    test('is a 404 for an unknown id', async () => {
      const app = editApp({ params: { id: 'missing' } });

      await expect(handleReopenPost(app)).rejects.toMatchObject({
        status: 404,
        message: 'Session not found',
      });
    });
  });

  describe('organizer-captain authorization', () => {
    test('a bare edit GET without the password is refused with a 403', async () => {
      const session = seedSession();
      const app = createApp({ params: { id: session.id } });
      await app.store.create(session);

      await expectForbidden(handleEditGet(app));
    });

    test('an edit GET with a wrong password is refused with a 403', async () => {
      const session = seedSession();
      const app = createApp({
        params: { id: session.id },
        queries: { organizerPassword: 'wrong' },
      });
      await app.store.create(session);

      await expectForbidden(handleEditGet(app));
    });

    test('a bare edit POST without the password is refused with a 403', async () => {
      const session = seedSession();
      const app = createApp({ params: { id: session.id }, body: { playerName: 'Alice' } });
      await app.store.create(session);

      await expectForbidden(handleEditPlayersPost(app));
    });

    test('an edit GET with the correct password renders the edit page', async () => {
      const session = seedSession();
      const app = editApp({ params: { id: session.id } });
      await app.store.create(session);

      const response = await handleEditGet(app);

      expect(response.status).toBe(200);
    });
  });

  describe('"Add dates" open state in the edit-grid partial', () => {
    const OPEN = 'aria-expanded="true" aria-controls="add-dates-panel"';
    const CLOSED = 'aria-expanded="false" aria-controls="add-dates-panel"';
    const votingSession = (): Postponement =>
      seedSession({
        originalMatchDateTime: '2026-09-02T16:00',
        proposedDates: [
          aProposedDate({
            id: 'pd-1',
            dateTimeRange: { start: '2026-09-10T20:00', end: '2026-09-10T22:00' },
          }),
        ],
      });
    const generate = (times: string[]): Record<string, unknown> => ({
      generate: 'tuple',
      'time[]': times,
      fromDate: FROM_TOKEN,
      toDate: TO_TOKEN_ANCHOR,
    });

    test.each([
      ['a single date is added', 200, { proposedDateTime: '09/01/2026 08:00 pm' }],
      ['the single date is invalid', 400, { proposedDateTime: 'not a date' }],
      ['the generator adds dates', 200, generate(['8:00 pm'])],
      ['a generator row is invalid', 400, generate(['nonsense'])],
      ['the generator has no time', 400, generate([''])],
      ['the generator range is invalid', 400, { ...generate(['8:00 pm']), fromDate: '' }],
      ['From is before the first day', 400, { ...generate(['8:00 pm']), fromDate: '08/24/2026' }],
      ['To is not after From', 400, { ...generate(['8:00 pm']), toDate: FROM_TOKEN }],
      ['To is after the last day', 400, { ...generate(['8:00 pm']), toDate: '10/01/2026' }],
      // No Monday between Tuesday and Wednesday.
      ['the generator finds no new date', 400, { ...generate(['8:00 pm']), toDate: '08/26/2026' }],
    ])('keeps the forms open when %s', async (_case, status, body) => {
      const session = votingSession();
      const app = editApp({ params: { id: session.id }, headers: { 'HX-Request': 'true' }, body });
      await app.store.create(session);

      const response = await handleEditProposedDatesPost(app);

      expect(response.status).toBe(status);
      expect(await response.text()).toContain(OPEN);
    });

    test('renders the forms closed after any other edit', async () => {
      const session = votingSession();
      const app = editApp({
        params: { id: session.id },
        headers: { 'HX-Request': 'true' },
        queries: { proposedDateId: 'pd-1', votable: 'false' },
      });
      await app.store.create(session);

      const html = await (await handleProposedDateVisibilityPost(app)).text();

      expect(html).toContain(CLOSED);
    });
  });

  describe('Planning Window ended', () => {
    // Today is pinned to 2026-08-25 (FIXED_TODAY_ISO). The window's last day is
    // the original match + 4 weeks; from that day on no generator range passes.
    const ENDED = '2026-07-28T19:00';
    const LAST_VALID_DAY = '2026-07-29T19:00';
    const NOTE =
      'The 4-week window after the original match ran until Tu August 25 2026, so you can&#39;t add more dates.';
    const GENERATE = 'id="generate-submit"';
    const ADD_ONE = 'id="add-proposed-date-submit"';
    const aDate = (): ReturnType<typeof aProposedDate> =>
      aProposedDate({
        id: 'pd-1',
        dateTimeRange: { start: '2026-08-20T20:00', end: '2026-08-20T20:00' },
      });

    function expectAddFormsHidden(html: string): void {
      expect(html).toContain(NOTE);
      expect(html).not.toContain(GENERATE);
      expect(html).not.toContain(ADD_ONE);
      expect(html).not.toContain('add-dates-toggle');
    }

    test.each([
      ['Draft', []],
      ['Voting', [aDate()]],
    ])('the %s page shows the note instead of the add forms', async (_status, proposedDates) => {
      const session = seedSession({ originalMatchDateTime: ENDED, proposedDates });
      const app = editApp({ params: { id: session.id } });
      await app.store.create(session);

      expectAddFormsHidden(await (await handleEditGet(app)).text());
    });

    test.each([
      ['Draft', [], true],
      ['Voting', [aDate()], false],
    ])('the %s page hides "How it works": %s', async (_status, proposedDates, hidden) => {
      const session = seedSession({ originalMatchDateTime: ENDED, proposedDates });
      const app = editApp({ params: { id: session.id } });
      await app.store.create(session);

      const html = await (await handleEditGet(app)).text();

      expect(/<details id="organizer-workflow"[^>]* hidden/.test(html)).toBe(hidden);
    });

    test("the note names the last day in the page's date format", async () => {
      const session = seedSession({ originalMatchDateTime: ENDED });
      const app = editApp({ params: { id: session.id }, locale: 'de-CH' });
      await app.store.create(session);

      expect(await (await handleEditGet(app)).text()).toContain(
        'Das 4-Wochen-Fenster nach dem Originalspiel lief bis Di 25. August 2026, du kannst keine Termine mehr hinzufügen.',
      );
    });

    test.each([
      ['Draft', ENDED, false, []],
      ['Voting', ENDED, true, [aDate()]],
      ['Draft', LAST_VALID_DAY, true, []],
    ])(
      'the %s page (original match %s) shows the bookmark line: %s',
      async (_status, anchor, shown, proposedDates) => {
        // In an ended Draft there is nothing left to come back for.
        const session = seedSession({ originalMatchDateTime: anchor, proposedDates });
        const app = editApp({ params: { id: session.id } });
        await app.store.create(session);

        expect((await (await handleEditGet(app)).text()).includes('class="bookmark-line"')).toBe(
          shown,
        );
      },
    );

    test('a partial re-render shows the note instead of the add forms', async () => {
      const session = seedSession({ originalMatchDateTime: ENDED, proposedDates: [aDate()] });
      const app = editApp({
        params: { id: session.id },
        headers: { 'HX-Request': 'true' },
        queries: { proposedDateId: 'pd-1', votable: 'false' },
      });
      await app.store.create(session);

      expectAddFormsHidden(await (await handleProposedDateVisibilityPost(app)).text());
    });

    test('a late Generate is still refused and answers with the note', async () => {
      const session = seedSession({ originalMatchDateTime: ENDED });
      const app = editApp({
        params: { id: session.id },
        headers: { 'HX-Request': 'true' },
        body: {
          generate: 'tuple',
          'time[]': ['8:00 pm'],
          fromDate: FROM_TOKEN,
          toDate: '09/01/2026',
        },
      });
      await app.store.create(session);

      expectAddFormsHidden(await (await handleEditProposedDatesPost(app)).text());
      expect((await app.store.get(session.id))?.session.proposedDates).toHaveLength(0);
    });

    test('a late single date is refused', async () => {
      const session = seedSession({ originalMatchDateTime: ENDED });
      const app = editApp({
        params: { id: session.id },
        headers: { 'HX-Request': 'true' },
        body: { proposedDateTime: '09/01/2026 08:00 pm' },
      });
      await app.store.create(session);

      await expect(handleEditProposedDatesPost(app)).rejects.toMatchObject({
        status: 409,
        message:
          "The 4-week window after the original match ran until Tu August 25 2026, so you can't add more dates.",
      });
      expect((await app.store.get(session.id))?.session.proposedDates).toHaveLength(0);
    });

    describe('a single date while the window is open', () => {
      // Original match 2026-09-02: the window's last day is 2026-09-30. Without
      // an original match it is today + 4 weeks: 2026-09-22.
      const ANCHOR = '2026-09-02T19:00';

      async function postSingleDate(
        originalMatchDateTime: string | undefined,
        proposedDateTime: string,
      ): Promise<{
        response: Response;
        saved: number;
      }> {
        const session = seedSession(
          originalMatchDateTime === undefined ? {} : { originalMatchDateTime },
        );
        const app = editApp({
          params: { id: session.id },
          headers: { 'HX-Request': 'true' },
          body: { proposedDateTime },
        });
        await app.store.create(session);
        const response = await handleEditProposedDatesPost(app);
        return {
          response,
          saved: (await app.store.get(session.id))?.session.proposedDates.length ?? -1,
        };
      }

      test.each([
        [ANCHOR, '10/01/2026 08:00 pm', 'Date must be at most 4 weeks after the original match'],
        [undefined, '09/23/2026 08:00 pm', 'Date must be at most 4 weeks from today'],
      ])(
        'after the last day (original match %s) is refused next to the field',
        async (anchor, date, error) => {
          const { response, saved } = await postSingleDate(anchor, date);

          expect(response.status).toBe(400);
          expect(await response.text()).toContain(
            `<span id="proposedDateTime-error" class="error" role="alert">${error}</span>`,
          );
          expect(saved).toBe(0);
        },
      );

      test('the date picker offers no day after the last day', async () => {
        const session = seedSession({ originalMatchDateTime: ANCHOR });
        const app = editApp({ params: { id: session.id } });
        await app.store.create(session);

        expect(await (await handleEditGet(app)).text()).toMatch(
          /<input[^>]* id="proposedDateTime"[^>]* data-max-date="2026-09-30"/,
        );
      });

      test('the date picker offers no day before today', async () => {
        const session = seedSession({ originalMatchDateTime: ANCHOR });
        const app = editApp({ params: { id: session.id } });
        await app.store.create(session);

        expect(await (await handleEditGet(app)).text()).toMatch(
          /<input[^>]* id="proposedDateTime"[^>]* data-min-date="2026-08-25"/,
        );
      });

      test.each([
        [ANCHOR, '09/30/2026 11:30 pm'],
        [undefined, '09/22/2026 11:30 pm'],
      ])('on the last day (original match %s) is added', async (anchor, date) => {
        const { saved } = await postSingleDate(anchor, date);

        expect(saved).toBe(1);
      });

      test("before today is refused next to the field, like Generate's From", async () => {
        const { response, saved } = await postSingleDate(ANCHOR, '08/24/2026 11:30 pm');

        expect(response.status).toBe(400);
        expect(await response.text()).toContain(
          '<span id="proposedDateTime-error" class="error" role="alert">Date must be today or later</span>',
        );
        expect(saved).toBe(0);
      });

      test("today is added, even at a time already past (the rule compares days, like Generate's From)", async () => {
        // The pinned clock reads 08:00 today.
        const { saved } = await postSingleDate(ANCHOR, '08/25/2026 07:00 am');

        expect(saved).toBe(1);
      });
    });

    test.each([
      ['Draft', []],
      ['Voting', [aDate()]],
    ])('on the last valid day the %s page keeps the add forms', async (_status, proposedDates) => {
      const session = seedSession({ originalMatchDateTime: LAST_VALID_DAY, proposedDates });
      const app = editApp({ params: { id: session.id } });
      await app.store.create(session);

      const html = await (await handleEditGet(app)).text();

      expect(html).toContain(GENERATE);
      expect(html).toContain(ADD_ONE);
      expect(html).not.toContain(NOTE);
    });

    test('the Confirmed page shows no note', async () => {
      const confirmedDate = aProposedDate({ id: 'confirmed-date', votable: true, accepted: true });
      const session = seedSession({
        originalMatchDateTime: ENDED,
        status: 'Confirmed',
        confirmedProposedDateId: confirmedDate.id,
        proposedDates: [confirmedDate],
      });
      const app = editApp({ params: { id: session.id } });
      await app.store.create(session);

      expect(await (await handleEditGet(app)).text()).not.toContain(NOTE);
    });
  });

  describe('Planning Window clamped to the half-year', () => {
    // Today 2026-12-20, original match 2027-01-14: the window runs from the
    // half-year start 2027-01-01 to 2027-02-11 (original + 4 weeks).
    const NEXT_HALF_YEAR = { today: '2026-12-20', original: '2027-01-14T19:00' };
    // Today 2027-12-15, original match 2027-12-20: the window runs from today
    // to the half-year end 2027-12-31 (original + 4 weeks would be 2028-01-17).
    const LATE_IN_HALF_YEAR = { today: '2027-12-15', original: '2027-12-20T19:00' };
    // Today 2027-06-10, original match 2027-06-20: the window ends on 2027-06-30.
    const LATE_IN_FIRST_HALF = { today: '2027-06-10', original: '2027-06-20T19:00' };
    // Today 2026-12-01, original match 2026-12-07: the window ends on 2026-12-31.
    const LATE_IN_SECOND_HALF = { today: '2026-12-01', original: '2026-12-07T19:00' };
    const BEFORE_HALF_YEAR = 'Date must be in the second half of the season: 01/01/2027 or later';

    async function seeded(
      setup: { today: string; original: string },
      options: Omit<MockOptions, 'params'> = {},
      overrides: Parameters<typeof aSession>[0] = {},
    ): Promise<{ app: App; session: Postponement }> {
      clock = zurichClockAt(`${setup.today}T08:00`);
      const session = seedSession({ originalMatchDateTime: setup.original, ...overrides });
      const app = editApp({ params: { id: session.id }, ...options });
      await app.store.create(session);
      return { app, session };
    }

    async function savedCount(app: App, session: Postponement): Promise<number> {
      return (await app.store.get(session.id))?.session.proposedDates.length ?? -1;
    }

    describe('a single date', () => {
      test.each([
        [NEXT_HALF_YEAR, '12/30/2026 08:00 pm', BEFORE_HALF_YEAR],
        [
          LATE_IN_HALF_YEAR,
          '01/03/2028 08:00 pm',
          'Date must be in the first half of the season: 12/31/2027 or earlier',
        ],
      ])(
        'outside the half-year is refused next to the field (%o, %s)',
        async (setup, date, error) => {
          const { app, session } = await seeded(setup, {
            headers: { 'HX-Request': 'true' },
            body: { proposedDateTime: date },
          });

          const response = await handleEditProposedDatesPost(app);

          expect(response.status).toBe(400);
          expect(await response.text()).toContain(
            `<span id="proposedDateTime-error" class="error" role="alert">${error}</span>`,
          );
          expect(await savedCount(app, session)).toBe(0);
        },
      );

      test('names the Rückrunde and its start in the German date format', async () => {
        const { app } = await seeded(NEXT_HALF_YEAR, {
          headers: { 'HX-Request': 'true' },
          body: { proposedDateTime: '30.12.2026 20:00' },
          locale: 'de-CH',
        });

        expect(await (await handleEditProposedDatesPost(app)).text()).toContain(
          'Datum muss in der Rückrunde liegen: 01.01.2027 oder später',
        );
      });

      test.each([
        [NEXT_HALF_YEAR, '01/01/2027 08:00 am'],
        [LATE_IN_HALF_YEAR, '12/31/2027 11:30 pm'],
      ])('on the half-year bound is added (%o, %s)', async (setup, date) => {
        const { app, session } = await seeded(setup, {
          headers: { 'HX-Request': 'true' },
          body: { proposedDateTime: date },
        });

        await handleEditProposedDatesPost(app);

        expect(await savedCount(app, session)).toBe(1);
      });
    });

    describe('Generate', () => {
      async function generate(
        setup: { today: string; original: string },
        fromDate: string,
        toDate: string,
      ): Promise<{ html: string; saved: number }> {
        const { app, session } = await seeded(setup, {
          headers: { 'HX-Request': 'true' },
          body: { generate: 'tuple', 'time[]': ['8:00 pm'], fromDate, toDate },
        });
        const html = await (await handleEditProposedDatesPost(app)).text();
        return { html, saved: await savedCount(app, session) };
      }

      test('a From before the half-year start is refused at From', async () => {
        const { html, saved } = await generate(NEXT_HALF_YEAR, '12/28/2026', '02/11/2027');

        expect(html).toContain(
          `<span id="fromDate-error" class="error" role="alert">${BEFORE_HALF_YEAR}</span>`,
        );
        expect(html).toMatch(/id="fromDate"[^>]*aria-invalid="true"/);
        expect(saved).toBe(0);
      });

      test('a To after the half-year end is refused at To', async () => {
        const { html, saved } = await generate(LATE_IN_FIRST_HALF, '06/10/2027', '07/05/2027');

        expect(html).toContain(
          '<span id="toDate-error" class="error" role="alert">Date must be after &#39;From&#39; and in the second half of the season: 06/30/2027 or earlier</span>',
        );
        expect(html).toMatch(/id="toDate"[^>]*aria-invalid="true"/);
        expect(saved).toBe(0);
      });

      test('a To not after From names the half-year end that bounds To', async () => {
        const { html, saved } = await generate(LATE_IN_SECOND_HALF, '12/20/2026', '12/15/2026');

        expect(html).toContain(
          '<span id="toDate-error" class="error" role="alert">Date must be after &#39;From&#39; and in the first half of the season: 12/31/2026 or earlier</span>',
        );
        expect(html).toMatch(/id="toDate"[^>]*aria-invalid="true"/);
        expect(saved).toBe(0);
      });

      test('the whole clamped window is accepted', async () => {
        // 2027-01-01 to 2027-02-11 holds six Mondays.
        const { saved } = await generate(NEXT_HALF_YEAR, '01/01/2027', '02/11/2027');

        expect(saved).toBe(6);
      });
    });

    describe('the add forms read the clamped window', () => {
      function expectWindow(
        html: string,
        from: string,
        to: string,
        min: string,
        max: string,
      ): void {
        expect(html).toContain(`id="fromDate" type="text" name="fromDate" value="${from}"`);
        expect(html).toContain(`id="toDate" type="text" name="toDate" value="${to}"`);
        expect(html).toMatch(
          new RegExp(`<input[^>]* id="proposedDateTime"[^>]* data-min-date="${min}"`),
        );
        expect(html).toMatch(
          new RegExp(`<input[^>]* id="proposedDateTime"[^>]* data-max-date="${max}"`),
        );
      }

      test.each([
        [NEXT_HALF_YEAR, '01/01/2027', '02/11/2027', '2027-01-01', '2027-02-11'],
        [LATE_IN_FIRST_HALF, '06/10/2027', '06/30/2027', '2027-06-10', '2027-06-30'],
      ])('in the full page (%o)', async (setup, from, to, min, max) => {
        const { app } = await seeded(setup);

        expectWindow(await (await handleEditGet(app)).text(), from, to, min, max);
      });

      test.each([
        [NEXT_HALF_YEAR, '01/01/2027', '02/11/2027', '2027-01-01', '2027-02-11'],
        [LATE_IN_FIRST_HALF, '06/10/2027', '06/30/2027', '2027-06-10', '2027-06-30'],
      ])('in a partial (%o)', async (setup, from, to, min, max) => {
        const { app } = await seeded(setup, {
          headers: { 'HX-Request': 'true' },
          body: { proposedDateTime: 'not-a-date' },
        });

        expectWindow(await (await handleEditProposedDatesPost(app)).text(), from, to, min, max);
      });
    });

    describe('ended by the half-year', () => {
      // Original match on 2027-12-31, seen that day: the half-year ends today.
      const LAST_DAY = { today: '2027-12-31', original: '2027-12-31T19:00' };
      const NOTE =
        'The first half of the season ran until Fr December 31 2027, so you can&#39;t add more dates.';
      const aDate = (): ReturnType<typeof aProposedDate> =>
        aProposedDate({
          id: 'pd-1',
          dateTimeRange: { start: '2027-12-30T20:00', end: '2027-12-30T20:00' },
        });

      test('the full page shows the half-year note', async () => {
        const { app } = await seeded(LAST_DAY);

        const html = await (await handleEditGet(app)).text();

        expect(html).toContain(NOTE);
        expect(html).not.toContain('4-week window');
      });

      test("the German note names the last day in the page's date format", async () => {
        const { app } = await seeded(LAST_DAY, { locale: 'de-CH' });

        expect(await (await handleEditGet(app)).text()).toContain(
          'Die Vorrunde lief bis Fr 31. Dezember 2027, du kannst keine Termine mehr hinzufügen.',
        );
      });

      test('a partial shows the half-year note', async () => {
        const { app } = await seeded(
          LAST_DAY,
          {
            headers: { 'HX-Request': 'true' },
            queries: { proposedDateId: 'pd-1', votable: 'false' },
          },
          { proposedDates: [aDate()], status: 'Voting' },
        );

        expect(await (await handleProposedDateVisibilityPost(app)).text()).toContain(NOTE);
      });

      test('a stale tab is refused with the half-year note', async () => {
        const { app, session } = await seeded(LAST_DAY, {
          headers: { 'HX-Request': 'true' },
          body: { proposedDateTime: '12/31/2027 08:00 pm' },
        });

        await expect(handleEditProposedDatesPost(app)).rejects.toMatchObject({
          status: 409,
          message:
            "The first half of the season ran until Fr December 31 2027, so you can't add more dates.",
        });
        expect(await savedCount(app, session)).toBe(0);
      });
    });
  });

  test('addFormDefaults leaves the single date empty when the original match has no time yet, so the placeholder shows the format', () => {
    expect(
      addFormDefaults(
        aSession({ originalMatchDateTime: '2027-01-14' }),
        'de-CH',
        Temporal.PlainDate.from('2026-08-25'),
      ).proposedDateTime,
    ).toBe('');
  });

  describe('addFormDefaults generator range', () => {
    // From and To are the Planning Window's first and last day, both clamped to
    // the original match's half-year. Once the window has ended the generator
    // is not rendered, so its defaults do not matter.
    test.each([
      [
        'original match today: To clamped to the half-year end',
        '2026-12-20',
        '2026-12-20T19:00',
        '12/20/2026',
        '12/31/2026',
      ],
      [
        'original match in the next half-year: From at its start',
        '2026-12-20',
        '2027-01-10T19:00',
        '01/01/2027',
        '02/07/2027',
      ],
      [
        'original match late in its half-year: To at its end',
        '2027-06-10',
        '2027-06-20T19:00',
        '06/10/2027',
        '06/30/2027',
      ],
      ['no original match', '2026-12-20', undefined, '12/20/2026', '01/17/2027'],
    ])('%s', (_case, today, originalMatchDateTime, expectedFrom, expectedTo) => {
      const { fromDate, toDate } = addFormDefaults(
        aSession(originalMatchDateTime === undefined ? {} : { originalMatchDateTime }),
        'en-US',
        Temporal.PlainDate.from(today),
      );

      expect({ fromDate, toDate }).toEqual({ fromDate: expectedFrom, toDate: expectedTo });
    });
  });
});
