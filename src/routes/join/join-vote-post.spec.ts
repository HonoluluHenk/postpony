import { describe, expect, test, vi } from 'vitest';
import {
  aConfirmedSession,
  aPlayer,
  aProposedDate,
  aSession,
  aVote,
} from '../../lib/__test-utils__/builders';
import { createApp } from '../../lib/__test-utils__/create-app';
import { ConflictError } from '../../lib/errors';
import type { Postponement } from '../../lib/models';
import { SqliteSessionStore } from '../../lib/session-store';
import { seedSession, TOKEN } from './__test-utils__/join-session';
import { handleJoinVotePost } from './join-vote-post';

describe('handleJoinVotePost', () => {
  test('stores a new vote for each proposed date', async () => {
    const session = await seedSession({
      players: [aPlayer()],
      proposedDates: [aProposedDate()],
    });
    const app = createApp({
      params: { id: session.id, team: 'home' },
      queries: { token: TOKEN, playerId: 'player-1' },
      body: { 'vote-proposed-date-1': 'Yes' },
    });
    await app.store.create(session);

    const response = await handleJoinVotePost(app);

    const stored = (await app.store.get(session.id))?.session;
    expect(stored?.votes).toMatchObject([
      { proposedDateId: 'proposed-date-1', participantId: 'player-1', type: 'Yes' },
    ]);
    expect(response.status).toBe(200);
  });

  test('updates an existing vote instead of duplicating it', async () => {
    const session = await seedSession({
      players: [aPlayer()],
      proposedDates: [aProposedDate()],
      votes: [aVote({ participantId: 'player-1', proposedDateId: 'proposed-date-1', type: 'Yes' })],
    });
    const app = createApp({
      params: { id: session.id, team: 'home' },
      queries: { token: TOKEN, playerId: 'player-1' },
      body: { 'vote-proposed-date-1': 'No' },
    });
    await app.store.create(session);

    await handleJoinVotePost(app);

    const stored = (await app.store.get(session.id))?.session;
    expect(stored?.votes).toMatchObject([
      { proposedDateId: 'proposed-date-1', participantId: 'player-1', type: 'No' },
    ]);
  });

  test.each(['home', 'away'] as const)(
    'ignores the Vote posted for a closed date for the %s team',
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
        queries: { token: TOKEN, playerId: 'player-1' },
        body: { 'vote-open': 'Yes', 'vote-closed': 'No' },
      });
      await app.store.create(session);

      const response = await handleJoinVotePost(app);

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.votes).toMatchObject([
        { proposedDateId: 'open', participantId: 'player-1', type: 'Yes' },
      ]);
      expect(response.status).toBe(200);
    },
  );

  test('does not change votes when the session is confirmed', async () => {
    const session = await seedSession({
      status: 'Confirmed',
      players: [aPlayer()],
      proposedDates: [aProposedDate()],
      votes: [aVote({ participantId: 'player-1', proposedDateId: 'proposed-date-1', type: 'Yes' })],
    });
    const app = createApp({
      params: { id: session.id, team: 'home' },
      queries: { token: TOKEN, playerId: 'player-1' },
      body: { 'vote-proposed-date-1': 'No' },
    });
    await app.store.create(session);

    const response = await handleJoinVotePost(app);

    const stored = (await app.store.get(session.id))?.session;
    expect(stored?.votes).toMatchObject([
      { proposedDateId: 'proposed-date-1', participantId: 'player-1', type: 'Yes' },
    ]);
    expect(response.status).toBe(200);
    expect(await response.text()).toContain('Voting is closed');
  });

  test('an unknown playerId redirects back to the register step instead of voting', async () => {
    const session = await seedSession({
      players: [aPlayer({ id: 'player-1', name: 'Alice' })],
      proposedDates: [aProposedDate()],
    });
    const app = createApp({
      params: { id: session.id, team: 'home' },
      queries: { token: TOKEN, playerId: 'ghost' },
      body: { 'vote-proposed-date-1': 'Yes' },
    });
    await app.store.create(session);

    const response = await handleJoinVotePost(app);

    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toBe(`/join/${session.id}/home?token=${TOKEN}`);
    const stored = (await app.store.get(session.id))?.session;
    expect(stored?.votes).toHaveLength(0);
  });

  test('redirects when the playerId is missing or belongs to the other team', async () => {
    const session = await seedSession({
      players: [aPlayer({ id: 'player-1', name: 'Alice', teamId: 'home' })],
      proposedDates: [aProposedDate()],
    });

    const missingId = createApp({
      params: { id: session.id, team: 'home' },
      queries: { token: TOKEN },
      body: { 'vote-proposed-date-1': 'Yes' },
    });
    await missingId.store.create(session);
    expect((await handleJoinVotePost(missingId)).headers.get('location')).toBe(
      `/join/${session.id}/home?token=${TOKEN}`,
    );

    const otherTeam = createApp({
      params: { id: session.id, team: 'away' },
      queries: { token: TOKEN, playerId: 'player-1' },
      body: { 'vote-proposed-date-1': 'Yes' },
    });
    await otherTeam.store.create(session);
    const response = await handleJoinVotePost(otherTeam);
    expect(response.status).toBe(302);
    const stored = (await otherTeam.store.get(session.id))?.session;
    expect(stored?.votes).toHaveLength(0);
  });

  test('renders just the vote region for an HTMX save', async () => {
    const session = await seedSession({
      players: [aPlayer()],
      proposedDates: [aProposedDate()],
    });
    const app = createApp({
      params: { id: session.id, team: 'home' },
      queries: { token: TOKEN, playerId: 'player-1' },
      body: { 'vote-proposed-date-1': 'Yes' },
      headers: { 'HX-Request': 'true' },
    });
    await app.store.create(session);

    const response = await handleJoinVotePost(app);
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(body).toContain('<div id="vote-region">');
    expect(body).not.toContain('<!DOCTYPE html>');
  });

  test('tells HTMX to redirect when an HTMX save carries an unknown playerId', async () => {
    const session = await seedSession({
      players: [aPlayer({ id: 'player-1', name: 'Alice' })],
      proposedDates: [aProposedDate()],
    });
    const app = createApp({
      params: { id: session.id, team: 'home' },
      queries: { token: TOKEN, playerId: 'ghost' },
      body: { 'vote-proposed-date-1': 'Yes' },
      headers: { 'HX-Request': 'true' },
    });
    await app.store.create(session);

    const response = await handleJoinVotePost(app);

    expect(response.headers.get('HX-Redirect')).toBe(`/join/${session.id}/home?token=${TOKEN}`);
    const stored = (await app.store.get(session.id))?.session;
    expect(stored?.votes).toHaveLength(0);
  });

  test('persists a plain no-JS form POST and renders the saved status on the full page', async () => {
    const session = await seedSession({
      players: [aPlayer()],
      proposedDates: [aProposedDate()],
    });
    const app = createApp({
      params: { id: session.id, team: 'home' },
      queries: { token: TOKEN, playerId: 'player-1' },
      body: { 'vote-proposed-date-1': 'Yes' },
    });
    await app.store.create(session);

    const response = await handleJoinVotePost(app);
    const body = await response.text();

    expect((await app.store.get(session.id))?.session.votes).toMatchObject([
      { proposedDateId: 'proposed-date-1', participantId: 'player-1', type: 'Yes' },
    ]);
    expect(response.status).toBe(200);
    // No HX header: the native fallback gets a full page, not a region fragment.
    expect(body).toContain('<!DOCTYPE html>');
    expect(body).toContain('role="status"><p>Votes saved</p></div>');
    expect(body).not.toContain('<hx-partial');
  });

  test('ignores a malformed vote value instead of failing the no-JS submission', async () => {
    const session = await seedSession({
      players: [aPlayer()],
      proposedDates: [aProposedDate()],
    });
    const app = createApp({
      params: { id: session.id, team: 'home' },
      queries: { token: TOKEN, playerId: 'player-1' },
      body: { 'vote-proposed-date-1': 'definitely-not-a-vote' },
    });
    await app.store.create(session);

    const response = await handleJoinVotePost(app);
    const body = await response.text();

    expect((await app.store.get(session.id))?.session.votes).toHaveLength(0);
    expect(response.status).toBe(200);
    expect(body).toContain('name="vote-proposed-date-1"');
  });
});

describe('handleJoinVotePost with "Set all"', () => {
  const HTMX = { 'HX-Request': 'true' };

  interface SetAllPost {
    body: Record<string, unknown>;
    headers?: Record<string, string>;
    session?: Parameters<typeof aSession>[0];
    build?: typeof aSession;
  }

  /** Posts "Set all" as player-1 against a poll of date-1 (voted "Yes") and date-2 (no Vote). */
  async function postSetAll({
    body,
    headers = {},
    session: overrides,
    build,
  }: SetAllPost): Promise<{
    response: Response;
    html: string;
    votes: Postponement['votes'] | undefined;
  }> {
    const session = await seedSession(
      {
        players: [aPlayer()],
        proposedDates: [aProposedDate({ id: 'date-1' }), aProposedDate({ id: 'date-2' })],
        votes: [aVote({ participantId: 'player-1', proposedDateId: 'date-1', type: 'Yes' })],
        ...overrides,
      },
      build,
    );
    const app = createApp({
      params: { id: session.id, team: 'home' },
      queries: { token: TOKEN, playerId: 'player-1' },
      body,
      headers,
    });
    await app.store.create(session);
    const response = await handleJoinVotePost(app);
    return {
      response,
      html: await response.text(),
      votes: (await app.store.get(session.id))?.session.votes,
    };
  }

  test('sets every listed date and answers an HTMX request with the vote region', async () => {
    const { response, html, votes } = await postSetAll({
      body: { setAll: 'No', listedDate: ['date-1', 'date-2'] },
      headers: HTMX,
    });

    expect(votes).toMatchObject([
      { proposedDateId: 'date-1', participantId: 'player-1', type: 'No' },
      { proposedDateId: 'date-2', participantId: 'player-1', type: 'No' },
    ]);
    expect(response.status).toBe(200);
    expect(html).toMatch(/^<div id="vote-region">/);
    // Into the status the page already has: a replaced live region may stay silent.
    expect(html).toContain(
      '<hx-partial hx-target="#vote-status" hx-swap="innerHTML"><p>Votes saved</p></hx-partial>',
    );
    // An error message from an earlier save goes away.
    expect(html).toContain(
      '<hx-partial hx-target="#error-container"><div id="error-container"></div></hx-partial>',
    );
  });

  test('answers a plain request with the full page', async () => {
    const { response, html, votes } = await postSetAll({
      body: { setAll: 'IfNecessary', listedDate: ['date-1', 'date-2'] },
    });

    expect(votes).toMatchObject([{ type: 'IfNecessary' }, { type: 'IfNecessary' }]);
    expect(response.status).toBe(200);
    expect(html).toContain('<!DOCTYPE html>');
    expect(html).toContain('Votes saved');
  });

  test('leaves a poll date the form did not list alone', async () => {
    const { html, votes } = await postSetAll({
      // One listed date arrives as a string, not as an array.
      body: { setAll: 'No', listedDate: 'date-1' },
      headers: HTMX,
    });

    expect(votes).toMatchObject([{ proposedDateId: 'date-1', type: 'No' }]);
    expect(html).toContain('name="vote-date-2"');
  });

  test('skips a listed date that is no longer in the poll', async () => {
    const { votes } = await postSetAll({
      body: { setAll: 'No', listedDate: ['date-1', 'hidden', 'deleted'] },
      session: {
        proposedDates: [
          aProposedDate({ id: 'date-1' }),
          aProposedDate({ id: 'hidden', votable: false }),
        ],
      },
    });

    expect(votes).toMatchObject([{ proposedDateId: 'date-1', type: 'No' }]);
  });

  test('ignores a single-date Vote in the same request', async () => {
    const { votes } = await postSetAll({
      body: { setAll: 'No', listedDate: 'date-1', 'vote-date-1': 'Yes', 'vote-date-2': 'Yes' },
    });

    expect(votes).toMatchObject([{ proposedDateId: 'date-1', type: 'No' }]);
  });

  test('an unknown value changes no Vote and answers like any vote POST', async () => {
    const { response, html, votes } = await postSetAll({
      body: { setAll: 'Maybe', listedDate: ['date-1', 'date-2'], 'vote-date-2': 'Yes' },
      headers: HTMX,
    });

    expect(votes).toMatchObject([{ proposedDateId: 'date-1', type: 'Yes' }]);
    expect(response.status).toBe(200);
    expect(html).toMatch(/^<div id="vote-region">/);
  });

  test('changes no Vote on a Confirmed Postponement and shows that voting is closed', async () => {
    const { response, html, votes } = await postSetAll({
      body: { setAll: 'No', listedDate: ['date-1', 'date-2'] },
      session: { confirmedProposedDateId: 'date-1' },
      build: aConfirmedSession,
      headers: HTMX,
    });

    expect(votes).toMatchObject([{ proposedDateId: 'date-1', type: 'Yes' }]);
    expect(response.status).toBe(200);
    expect(response.headers.get('HX-Refresh')).toBe('true');
    expect(html).toContain('Voting is closed');
  });
});

describe('conflict handling', () => {
  test('a concurrent join save surfaces ConflictError instead of overwriting', async () => {
    const session = await seedSession({ players: [aPlayer()], proposedDates: [aProposedDate()] });
    const store = new SqliteSessionStore(':memory:');
    await store.create(session);
    const stale = await store.get(session.id);
    if (!stale) {
      throw new Error('expected the seeded session to be readable');
    }
    // A rival writer lands after the handler's load, so its save loses the race.
    await store.save({ ...session, name: 'rival write' }, stale.loaded);
    vi.spyOn(store, 'get').mockResolvedValueOnce(stale);

    const app = createApp({
      params: { id: session.id, team: 'home' },
      queries: { token: TOKEN, playerId: 'player-1' },
      body: { 'vote-proposed-date-1': 'Yes' },
      store,
    });

    await expect(handleJoinVotePost(app)).rejects.toBeInstanceOf(ConflictError);

    // The rival's write survived — the stale save never clobbered it.
    expect((await store.get(session.id))?.session.name).toBe('rival write');
  });
});
