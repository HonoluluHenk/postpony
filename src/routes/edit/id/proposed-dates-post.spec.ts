import { beforeEach, describe, expect, test, vi } from 'vitest';
import { aCheckableSession, aProposedDate, aSession } from '../../../lib/__test-utils__/builders';
import { expectAnnounced } from '../../../lib/__test-utils__/expect-announced';
import { fetchClubMeetings, fetchMatches, type Match } from '../../../lib/click-tt-scraper';
import { ClickTTError } from '../../../lib/errors';
import type { Postponement } from '../../../lib/models';
import { generateProposedDates } from '../../../lib/proposed-dates-generator';
import {
  CHECKED_NOW,
  createApp,
  editApp,
  FIXED_TODAY_ISO,
  FROM_TOKEN,
  ORGANIZER_PASSWORD,
  seedSession,
  TO_TOKEN_ANCHOR,
} from './__test-utils__/edit-app';
import { handleEditGet } from './edit-id-get';
import { handleEditProposedDatesPost } from './proposed-dates-post';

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

// The default To without an original match: today+4w.
const TO_TOKEN_TODAY = '09/22/2026';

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

beforeEach(() => {
  mockFetchMatches.mockReset();
  mockFetchClubMeetings.mockReset();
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
      expect(html).toContain('<hx-partial hx-target="#error-container"><div id="error-container">');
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
    // The generator outcome is announced via the shared status element too.
    expectAnnounced(html, `${expected.added.length} dates added`);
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

  // Every outcome of the check itself: src/lib/schedule-check.spec.ts.
  describe('Schedule Check of the added dates', () => {
    const SINGLE = { proposedDateTime: '09/01/2026 08:00 pm' };
    // Every Tuesday: 25 August (today), then 1, 8, 15, 22 and 29 September.
    const GENERATE = {
      generate: 'tuple',
      'time[]': ['', '8:00 pm'],
      fromDate: FROM_TOKEN,
      toDate: TO_TOKEN_ANCHOR,
    };

    function homeMatch(date: string): Match {
      return { day: 'Di', date, time: '19:00', homeTeam: 'Home Team', guestTeam: 'Port' };
    }

    test.each([
      ['single add', SINGLE, [false], 'Proposed date added'],
      ['generator run', GENERATE, [true, false, false, true, true, true], '6 dates added'],
    ])(
      '%s: closes only the added dates that clash and saves once',
      async (_form, body, addedVotable, announcement) => {
        const session = seedSession(
          {
            proposedDates: [
              aProposedDate({
                id: 'pd-earlier',
                dateTimeRange: { start: '2026-09-01T18:00', end: '2026-09-01T18:00' },
              }),
            ],
          },
          aCheckableSession,
        );
        mockFetchMatches.mockResolvedValue([homeMatch('01.09.2026'), homeMatch('08.09.2026')]);
        mockFetchClubMeetings.mockResolvedValue([]);
        const app = editApp({
          params: { id: session.id },
          headers: { 'HX-Request': 'true' },
          body,
        });
        await app.store.create(session);
        const saveSpy = vi.spyOn(app.store, 'save');

        const html = await (await handleEditProposedDatesPost(app)).text();

        expect(mockFetchMatches.mock.calls).toEqual([
          ['MTTV 26/27', '219397', '1732195'],
          ['MTTV 26/27', '219397', '1732193'],
        ]);
        expect(mockFetchClubMeetings.mock.calls).toEqual([['33282', '01.07.2026', '30.06.2027']]);
        const stored = (await app.store.get(session.id))?.session;
        expect(stored?.proposedDates.map((pd) => pd.votable)).toEqual([true, ...addedVotable]);
        expect(stored?.checkTimes).toEqual({
          home: CHECKED_NOW,
          away: CHECKED_NOW,
          venueOccupancy: CHECKED_NOW,
        });
        expect(saveSpy).toHaveBeenCalledTimes(1);
        expect(html).toContain(announcement);
        expect(html).toContain('<li>7:00 PM vs Port</li>');
        expect(html).not.toContain('role="alert"');
      },
    );

    test.each([
      ['single add, full page', SINGLE, {}, 1, 'Proposed date added'],
      ['generator run, partial', GENERATE, { 'HX-Request': 'true' }, 6, '6 dates added'],
    ])(
      '%s: a failed check saves the dates and is reported once',
      async (_form, body, headers, addedCount, announcement) => {
        const session = seedSession({}, aCheckableSession);
        mockFetchMatches.mockRejectedValue(new ClickTTError('click-tt is down'));
        mockFetchClubMeetings.mockResolvedValue([]);
        const app = editApp({ params: { id: session.id }, headers, body });
        await app.store.create(session);

        const html = await (await handleEditProposedDatesPost(app)).text();

        const stored = (await app.store.get(session.id))?.session;
        expect(stored?.proposedDates).toHaveLength(addedCount);
        expect(stored?.checkTimes).toEqual({});
        expect(html).toContain(CHECK_FAILED_ALERT);
        expect(html).toContain(announcement);
        // After a reload nothing says that the attempt failed.
        const reloaded = await (await handleEditGet(app)).text();
        expect(reloaded).toContain('Schedule not checked');
        expect(reloaded).not.toContain('Schedule check failed');
      },
    );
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
