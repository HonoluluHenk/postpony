import { describe, expect, test } from 'vitest';
import { aPlayer, aProposedDate } from '../../lib/__test-utils__/builders';
import { createApp } from '../../lib/__test-utils__/create-app';
import { seedSession, TOKEN } from './__test-utils__/join-session';
import { handleJoinGet } from './join-get';
import { handleJoinRegisterPost } from './join-register-post';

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
