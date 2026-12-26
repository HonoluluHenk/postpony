import { describe, expect, test, vi } from 'vitest';
import { buildApp } from '../../build-app';
import {
  aConfirmedSession,
  aPlayer,
  aProposedDate,
  aSession,
  aVote,
} from '../../lib/__test-utils__/builders';
import { zurichClockAt } from '../../lib/__test-utils__/clock';
import { createApp } from '../../lib/__test-utils__/create-app';
import { hashPassword } from '../../lib/crypto-utils';
import { ConflictError } from '../../lib/errors';
import type { Postponement } from '../../lib/models';
import { SqliteSessionStore } from '../../lib/session-store';
import { getTranslation, languageOptions } from '../../locales';
import { JoinPage, type JoinPageProps } from './join';
import { handleJoinGet } from './join-get';
import { handleJoinRegisterPost } from './join-register-post';
import { handleJoinVoteGet } from './join-vote-get';
import { handleJoinVotePost } from './join-vote-post';

const TOKEN = 'player-pw';

async function seedSession(
  overrides: Parameters<typeof aSession>[0] = {},
  build: typeof aSession = aSession,
): Promise<ReturnType<typeof aSession>> {
  return build({
    homePlayerPasswordHash: await hashPassword(TOKEN),
    awayPlayerPasswordHash: await hashPassword(TOKEN),
    ...overrides,
  });
}

describe('join handlers', () => {
  describe('handleJoinGet', () => {
    test('throws when the session does not exist', async () => {
      const app = createApp({ params: { id: 'missing', team: 'home' }, queries: { token: TOKEN } });

      await expect(handleJoinGet(app)).rejects.toThrow('Session not found');
    });

    test('throws when the token is missing', async () => {
      const session = await seedSession();
      const app = createApp({ params: { id: session.id, team: 'home' } });
      await app.store.create(session);

      await expect(handleJoinGet(app)).rejects.toThrow('Invalid or missing invitation token.');
    });

    test('throws when the token is wrong', async () => {
      const session = await seedSession();
      const app = createApp({
        params: { id: session.id, team: 'home' },
        queries: { token: 'nope' },
      });
      await app.store.create(session);

      await expect(handleJoinGet(app)).rejects.toThrow('Invalid or missing invitation token.');
    });

    test('throws when the team parameter is invalid', async () => {
      const session = await seedSession();
      const app = createApp({
        params: { id: session.id, team: 'spectators' },
        queries: { token: TOKEN },
      });
      await app.store.create(session);

      await expect(handleJoinGet(app)).rejects.toThrow("Invalid team. Expected 'home' or 'away'.");
    });

    test('renders the join page for a valid token and team', async () => {
      const session = await seedSession({ players: [aPlayer({ name: 'Alice' })] });
      const app = createApp({
        params: { id: session.id, team: 'home' },
        queries: { token: TOKEN },
      });
      await app.store.create(session);

      const response = await handleJoinGet(app);
      const body = await response.text();

      expect(response.status).toBe(200);
      expect(body).toContain('Select your name');
      expect(body).toContain('name="playerId" value="player-1"');
      expect(body).toContain('Alice');
      expect(body).toContain(`action="/join/${session.id}/home/register?token=${TOKEN}"`);
      expect(body).toContain(`postpony-player-${session.id}-home`);
    });

    test('renders the register form carrying a pending vote in its action', async () => {
      const session = await seedSession({ proposedDates: [aProposedDate()] });
      const app = createApp({
        params: { id: session.id, team: 'home' },
        queries: { token: TOKEN, 'vote-proposed-date-1': 'Yes' },
      });
      await app.store.create(session);

      const response = await handleJoinGet(app);
      const body = await response.text();

      expect(response.status).toBe(200);
      expect(body).toContain(
        `action="/join/${session.id}/home/register?token=${TOKEN}&amp;vote-proposed-date-1=Yes`,
      );
      expect(body).toContain("key.indexOf('vote-') === 0");
    });
  });

  describe('handleJoinRegisterPost', () => {
    test('creates a new player for the given team and redirects to the vote step', async () => {
      const session = await seedSession();
      const app = createApp({
        params: { id: session.id, team: 'away' },
        queries: { token: TOKEN },
        body: { newPlayerName: 'Alice' },
      });
      await app.store.create(session);

      const response = await handleJoinRegisterPost(app);

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.players).toMatchObject([{ name: 'Alice', teamId: 'away' }]);
      expect(response.status).toBe(302);
      const location = response.headers.get('Location') ?? '';
      expect(location).toContain(`playerId=${stored?.players[0]?.id ?? ''}`);
      expect(location).toContain(`token=${TOKEN}`);
    });

    test('selects an existing player by name without creating a duplicate', async () => {
      const existing = aPlayer({ id: 'away-1', name: 'Bob', teamId: 'away' });
      const session = await seedSession({ players: [existing] });
      const app = createApp({
        params: { id: session.id, team: 'away' },
        queries: { token: TOKEN },
        body: { newPlayerName: 'bob' },
      });
      await app.store.create(session);

      const response = await handleJoinRegisterPost(app);

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.players).toMatchObject([{ id: 'away-1', name: 'Bob', teamId: 'away' }]);
      expect(response.headers.get('Location') ?? '').toContain('playerId=away-1');
    });

    test('selects an existing player by id', async () => {
      const existing = aPlayer({ id: 'home-1', name: 'Carol', teamId: 'home' });
      const session = await seedSession({ players: [existing] });
      const app = createApp({
        params: { id: session.id, team: 'home' },
        queries: { token: TOKEN },
        body: { playerId: 'home-1' },
      });
      await app.store.create(session);

      const response = await handleJoinRegisterPost(app);

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.players).toMatchObject([{ id: 'home-1', name: 'Carol', teamId: 'home' }]);
      expect(response.headers.get('Location') ?? '').toContain('playerId=home-1');
    });

    test('returns the join form with an inline error when neither a name nor a selection is provided', async () => {
      const session = await seedSession();
      const app = createApp({
        params: { id: session.id, team: 'home' },
        queries: { token: TOKEN },
        body: {},
      });
      await app.store.create(session);

      const response = await handleJoinRegisterPost(app);
      const body = await response.text();

      expect(response.status).toBe(200);
      expect(body).toContain('<p>Select your name or enter a new one.</p>');
      expect(body).toContain('role="alert"');
      expect(body).toContain('aria-invalid="true"');
    });

    test('lists the names alphabetically on the page and again with the error', async () => {
      const session = await seedSession({
        players: [
          aPlayer({ id: 'p1', name: 'Zoe', teamId: 'home' }),
          aPlayer({ id: 'p2', name: 'Ägidius', teamId: 'home' }),
          aPlayer({ id: 'p3', name: 'bea', teamId: 'home' }),
        ],
      });
      const app = createApp({
        params: { id: session.id, team: 'home' },
        queries: { token: TOKEN },
        body: {},
      });
      await app.store.create(session);

      for (const handler of [handleJoinGet, handleJoinRegisterPost]) {
        const html = await (await handler(app)).text();
        const names = [...html.matchAll(/type="radio"[^>]*\/?>\s*<span>([^<]+)<\/span>/g)].map(
          (m) => m[1],
        );
        expect(names).toEqual(['Ägidius', 'bea', 'Zoe']);
      }
    });

    test('says what to fix in German, informal and without "bitte"', async () => {
      const session = await seedSession();
      const app = createApp({
        params: { id: session.id, team: 'home' },
        queries: { token: TOKEN },
        body: {},
        locale: 'de-CH',
      });
      await app.store.create(session);

      const body = await (await handleJoinRegisterPost(app)).text();

      expect(body).toContain('<p>Wähle deinen Namen oder gib einen neuen ein.</p>');
    });

    test('blocks registration when the session is Confirmed and redirects to the confirmed view', async () => {
      const session = await seedSession({ status: 'Confirmed' });
      const app = createApp({
        params: { id: session.id, team: 'away' },
        queries: { token: TOKEN },
        body: { newPlayerName: 'Alice' },
      });
      await app.store.create(session);

      const response = await handleJoinRegisterPost(app);

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.players).toHaveLength(0);
      expect(response.status).toBe(302);
      expect(response.headers.get('Location') ?? '').toContain(`/join/${session.id}/away`);
    });

    test('appends pending votes to the redirect back to the vote page', async () => {
      const session = await seedSession({ proposedDates: [aProposedDate()] });
      const app = createApp({
        params: { id: session.id, team: 'home' },
        queries: { token: TOKEN, 'vote-proposed-date-1': 'IfNecessary' },
        body: { newPlayerName: 'Alice' },
      });
      await app.store.create(session);

      const response = await handleJoinRegisterPost(app);

      expect(response.status).toBe(302);
      const location = response.headers.get('Location') ?? '';
      expect(location).toContain('/vote');
      expect(location).toContain('vote-proposed-date-1=IfNecessary');
    });

    test('keeps pending votes in the register form action on the inline error re-render', async () => {
      const session = await seedSession({ players: [aPlayer()], proposedDates: [aProposedDate()] });
      const app = createApp({
        params: { id: session.id, team: 'home' },
        queries: { token: TOKEN, 'vote-proposed-date-1': 'No' },
        body: {},
      });
      await app.store.create(session);

      const response = await handleJoinRegisterPost(app);
      const body = await response.text();

      expect(response.status).toBe(200);
      expect(body).toContain(
        `action="/join/${session.id}/home/register?token=${TOKEN}&amp;vote-proposed-date-1=No"`,
      );
    });

    test('allows registration when the session is Draft (pre-proposal)', async () => {
      const session = await seedSession({ status: 'Draft' });
      const app = createApp({
        params: { id: session.id, team: 'away' },
        queries: { token: TOKEN },
        body: { newPlayerName: 'Alice' },
      });
      await app.store.create(session);

      const response = await handleJoinRegisterPost(app);

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.players).toMatchObject([{ name: 'Alice', teamId: 'away' }]);
      expect(response.status).toBe(302);
    });

    test('throws when the token is wrong', async () => {
      const session = await seedSession();
      const app = createApp({
        params: { id: session.id, team: 'home' },
        queries: { token: 'nope' },
        body: { newPlayerName: 'Alice' },
      });
      await app.store.create(session);

      await expect(handleJoinRegisterPost(app)).rejects.toThrow(
        'Invalid or missing invitation token.',
      );
    });
  });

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
        votes: [
          aVote({ participantId: 'player-1', proposedDateId: 'proposed-date-1', type: 'Yes' }),
        ],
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
        votes: [
          aVote({ participantId: 'player-1', proposedDateId: 'proposed-date-1', type: 'Yes' }),
        ],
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
        votes: [
          aVote({ participantId: 'player-1', proposedDateId: 'proposed-date-1', type: 'Yes' }),
        ],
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
        votes: [
          aVote({ participantId: 'player-1', proposedDateId: 'proposed-date-1', type: 'Yes' }),
        ],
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

  describe('page head', () => {
    const TITLE = '<title>Thun vs Ostermundigen</title>';
    const HEADER_H1 = '<h1 id="site-title" class="site-header__title">Thun vs Ostermundigen</h1>';
    const CONTENT_H1 = '<h1>Thun vs Ostermundigen</h1>';
    // The Organizer head's format (datePartsLine): weekday, date, time, year.
    const CONFIRMED_H1 =
      /<h1>Mo September 1 8:00\sPM 2025<\/h1>\s*<p class="edit-head-matchup">Thun vs Ostermundigen<\/p>/;
    const META =
      /<div class="edit-head-meta"><span>We August 20 7:30\sPM 2025<\/span><button type="button" id="status-chip" class="chip" [^>]*><span>Status: Voting<\/span>/;
    const NAME_STEPS =
      '<ol class="chip-details-steps"><li>Enter or select your name, then vote on each date.</li><li>The organizer then confirms one date.</li></ol>';
    const VOTE_STEPS =
      '<ol class="chip-details-steps"><li>Vote on each date.</li><li>The organizer then confirms one date.</li></ol>';
    const match = {
      homeTeam: 'Thun',
      guestTeam: 'Ostermundigen',
      originalMatchDateTime: '2025-08-20T19:30',
    };
    const confirmed = {
      ...match,
      status: 'Confirmed' as const,
      proposedDates: [aProposedDate()],
      confirmedProposedDateId: 'proposed-date-1',
    };

    // One page title (ticket 21): one h1, and nothing else repeats it.
    function onlyH1(body: string): void {
      expect(body.match(/<h1/g)).toHaveLength(1);
      expect(body).not.toMatch(/<h[2-6][^>]*>Thun vs Ostermundigen/);
    }

    async function joinGet(
      session: Postponement,
      headers: Record<string, string> = {},
    ): Promise<string> {
      const app = createApp({
        params: { id: session.id, team: 'home' },
        queries: { token: TOKEN },
        headers,
      });
      await app.store.create(session);
      return (await handleJoinGet(app)).text();
    }

    test('pick/add player view: the match as the h1, the original date and the status beneath', async () => {
      const body = await joinGet(
        await seedSession({ ...match, status: 'Voting', proposedDates: [aProposedDate()] }),
      );

      expect(body).toContain(TITLE);
      expect(body).toContain(`<header class="edit-head">${CONTENT_H1}`);
      expect(body).toMatch(META);
      expect(body).toContain(NAME_STEPS);
      expect(body).toContain('<span id="site-title" hidden=""></span>');
      onlyH1(body);
    });

    test('pick/add player view re-rendered with an error keeps the head', async () => {
      const session = await seedSession({
        ...match,
        status: 'Voting',
        proposedDates: [aProposedDate()],
      });
      const app = createApp({
        params: { id: session.id, team: 'home' },
        queries: { token: TOKEN },
        body: {},
      });
      await app.store.create(session);

      const body = await (await handleJoinRegisterPost(app)).text();

      expect(body).toContain('Select your name or enter a new one');
      expect(body).toContain(TITLE);
      expect(body).toContain(CONTENT_H1);
      expect(body).toMatch(META);
      expect(body).toContain(NAME_STEPS);
      onlyH1(body);
    });

    test.each([
      ['2026-12-17T12:00', '<p>Wait until the organizer proposes dates.</p>'],
      ['2026-12-18T12:00', '<span id="status-chip">Status: Draft</span>'],
    ])(
      'Draft on %s, around the end of the Planning Window: every view shows %s',
      async (now, status) => {
        const session = await seedSession({
          ...match,
          originalMatchDateTime: '2026-11-20T19:30',
          status: 'Draft',
          players: [aPlayer()],
          proposedDates: [],
        });
        const app = createApp({
          params: { id: session.id, team: 'home' },
          queries: { token: TOKEN, playerId: 'player-1' },
          body: {},
          clock: zurichClockAt(now),
        });
        await app.store.create(session);

        expect(await (await handleJoinGet(app)).text()).toContain(status);
        expect(await (await handleJoinRegisterPost(app)).text()).toContain(status);
      },
    );

    test('no date in the poll: the status is plain text on the name step and the vote step', async () => {
      const session = await seedSession({
        ...match,
        status: 'Voting',
        players: [aPlayer()],
        proposedDates: [aProposedDate({ votable: false })],
      });
      const app = createApp({
        params: { id: session.id, team: 'home' },
        queries: { token: TOKEN, playerId: 'player-1' },
        body: {},
      });
      await app.store.create(session);

      for (const handler of [handleJoinGet, handleJoinRegisterPost, handleJoinVoteGet]) {
        expect(await (await handler(app)).text()).toContain(
          '<span id="status-chip">Status: Voting</span>',
        );
      }
    });

    test('pick/add player view, boosted: the head in main, the tab title and an empty header slot as a partial', async () => {
      const body = await joinGet(
        await seedSession({ ...match, status: 'Voting', proposedDates: [aProposedDate()] }),
        {
          'HX-Request': 'true',
        },
      );

      expect(body).not.toContain('<!DOCTYPE html>');
      expect(body).toContain(TITLE);
      expect(body).toContain(
        '<hx-partial hx-target="#site-title"><span id="site-title" hidden=""></span></hx-partial>',
      );
      expect(body).toContain(CONTENT_H1);
      expect(body).toMatch(META);
      onlyH1(body);
    });

    async function voteGet(headers: Record<string, string> = {}): Promise<string> {
      const session = await seedSession({
        ...match,
        status: 'Voting',
        players: [aPlayer()],
        proposedDates: [aProposedDate()],
      });
      const app = createApp({
        params: { id: session.id, team: 'home' },
        queries: { token: TOKEN, playerId: 'player-1' },
        headers,
      });
      await app.store.create(session);
      return (await handleJoinVoteGet(app)).text();
    }

    test('vote view: the same head as pick/add, the match as the h1, the original date and the status beneath', async () => {
      const body = await voteGet();

      expect(body).toContain(TITLE);
      expect(body).toContain(`<header class="edit-head">${CONTENT_H1}`);
      expect(body).toMatch(META);
      expect(body).toContain(VOTE_STEPS);
      expect(body).toContain('<span id="site-title" hidden=""></span>');
      expect(body).not.toContain(HEADER_H1);
      expect(body).toContain('<h2>Your availability</h2>');
      onlyH1(body);
    });

    test('vote view, HTMX save: only the vote region, the head stays untouched', async () => {
      const body = await voteGet({ 'HX-Request': 'true' });

      expect(body).toMatch(/^<div id="vote-region">/);
      expect(body).not.toContain('<h1');
      expect(body).not.toContain('edit-head');
    });

    test('Confirmed view: the confirmed date as the h1, the match beneath, no chip', async () => {
      const body = await joinGet(await seedSession({ ...confirmed, reopenCount: 1 }));

      expect(body).toContain(TITLE);
      expect(body).toMatch(CONFIRMED_H1);
      expect(body).toContain('<span>Originally We August 20 7:30');
      expect(body).toContain('<span class="muted">Times reopened: 1</span>');
      expect(body).not.toContain('status-chip');
      expect(body).not.toContain('Confirmed date:');
      expect(body).toContain('<span id="site-title" hidden=""></span>');
      onlyH1(body);
    });

    test('Confirmed view, boosted: the head in main, the tab title and an empty header slot as a partial', async () => {
      const body = await joinGet(await seedSession(confirmed), { 'HX-Request': 'true' });

      expect(body).not.toContain('<!DOCTYPE html>');
      expect(body).toContain(TITLE);
      expect(body).toContain(
        '<hx-partial hx-target="#site-title"><span id="site-title" hidden=""></span></hx-partial>',
      );
      expect(body).toMatch(CONFIRMED_H1);
      onlyH1(body);
    });
  });

  describe('JoinPage direct render', () => {
    function joinPageProps(overrides: Partial<JoinPageProps> = {}): JoinPageProps {
      return {
        t: (key, params) => getTranslation('en-US', key, params),
        locale: 'en-US',
        isPartial: false,
        baseUrl: 'https://game-scheduler.localhost:3000',
        languageOptions: languageOptions(),
        year: 2026,
        sessionId: 'session-1',
        team: 'home',
        session: aSession({ homeTeam: 'Thun', guestTeam: 'Ostermundigen' }),
        token: TOKEN,
        players: [aPlayer({ id: 'player-1', name: 'Alice' })],
        planningWindowEnded: false,
        dateOffered: true,
        ...overrides,
      };
    }

    test('defaults pending votes to empty, leaving the register action unpolluted', () => {
      const html = (
        JoinPage(joinPageProps()) as {
          toString(): string;
        }
      ).toString();

      expect(html).toContain(`action="/join/session-1/home/register?token=${TOKEN}"`);
    });

    test('the name list goes straight to the name field: its label carries the "or"', () => {
      const html = (
        JoinPage(joinPageProps()) as {
          toString(): string;
        }
      ).toString();

      expect(html).toMatch(
        /<\/fieldset><div class="field label border"><input type="text" id="newPlayerName"/,
      );
      expect(html).toContain('<label for="newPlayerName">Or enter your name</label>');
    });

    test.each([
      ['en-US', 'Your name'],
      ['de-CH', 'Dein Name'],
    ] as const)(
      '%s: with no players listed, the field label does not start with "Or"',
      (locale, label) => {
        const html = (
          JoinPage(
            joinPageProps({
              locale,
              t: (key, params) => getTranslation(locale, key, params),
              players: [],
            }),
          ) as {
            toString(): string;
          }
        ).toString();

        expect(html).toContain(`<label for="newPlayerName">${label}</label>`);
      },
    );

    test('error with players listed: the radio group is invalid, described by the error, and its first radio takes focus', () => {
      const html = (
        JoinPage(
          joinPageProps({
            players: [
              aPlayer({ id: 'player-1', name: 'Alice' }),
              aPlayer({ id: 'player-2', name: 'Bob' }),
            ],
            error: 'Select your name or enter a new one.',
          }),
        ) as {
          toString(): string;
        }
      ).toString();

      expect(html).toContain(
        '<fieldset class="field border radio-group invalid" aria-invalid="true" aria-describedby="join-error">',
      );
      expect(html).toContain('<input type="radio" name="playerId" value="player-1" autofocus=""/>');
      expect(html).toContain('<input type="radio" name="playerId" value="player-2"/>');
      expect(html.match(/autofocus/g)).toHaveLength(1);
    });

    test('error with no players listed: the name field takes focus', () => {
      const html = (
        JoinPage(joinPageProps({ players: [], error: 'Select your name or enter a new one.' })) as {
          toString(): string;
        }
      ).toString();

      expect(html).toMatch(/<input type="text" id="newPlayerName"[^>]* autofocus=""/);
    });

    test('the error is a plain alert: no icon beside the text that already says it', () => {
      const html = (
        JoinPage(joinPageProps({ error: 'Select your name or enter a new one.' })) as {
          toString(): string;
        }
      ).toString();

      expect(html).toContain(
        '<div id="join-error" class="error padding white-text" role="alert"><p>Select your name or enter a new one.</p></div>',
      );
    });

    test('without an error nothing takes focus and nothing is marked invalid', () => {
      const html = (
        JoinPage(joinPageProps()) as {
          toString(): string;
        }
      ).toString();

      expect(html).not.toMatch(/autofocus|aria-invalid|join-error/);
    });
  });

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

  describe('per-team join guard', () => {
    const HOME_TOKEN = 'home-only-pw';
    const AWAY_TOKEN = 'away-only-pw';

    async function seedDistinct(): Promise<ReturnType<typeof aSession>> {
      return aSession({
        homePlayerPasswordHash: await hashPassword(HOME_TOKEN),
        awayPlayerPasswordHash: await hashPassword(AWAY_TOKEN),
      });
    }

    test('opens the home join page with the home-player password', async () => {
      const session = await seedDistinct();
      const app = createApp({
        params: { id: session.id, team: 'home' },
        queries: { token: HOME_TOKEN },
      });
      await app.store.create(session);

      const response = await handleJoinGet(app);

      expect(response.status).toBe(200);
    });

    test('opens the away join page with the away-player password', async () => {
      const session = await seedDistinct();
      const app = createApp({
        params: { id: session.id, team: 'away' },
        queries: { token: AWAY_TOKEN },
      });
      await app.store.create(session);

      const response = await handleJoinGet(app);

      expect(response.status).toBe(200);
    });

    test('refuses the away-player password on the home path with the wrong-team message', async () => {
      const session = await seedDistinct();
      const app = createApp({
        params: { id: session.id, team: 'home' },
        queries: { token: AWAY_TOKEN },
      });
      await app.store.create(session);

      await expect(handleJoinGet(app)).rejects.toThrow('This link is for the other team.');
    });

    test('refuses the home-player password on the away path with the wrong-team message', async () => {
      const session = await seedDistinct();
      const app = createApp({
        params: { id: session.id, team: 'away' },
        queries: { token: HOME_TOKEN },
      });
      await app.store.create(session);

      await expect(handleJoinGet(app)).rejects.toThrow('This link is for the other team.');
    });

    test('refuses a token matching no team hash with the invalid-token message', async () => {
      const session = await seedDistinct();
      const app = createApp({
        params: { id: session.id, team: 'home' },
        queries: { token: 'bogus' },
      });
      await app.store.create(session);

      await expect(handleJoinGet(app)).rejects.toThrow('Invalid or missing invitation token.');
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

  // Through the whole app: the 409 page and the retargeted alert come from its error handler.
  describe('simultaneous requests', () => {
    const NOTICE =
      'Another change was saved in the meantime. Reload the page and try your change again.';
    const ORGANIZER_PASSWORD = 'organizer-pw';

    type Send = (
      path: string,
      form?: Record<string, string>,
      headers?: Record<string, string>,
    ) => Promise<Response>;

    async function appWith(overrides: Parameters<typeof aSession>[0]): Promise<{
      store: SqliteSessionStore;
      post: Send;
      get: (path: string) => Promise<Response>;
    }> {
      const store = new SqliteSessionStore(':memory:');
      await store.create(
        await seedSession({
          status: 'Voting',
          organizerCaptainPasswordHash: await hashPassword(ORGANIZER_PASSWORD),
          ...overrides,
        }),
      );
      const app = buildApp(store);
      const english = { 'Accept-Language': 'en-US' };
      return {
        store,
        post: async (path, form = {}, headers = {}) =>
          app.request(path, {
            method: 'POST',
            body: new URLSearchParams(form),
            headers: { ...english, ...headers },
          }),
        get: async (path) => app.request(path, { headers: english }),
      };
    }

    /** Runs `rival` to its end between the next request's load and its save. */
    function afterNextLoad(store: SqliteSessionStore, rival: () => Promise<Response>): void {
      const load = store.get.bind(store);
      vi.spyOn(store, 'get').mockImplementationOnce(async (id) => {
        const stored = await load(id);
        expect((await rival()).status).toBeLessThan(400);
        return stored;
      });
    }

    async function storedSession(store: SqliteSessionStore): Promise<Postponement | undefined> {
      return (await store.get('test-session'))?.session;
    }

    const REGISTER = `/join/test-session/home/register?token=${TOKEN}`;
    const VOTE = `/join/test-session/home/vote?playerId=player-1&token=${TOKEN}`;

    test('One of several Votes cannot be saved', async () => {
      const { store, post } = await appWith({
        players: [aPlayer()],
        proposedDates: ['pd-1', 'pd-2', 'pd-3'].map((id) => aProposedDate({ id })),
      });
      afterNextLoad(store, () =>
        post(
          `/edit/test-session/proposed-date-delete?proposedDateId=pd-2&organizerPassword=${ORGANIZER_PASSWORD}`,
        ),
      );

      const refused = await post(
        VOTE,
        { 'vote-pd-1': 'Yes', 'vote-pd-2': 'Yes', 'vote-pd-3': 'Yes' },
        { 'HX-Request': 'true' },
      );

      expect(refused.status).toBe(409);
      expect(refused.headers.get('HX-Retarget')).toBe('#error-container');
      expect(await refused.text()).toContain(NOTICE);
      expect(await storedSession(store)).toMatchObject({
        proposedDates: [{ id: 'pd-1' }, { id: 'pd-3' }],
        votes: [],
      });
    });

    describe('Two visitors enter the same new name', () => {
      async function refusedVisitor(): Promise<
        Awaited<ReturnType<typeof appWith>> & { refused: Response; brunoId: string | undefined }
      > {
        const app = await appWith({ proposedDates: [aProposedDate()] });
        afterNextLoad(app.store, () => app.post(REGISTER, { newPlayerName: 'Bruno' }));
        const refused = await app.post(REGISTER, { newPlayerName: 'Bruno' });
        return { ...app, refused, brunoId: (await storedSession(app.store))?.players[0]?.id };
      }

      test('one joins, the other is refused with the notice', async () => {
        const { store, refused } = await refusedVisitor();

        expect(refused.status).toBe(409);
        expect(await refused.text()).toContain(NOTICE);
        expect((await storedSession(store))?.players).toMatchObject([
          { name: 'Bruno', teamId: 'home' },
        ]);
      });

      test('After the refusal, sending the form again joins as the one Bruno', async () => {
        const { store, post, get, brunoId } = await refusedVisitor();

        const again = await post(REGISTER, { newPlayerName: 'Bruno' });

        expect(again.status).toBe(302);
        const location = again.headers.get('Location') ?? '';
        expect(location).toContain(`/join/test-session/home/vote?playerId=${brunoId}&`);
        const votePage = await get(location);
        expect(votePage.status).toBe(200);
        // The page names no Participant; its form votes as the one in the link.
        expect(await votePage.text()).toContain(
          `action="/join/test-session/home/vote?playerId=${brunoId}&amp;`,
        );
        expect((await storedSession(store))?.players).toMatchObject([{ name: 'Bruno' }]);
      });

      test('Opening the invitation link after the refusal lists Bruno', async () => {
        const { get, brunoId } = await refusedVisitor();

        const page = await (await get(`/join/test-session/home?token=${TOKEN}`)).text();

        expect(page).toContain(`name="playerId" value="${brunoId}"`);
        expect(page).toContain('<span>Bruno</span>');
      });
    });

    test('Picking an existing name while the Organizer confirms', async () => {
      const { store, post } = await appWith({
        players: [aPlayer()],
        proposedDates: [aProposedDate({ accepted: true })],
      });
      afterNextLoad(store, () =>
        post(
          `/edit/test-session/proposed-date-confirm?proposedDateId=proposed-date-1&organizerPassword=${ORGANIZER_PASSWORD}`,
        ),
      );

      const picked = await post(REGISTER, { playerId: 'player-1' });

      expect(picked.status).toBe(302);
      expect(picked.headers.get('Location')).toContain('/vote?playerId=player-1&');
      expect(await storedSession(store)).toMatchObject({
        status: 'Confirmed',
        confirmedProposedDateId: 'proposed-date-1',
        players: [{ id: 'player-1' }],
      });
    });

    test('Two Participants vote at the same moment', async () => {
      const { store, post } = await appWith({
        players: [aPlayer(), aPlayer({ id: 'player-2', name: 'Anna' })],
        proposedDates: [aProposedDate()],
      });
      afterNextLoad(store, () =>
        post(VOTE.replace('player-1', 'player-2'), { 'vote-proposed-date-1': 'No' }),
      );

      const saved = await post(VOTE, { 'vote-proposed-date-1': 'Yes' });

      expect(saved.status).toBe(200);
      expect((await storedSession(store))?.votes).toMatchObject([
        { participantId: 'player-2', type: 'No' },
        { participantId: 'player-1', type: 'Yes' },
      ]);
    });
  });
});
