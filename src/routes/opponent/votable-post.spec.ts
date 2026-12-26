import { describe, expect, test } from 'vitest';
import { aProposedDate } from '../../lib/__test-utils__/builders';
import {
  expectOkAndAnnounced,
  expectOpponentConfirmedRejected,
  opponentApp,
  seedSession,
} from './__test-utils__/opponent-app';
import { handleOpponentVotablePost } from './votable-post';

describe('handleOpponentVotablePost', () => {
  test('rejects the toggle while Confirmed', async () => {
    await expectOpponentConfirmedRejected(handleOpponentVotablePost, {
      proposedDateId: 'pd-1',
      opponentVotable: 'false',
    });
  });

  test('turns the opponent team votable off', async () => {
    const session = seedSession({
      proposedDates: [aProposedDate({ id: 'pd-1', votable: true, opponentVotable: true })],
    });
    const app = opponentApp({
      params: { id: session.id },
      queries: { proposedDateId: 'pd-1', opponentVotable: 'false' },
    });
    await app.store.create(session);

    await expectOkAndAnnounced(await handleOpponentVotablePost(app), 'Date removed from your poll');

    const stored = (await app.store.get(session.id))?.session;
    expect(stored?.proposedDates[0]?.opponentVotable).toBe(false);
  });

  test('turns the opponent team votable back on', async () => {
    const session = seedSession({
      proposedDates: [
        aProposedDate({
          id: 'pd-1',
          votable: true,
          opponentVotable: false,
        }),
      ],
    });
    const app = opponentApp({
      params: { id: session.id },
      queries: { proposedDateId: 'pd-1', opponentVotable: 'true' },
    });
    await app.store.create(session);

    await expectOkAndAnnounced(await handleOpponentVotablePost(app), 'Date restored to your poll');

    const stored = (await app.store.get(session.id))?.session;
    expect(stored?.proposedDates[0]?.opponentVotable).toBe(true);
  });

  test('is a no-op on a non-votable date', async () => {
    const session = seedSession({
      proposedDates: [
        aProposedDate({
          id: 'pd-1',
          votable: false,
          opponentVotable: true,
        }),
      ],
    });
    const app = opponentApp({
      params: { id: session.id },
      queries: { proposedDateId: 'pd-1', opponentVotable: 'false' },
    });
    await app.store.create(session);

    await handleOpponentVotablePost(app);

    const stored = (await app.store.get(session.id))?.session;
    expect(stored?.proposedDates[0]?.opponentVotable).toBe(true);
  });

  test('is a no-op when the proposedDateId is missing', async () => {
    const session = seedSession({
      proposedDates: [aProposedDate({ id: 'pd-1', votable: true, opponentVotable: true })],
    });
    const app = opponentApp({
      params: { id: session.id },
      queries: { opponentVotable: 'false' },
    });
    await app.store.create(session);

    await handleOpponentVotablePost(app);

    const stored = (await app.store.get(session.id))?.session;
    expect(stored?.proposedDates[0]?.opponentVotable).toBe(true);
  });

  test('answers a plain request with the full page', async () => {
    const session = seedSession({
      proposedDates: [aProposedDate({ id: 'pd-1', votable: true })],
    });
    const app = opponentApp({
      params: { id: session.id },
      queries: { proposedDateId: 'pd-1', opponentVotable: 'false' },
    });
    await app.store.create(session);

    const response = await handleOpponentVotablePost(app);

    expect(response.status).toBe(200);
    expect(await response.text()).toContain('<html');
  });
});
