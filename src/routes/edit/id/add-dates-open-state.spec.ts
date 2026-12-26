import { describe, expect, test } from 'vitest';
import { aProposedDate } from '../../../lib/__test-utils__/builders';
import type { Postponement } from '../../../lib/models';
import { editApp, FROM_TOKEN, seedSession, TO_TOKEN_ANCHOR } from './__test-utils__/edit-app';
import { handleProposedDateVisibilityPost } from './proposed-date-visibility-post';
import { handleEditProposedDatesPost } from './proposed-dates-post';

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
