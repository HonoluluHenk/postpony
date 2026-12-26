import { describe, expect, test } from 'vitest';
import type { App } from '../../../app';
import { aProposedDate, aSession } from '../../../lib/__test-utils__/builders';
import { zurichClockAt } from '../../../lib/__test-utils__/clock';
import type { MockOptions } from '../../../lib/__test-utils__/create-app';
import type { Postponement } from '../../../lib/models';
import { editApp, FROM_TOKEN, seedSession } from './__test-utils__/edit-app';
import { handleEditGet } from './edit-id-get';
import { handleProposedDateVisibilityPost } from './proposed-date-visibility-post';
import { handleEditProposedDatesPost } from './proposed-dates-post';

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
    const session = seedSession({ originalMatchDateTime: setup.original, ...overrides });
    const app = editApp({
      params: { id: session.id },
      clock: zurichClockAt(`${setup.today}T08:00`),
      ...options,
    });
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
    function expectWindow(html: string, from: string, to: string, min: string, max: string): void {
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
