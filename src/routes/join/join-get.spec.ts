import { describe, expect, test } from 'vitest';
import { aPlayer, aProposedDate, aSession } from '../../lib/__test-utils__/builders';
import { createApp } from '../../lib/__test-utils__/create-app';
import { hashPassword } from '../../lib/crypto-utils';
import { seedSession, TOKEN } from './__test-utils__/join-session';
import { handleJoinGet } from './join-get';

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
