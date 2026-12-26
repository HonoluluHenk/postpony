import { describe, expect, test } from 'vitest';
import { aPlayer, aProposedDate, aVote } from '../../lib/__test-utils__/builders';
import { createApp } from '../../lib/__test-utils__/create-app';
import { seedSession, TOKEN } from './__test-utils__/join-session';
import { handleJoinGet } from './join-get';
import { handleJoinVoteGet } from './join-vote-get';

describe('handleJoinVoteGet', () => {
  test('renders the vote step for an identified player', async () => {
    const session = await seedSession({
      players: [aPlayer()],
      proposedDates: [aProposedDate()],
    });
    const app = createApp({
      params: { id: session.id, team: 'home' },
      queries: { token: TOKEN, playerId: 'player-1' },
    });
    await app.store.create(session);

    const response = await handleJoinVoteGet(app);

    expect(response.status).toBe(200);
  });

  test('redirects to step 1 when the player is unknown', async () => {
    const session = await seedSession({ proposedDates: [aProposedDate()] });
    const app = createApp({
      params: { id: session.id, team: 'home' },
      queries: { token: TOKEN, playerId: 'ghost' },
    });
    await app.store.create(session);

    const response = await handleJoinVoteGet(app);

    expect(response.status).toBe(302);
    expect(response.headers.get('Location') ?? '').toContain(`/join/${session.id}/home`);
  });

  test('redirects to step 1 when no player id is given', async () => {
    const session = await seedSession({ players: [aPlayer()], proposedDates: [aProposedDate()] });
    const app = createApp({
      params: { id: session.id, team: 'home' },
      queries: { token: TOKEN },
    });
    await app.store.create(session);

    const response = await handleJoinVoteGet(app);

    expect(response.headers.get('Location')).toBe(`/join/${session.id}/home?token=${TOKEN}`);
  });

  test('preserves the pending vote in the redirect when the player is unknown', async () => {
    const session = await seedSession({ proposedDates: [aProposedDate()] });
    const app = createApp({
      params: { id: session.id, team: 'home' },
      queries: { token: TOKEN, playerId: 'ghost', 'vote-proposed-date-1': 'Yes' },
    });
    await app.store.create(session);

    const response = await handleJoinVoteGet(app);

    expect(response.status).toBe(302);
    const location = response.headers.get('Location') ?? '';
    expect(location).toContain(`/join/${session.id}/home`);
    expect(location).toContain('vote-proposed-date-1=Yes');
  });

  test('does not echo invalid vote values through the fallback redirect', async () => {
    const session = await seedSession({ proposedDates: [aProposedDate()] });
    const app = createApp({
      params: { id: session.id, team: 'home' },
      queries: { token: TOKEN, playerId: 'ghost', 'vote-proposed-date-1': 'Maybe' },
    });
    await app.store.create(session);

    const response = await handleJoinVoteGet(app);

    expect(response.status).toBe(302);
    const location = response.headers.get('Location') ?? '';
    expect(location).toContain(`/join/${session.id}/home`);
    expect(location).not.toContain('vote-proposed-date-1');
  });

  test('does not carry votes for closed dates through the fallback redirect', async () => {
    const session = await seedSession({
      proposedDates: [
        aProposedDate({ id: 'open', votable: true }),
        aProposedDate({ id: 'closed', votable: false }),
      ],
    });
    const app = createApp({
      params: { id: session.id, team: 'home' },
      queries: { token: TOKEN, playerId: 'ghost', 'vote-open': 'Yes', 'vote-closed': 'No' },
    });
    await app.store.create(session);

    const response = await handleJoinVoteGet(app);

    expect(response.status).toBe(302);
    const location = response.headers.get('Location') ?? '';
    expect(location).toContain('vote-open=Yes');
    expect(location).not.toContain('vote-closed');
  });

  test('casts a vote from a one-click GET link and renders the poll', async () => {
    const session = await seedSession({
      players: [aPlayer()],
      proposedDates: [aProposedDate()],
    });
    const app = createApp({
      params: { id: session.id, team: 'home' },
      queries: { token: TOKEN, playerId: 'player-1', 'vote-proposed-date-1': 'Yes' },
    });
    await app.store.create(session);

    const response = await handleJoinVoteGet(app);
    const body = await response.text();

    const stored = (await app.store.get(session.id))?.session;
    expect(stored?.votes).toMatchObject([
      { proposedDateId: 'proposed-date-1', participantId: 'player-1', type: 'Yes' },
    ]);
    expect(response.status).toBe(200);
    expect(body).toContain('value="Yes" checked');
  });

  test('a second click with a different choice silently updates the existing vote', async () => {
    const session = await seedSession({
      players: [aPlayer()],
      proposedDates: [aProposedDate()],
      votes: [aVote({ participantId: 'player-1', proposedDateId: 'proposed-date-1', type: 'Yes' })],
    });
    const app = createApp({
      params: { id: session.id, team: 'home' },
      queries: { token: TOKEN, playerId: 'player-1', 'vote-proposed-date-1': 'No' },
    });
    await app.store.create(session);

    const response = await handleJoinVoteGet(app);

    const stored = (await app.store.get(session.id))?.session;
    expect(stored?.votes).toMatchObject([
      { proposedDateId: 'proposed-date-1', participantId: 'player-1', type: 'No' },
    ]);
    expect(response.status).toBe(200);
  });

  test.each(['home', 'away'] as const)(
    'ignores the Vote in a GET link for a closed date for the %s team',
    async (team) => {
      const session = await seedSession({
        players: [aPlayer({ teamId: team })],
        proposedDates: [
          aProposedDate({ id: 'open', votable: true }),
          aProposedDate({ id: 'closed', votable: false }),
        ],
      });
      const app = createApp({
        params: { id: session.id, team },
        queries: {
          token: TOKEN,
          playerId: 'player-1',
          'vote-open': 'Yes',
          'vote-closed': 'No',
        },
      });
      await app.store.create(session);

      const response = await handleJoinVoteGet(app);

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.votes).toMatchObject([
        { proposedDateId: 'open', participantId: 'player-1', type: 'Yes' },
      ]);
      expect(response.status).toBe(200);
    },
  );

  test("hides an opponent-non-votable date from the opponent team's poll", async () => {
    const session = await seedSession({
      organizerTeam: 'home',
      players: [aPlayer({ id: 'away-player', teamId: 'away' })],
      proposedDates: [
        aProposedDate({ id: 'open' }),
        aProposedDate({ id: 'opponent-off', opponentVotable: false }),
      ],
    });
    const app = createApp({
      params: { id: session.id, team: 'away' },
      queries: {
        token: TOKEN,
        playerId: 'away-player',
        'vote-open': 'Yes',
        'vote-opponent-off': 'No',
      },
    });
    await app.store.create(session);

    const response = await handleJoinVoteGet(app);
    const body = await response.text();

    const stored = (await app.store.get(session.id))?.session;
    expect(stored?.votes).toMatchObject([
      { proposedDateId: 'open', participantId: 'away-player', type: 'Yes' },
    ]);
    expect(stored?.votes).toHaveLength(1);
    expect(body).not.toContain('name="vote-opponent-off"');
    expect(body).toContain('name="vote-open"');
  });

  test('ignores an out-of-domain vote value in a GET link', async () => {
    const session = await seedSession({
      players: [aPlayer()],
      proposedDates: [aProposedDate()],
    });
    const app = createApp({
      params: { id: session.id, team: 'home' },
      queries: { token: TOKEN, playerId: 'player-1', 'vote-proposed-date-1': 'Maybe' },
    });
    await app.store.create(session);

    const response = await handleJoinVoteGet(app);

    const stored = (await app.store.get(session.id))?.session;
    expect(stored?.votes).toHaveLength(0);
    expect(response.status).toBe(200);
  });

  test('throws when the session does not exist', async () => {
    const app = createApp({ params: { id: 'missing', team: 'home' }, queries: { token: TOKEN } });

    await expect(handleJoinVoteGet(app)).rejects.toThrow('Session not found');
  });

  test('throws when the token is missing', async () => {
    const session = await seedSession();
    const app = createApp({ params: { id: session.id, team: 'home' } });
    await app.store.create(session);

    await expect(handleJoinVoteGet(app)).rejects.toThrow('Invalid or missing invitation token.');
  });

  test('throws when the token is wrong', async () => {
    const session = await seedSession();
    const app = createApp({
      params: { id: session.id, team: 'home' },
      queries: { token: 'nope' },
    });
    await app.store.create(session);

    await expect(handleJoinVoteGet(app)).rejects.toThrow('Invalid or missing invitation token.');
  });

  test('throws when the team parameter is invalid', async () => {
    const session = await seedSession();
    const app = createApp({
      params: { id: session.id, team: 'spectators' },
      queries: { token: TOKEN },
    });
    await app.store.create(session);

    await expect(handleJoinVoteGet(app)).rejects.toThrow(
      "Invalid team. Expected 'home' or 'away'.",
    );
  });

  test('does not cast on a Confirmed postponement and renders the confirmed-info view', async () => {
    const session = await seedSession({
      status: 'Confirmed',
      confirmedProposedDateId: 'proposed-date-1',
      players: [aPlayer()],
      proposedDates: [aProposedDate()],
      votes: [aVote({ participantId: 'player-1', proposedDateId: 'proposed-date-1', type: 'Yes' })],
    });
    const app = createApp({
      params: { id: session.id, team: 'home' },
      queries: { token: TOKEN, playerId: 'player-1', 'vote-proposed-date-1': 'No' },
    });
    await app.store.create(session);

    const response = await handleJoinVoteGet(app);
    const body = await response.text();

    const stored = (await app.store.get(session.id))?.session;
    expect(stored?.votes).toMatchObject([
      { proposedDateId: 'proposed-date-1', participantId: 'player-1', type: 'Yes' },
    ]);
    expect(response.status).toBe(200);
    expect(body).toContain('Voting is closed');
  });

  test.each(['home', 'away'] as const)(
    'renders the pre-proposal empty-state hint for the %s team with no votable dates',
    async (team) => {
      const session = await seedSession({
        status: 'Draft',
        players: [aPlayer({ teamId: team })],
        proposedDates: [aProposedDate({ votable: false })],
      });
      const app = createApp({
        params: { id: session.id, team },
        queries: { token: TOKEN, playerId: 'player-1' },
      });
      await app.store.create(session);

      const response = await handleJoinVoteGet(app);
      const body = await response.text();

      expect(response.status).toBe(200);
      expect(body).toContain('No dates have been proposed yet');
      expect(body).not.toContain('name="vote-');
      expect(body).not.toContain('Vote summary');
    },
  );

  test('renders the confirmed-info view on the vote route when the session is Confirmed', async () => {
    const session = await seedSession({
      status: 'Confirmed',
      confirmedProposedDateId: 'proposed-date-1',
      reopenCount: 1,
      players: [aPlayer()],
      proposedDates: [aProposedDate()],
    });
    const app = createApp({
      params: { id: session.id, team: 'home' },
      queries: { token: TOKEN, playerId: 'player-1' },
    });
    await app.store.create(session);

    const response = await handleJoinVoteGet(app);
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(body).toContain('Voting is closed');
    expect(body).toMatch(/<h1>Mo September 1 8:00\sPM 2025<\/h1>/);
    expect(body).toContain('Times reopened');
    expect(body).not.toContain('name="vote-');
    expect(body).not.toContain('Vote summary');
  });

  test('renders the confirmed-info view on the join route when the session is Confirmed', async () => {
    const session = await seedSession({
      status: 'Confirmed',
      confirmedProposedDateId: 'proposed-date-1',
      proposedDates: [aProposedDate()],
    });
    const app = createApp({
      params: { id: session.id, team: 'home' },
      queries: { token: TOKEN },
    });
    await app.store.create(session);

    const response = await handleJoinGet(app);
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(body).toContain('Voting is closed');
    expect(body).not.toContain('join_select_player');
    expect(body).not.toContain('name="newPlayerName"');
  });
});
