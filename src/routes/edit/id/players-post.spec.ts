import { describe, expect, test } from 'vitest';
import { aPlayer } from '../../../lib/__test-utils__/builders';
import { editApp, expectConfirmedChangeRejected, seedSession } from './__test-utils__/edit-app';
import { handleEditPlayersPost } from './players-post';

describe('handleEditPlayersPost', () => {
  test('adds a player to a session that has none', async () => {
    const session = seedSession();
    const app = editApp({ params: { id: session.id }, body: { playerName: 'Alice' } });
    await app.store.create(session);

    await handleEditPlayersPost(app);

    const stored = (await app.store.get(session.id))?.session;
    expect(stored?.players).toHaveLength(1);
    expect(stored?.players[0]?.name).toBe('Alice');
    expect(stored?.players[0]?.teamId).toBe('home');
  });

  test('appends to the existing players', async () => {
    const session = seedSession({ players: [aPlayer()] });
    const app = editApp({ params: { id: session.id }, body: { playerName: 'Bob' } });
    await app.store.create(session);

    await handleEditPlayersPost(app);

    const stored = (await app.store.get(session.id))?.session;
    expect(stored?.players.map((p) => p.name)).toEqual(['Test Player', 'Bob']);
    expect(stored?.players[1]?.name).toBe('Bob');
  });

  test('answers a plain request without a name with the full page and the error', async () => {
    const session = seedSession({ status: 'Voting' });
    const app = editApp({ params: { id: session.id }, body: { playerName: ' ' } });
    await app.store.create(session);

    const response = await handleEditPlayersPost(app);
    const html = await response.text();

    expect((await app.store.get(session.id))?.session.players).toHaveLength(0);
    expect(response.status).toBe(400);
    expect(html).toContain('<html');
    expect(html).toContain('role="alert">Player name is required</span>');
  });

  test('rejects adding a player while Confirmed', async () => {
    await expectConfirmedChangeRejected(handleEditPlayersPost, {
      body: { playerName: 'Alice', teamId: 'away' },
    });
  });

  // The roster form is not rendered in Confirmed, so a 400 would show no message in a stale tab.
  test.each([
    ['en-US', 'Reopen the postponement to change proposed dates or players.'],
    ['de-CH', 'Öffne die Verschiebung wieder, bevor du Termine oder Spieler änderst.'],
  ] as const)(
    'names the lock, not the taken name, while Confirmed (%s)',
    async (locale, message) => {
      await expectConfirmedChangeRejected(
        handleEditPlayersPost,
        { body: { playerName: 'anna meier' }, locale },
        { players: [aPlayer({ name: 'Anna Meier' })], message },
      );
    },
  );

  test("adds a name that only the other team's roster holds", async () => {
    const session = seedSession({ players: [aPlayer({ name: 'Anna Meier', teamId: 'home' })] });
    const app = editApp({
      params: { id: session.id },
      body: { playerName: 'Anna Meier', teamId: 'away' },
    });
    await app.store.create(session);

    await handleEditPlayersPost(app);

    expect((await app.store.get(session.id))?.session.players).toMatchObject([
      { name: 'Anna Meier', teamId: 'home' },
      { name: 'Anna Meier', teamId: 'away' },
    ]);
  });

  test('answers a plain request with a taken name with the full page and the error', async () => {
    const session = seedSession({
      status: 'Voting',
      players: [aPlayer({ name: 'Anna Meier' })],
    });
    const app = editApp({ params: { id: session.id }, body: { playerName: 'Anna Meier' } });
    await app.store.create(session);

    const response = await handleEditPlayersPost(app);
    const html = await response.text();

    expect(response.status).toBe(400);
    expect(html).toContain('<html');
    expect(html).toContain('role="alert">Player name is already on this team</span>');
    expect((await app.store.get(session.id))?.session.players).toEqual(session.players);
  });
});
