import { describe, expect, test } from 'vitest';
import { aProposedDate } from '../../lib/__test-utils__/builders';
import {
  expectOkAndAnnounced,
  expectOpponentConfirmedRejected,
  opponentApp,
  seedSession,
} from './__test-utils__/opponent-app';
import { handleOpponentAcceptedPost } from './accepted-post';

describe('handleOpponentAcceptedPost', () => {
  test('rejects the toggle while Confirmed', async () => {
    await expectOpponentConfirmedRejected(handleOpponentAcceptedPost, {
      proposedDateId: 'pd-1',
      accepted: 'false',
    });
  });

  test('marks a date accepted', async () => {
    const session = seedSession({
      proposedDates: [aProposedDate({ id: 'pd-1', votable: true, accepted: false })],
    });
    const app = opponentApp({
      params: { id: session.id },
      queries: { proposedDateId: 'pd-1', accepted: 'true' },
    });
    await app.store.create(session);

    await expectOkAndAnnounced(await handleOpponentAcceptedPost(app), 'Date accepted');

    const stored = (await app.store.get(session.id))?.session;
    expect(stored?.proposedDates[0]?.accepted).toBe(true);
  });

  test('un-marks a date accepted', async () => {
    const session = seedSession({
      proposedDates: [aProposedDate({ id: 'pd-1', votable: true, accepted: true })],
    });
    const app = opponentApp({
      params: { id: session.id },
      queries: { proposedDateId: 'pd-1', accepted: 'false' },
    });
    await app.store.create(session);

    await expectOkAndAnnounced(await handleOpponentAcceptedPost(app), 'Acceptance removed');

    const stored = (await app.store.get(session.id))?.session;
    expect(stored?.proposedDates[0]?.accepted).toBe(false);
  });

  test('is a no-op when the proposedDateId is missing', async () => {
    const session = seedSession({
      proposedDates: [aProposedDate({ id: 'pd-1', votable: true, accepted: false })],
    });
    const app = opponentApp({ params: { id: session.id }, queries: { accepted: 'true' } });
    await app.store.create(session);

    await handleOpponentAcceptedPost(app);

    const stored = (await app.store.get(session.id))?.session;
    expect(stored?.proposedDates[0]?.accepted).toBe(false);
  });
});
