import { describe, expect, test } from 'vitest';
import { aProposedDate } from '../../lib/__test-utils__/builders';
import { OPPONENT_PASSWORD, opponentApp, seedSession } from './__test-utils__/opponent-app';
import { handleOpponentGet } from './opponent-get';
import { handleOpponentVotablePost } from './votable-post';

describe('sort handling', () => {
  const sortDates = [
    aProposedDate({
      id: 'pd-a',
      dateTimeRange: { start: '2026-09-01T20:00', end: '2026-09-01T22:00' },
      votable: true,
    }),
    aProposedDate({
      id: 'pd-b',
      dateTimeRange: { start: '2026-09-08T20:00', end: '2026-09-08T22:00' },
      votable: true,
    }),
  ];

  test('handleOpponentGet defaults to date grouping without a sort query', async () => {
    const session = seedSession({ proposedDates: sortDates });
    const app = opponentApp({ params: { id: session.id } });
    await app.store.create(session);

    const html = await (await handleOpponentGet(app)).text();

    expect(html).toContain('name="sort" value="date" checked');
    expect(html).toContain('>Week 36<');
  });

  test('handleOpponentGet renders availability grouping when ?sort=availability', async () => {
    const session = seedSession({ proposedDates: sortDates });
    const app = opponentApp({ params: { id: session.id }, queries: { sort: 'availability' } });
    await app.store.create(session);

    const html = await (await handleOpponentGet(app)).text();

    expect(html).toContain('name="sort" value="availability" checked');
    expect(html).toContain('<span>Not playable (2)</span>');
  });

  test('handleOpponentGet treats an unknown sort value as date', async () => {
    const session = seedSession({ proposedDates: sortDates });
    const app = opponentApp({ params: { id: session.id }, queries: { sort: 'bogus' } });
    await app.store.create(session);

    const html = await (await handleOpponentGet(app)).text();

    expect(html).toContain('name="sort" value="date" checked');
  });

  test('a mutation keeps the availability sort from the HX-Current-URL header', async () => {
    const session = seedSession({ proposedDates: sortDates });
    const app = opponentApp({
      params: { id: session.id },
      queries: { proposedDateId: 'pd-a', opponentVotable: 'false' },
      headers: {
        'HX-Request': 'true',
        'HX-Current-URL': `https://game-scheduler.localhost:3000/opponent/${session.id}?opponentCaptainPassword=${OPPONENT_PASSWORD}&sort=availability`,
      },
    });
    await app.store.create(session);

    const html = await (await handleOpponentVotablePost(app)).text();

    expect(html).toContain('name="sort" value="availability" checked');
    expect(html).toContain('<span>Not playable (2)</span>');
  });
});
