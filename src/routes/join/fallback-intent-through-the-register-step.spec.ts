import { describe, expect, test } from 'vitest';
import { aPlayer, aProposedDate } from '../../lib/__test-utils__/builders';
import { createApp } from '../../lib/__test-utils__/create-app';
import { seedSession, TOKEN } from './__test-utils__/join-session';
import { handleJoinRegisterPost } from './join-register-post';
import { handleJoinVoteGet } from './join-vote-get';

describe('fallback intent through the register step', () => {
  test('the full chain: unknown player GET -> register POST -> vote GET casts the Vote on arrival', async () => {
    const session = await seedSession({
      players: [aPlayer({ id: 'alice', name: 'Alice' })],
      proposedDates: [aProposedDate()],
    });

    // Step 1: click an unpersonalized vote link — unknown player, pending intent
    const step1 = createApp({
      params: { id: session.id, team: 'home' },
      queries: { token: TOKEN, playerId: 'ghost', 'vote-proposed-date-1': 'Yes' },
    });
    await step1.store.create(session);

    const registerRedirect = await handleJoinVoteGet(step1);
    const registerUrl = registerRedirect.headers.get('Location') ?? '';
    expect(registerUrl).toContain(`/join/${session.id}/home`);
    expect(registerUrl).toContain('vote-proposed-date-1=Yes');

    // Step 2: register by selecting the existing player, pending vote in the query
    const step2 = createApp({
      params: { id: session.id, team: 'home' },
      queries: { token: TOKEN, 'vote-proposed-date-1': 'Yes' },
      body: { playerId: 'alice' },
    });
    await step2.store.create(session);

    const voteRedirect = await handleJoinRegisterPost(step2);
    const voteUrl = voteRedirect.headers.get('Location') ?? '';
    expect(voteUrl).toContain('/vote');
    expect(voteUrl).toContain('vote-proposed-date-1=Yes');

    // Step 3: GET /vote — player now known, vote casts automatically on arrival
    const step3 = createApp({
      params: { id: session.id, team: 'home' },
      queries: { token: TOKEN, playerId: 'alice', 'vote-proposed-date-1': 'Yes' },
    });
    await step3.store.create(session);

    const response = await handleJoinVoteGet(step3);
    const body = await response.text();

    const storedFinal = (await step3.store.get(session.id))?.session;
    expect(storedFinal?.votes).toMatchObject([
      { proposedDateId: 'proposed-date-1', participantId: 'alice', type: 'Yes' },
    ]);
    expect(response.status).toBe(200);
    expect(body).toContain('value="Yes" checked');
  });
});
