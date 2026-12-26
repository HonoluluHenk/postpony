import { describe, expect, test, vi } from 'vitest';
import { aPlayer, aProposedDate, aVote } from '../../lib/__test-utils__/builders';
import { createApp } from '../../lib/__test-utils__/create-app';
import {
  expectForbidden,
  expectOkAndAnnounced,
  OPPONENT_CONFIRMED_MESSAGE,
  opponentApp,
  seedSession,
} from './__test-utils__/opponent-app';
import { handleOpponentGet } from './opponent-get';
import { handleOpponentPlayersPost } from './players-post';

describe('handleOpponentPlayersPost', () => {
  test('adds a player to the opponent team, not the organizer team', async () => {
    const session = seedSession();
    const app = opponentApp({ params: { id: session.id }, body: { playerName: 'Alice' } });
    await app.store.create(session);

    await expectOkAndAnnounced(await handleOpponentPlayersPost(app), 'Player added');

    const stored = (await app.store.get(session.id))?.session;
    expect(stored?.players).toMatchObject([{ name: 'Alice', teamId: 'away' }]);
  });

  test('removes a player and cascade-deletes their votes', async () => {
    const session = seedSession({
      players: [
        aPlayer({ id: 'op', name: 'Organizer Player', teamId: 'home' }),
        aPlayer({ id: 'ap', name: 'Alice', teamId: 'away' }),
      ],
      proposedDates: [aProposedDate({ id: 'pd-1' })],
      votes: [
        aVote({ id: 'v1', proposedDateId: 'pd-1', participantId: 'op', type: 'Yes' }),
        aVote({ id: 'v2', proposedDateId: 'pd-1', participantId: 'ap', type: 'No' }),
      ],
    });
    const app = opponentApp({ params: { id: session.id }, body: { playerId: 'ap' } });
    await app.store.create(session);

    await expectOkAndAnnounced(await handleOpponentPlayersPost(app), 'Player removed');

    const stored = (await app.store.get(session.id))?.session;
    expect(stored?.players).toMatchObject([{ id: 'op', name: 'Organizer Player', teamId: 'home' }]);
    expect(stored?.votes).toMatchObject([{ id: 'v1', participantId: 'op' }]);
  });

  test('is a no-op when asked to remove an organizer-team player', async () => {
    const session = seedSession({
      players: [
        aPlayer({ id: 'op', name: 'Organizer Player', teamId: 'home' }),
        aPlayer({ id: 'ap', name: 'Alice', teamId: 'away' }),
      ],
    });
    const app = opponentApp({ params: { id: session.id }, body: { playerId: 'op' } });
    await app.store.create(session);
    const saveSpy = vi.spyOn(app.store, 'save');

    const response = await handleOpponentPlayersPost(app);

    const stored = (await app.store.get(session.id))?.session;
    expect(stored?.players).toHaveLength(2);
    expect(response.status).toBe(200);
    expect(saveSpy).not.toHaveBeenCalled();
  });

  test('is a no-op when asked to remove an unknown player', async () => {
    const session = seedSession({
      players: [aPlayer({ id: 'ap', name: 'Alice', teamId: 'away' })],
    });
    const app = opponentApp({ params: { id: session.id }, body: { playerId: 'ghost' } });
    await app.store.create(session);

    await handleOpponentPlayersPost(app);

    const stored = (await app.store.get(session.id))?.session;
    expect(stored?.players).toHaveLength(1);
  });

  test('answers a plain request without a name with the full page and the error', async () => {
    const session = seedSession();
    const app = opponentApp({ params: { id: session.id }, body: { playerName: ' ' } });
    await app.store.create(session);

    const response = await handleOpponentPlayersPost(app);
    const html = await response.text();

    expect((await app.store.get(session.id))?.session.players).toHaveLength(0);
    expect(response.status).toBe(400);
    expect(html).toContain('<html');
    expect(html).toContain('role="alert">Player name is required</span>');
  });

  test('words the missing-name error in the UI language', async () => {
    const session = seedSession();
    const app = opponentApp({
      params: { id: session.id },
      body: { playerName: ' ' },
      headers: { 'HX-Request': 'true' },
      locale: 'de-CH',
    });
    await app.store.create(session);

    expect(await (await handleOpponentPlayersPost(app)).text()).toContain('Spielername fehlt');
  });

  test('renders the inline error when partial', async () => {
    const session = seedSession();
    const app = opponentApp({
      params: { id: session.id },
      body: {},
      headers: { 'HX-Request': 'true' },
    });
    await app.store.create(session);

    const response = await handleOpponentPlayersPost(app);
    const body = await response.text();

    expect(response.status).toBe(400);
    expect(body).toContain('role="alert"');
    expect(body).toContain('aria-invalid="true"');
  });

  test('refuses a name already on the team in another letter case, at the field', async () => {
    const session = seedSession({ players: [aPlayer({ name: 'Luca Rossi', teamId: 'away' })] });
    const app = opponentApp({
      params: { id: session.id },
      body: { playerName: 'LUCA ROSSI' },
      headers: { 'HX-Request': 'true' },
    });
    await app.store.create(session);

    const response = await handleOpponentPlayersPost(app);
    const html = await response.text();

    expect(response.status).toBe(400);
    expect((await app.store.get(session.id))?.session.players).toEqual(session.players);
    expect(html).toMatch(
      /<input [^>]*id="playerName"[^>]* value="LUCA ROSSI"[^>]* aria-invalid="true" aria-describedby="playerName-error"/,
    );
    expect(html).toContain(
      '<span id="playerName-error" class="error" role="alert">Player name is already on this team</span>',
    );
  });

  test("adds a name that only the Organizer's team holds", async () => {
    const session = seedSession({ players: [aPlayer({ name: 'Anna Meier', teamId: 'home' })] });
    const app = opponentApp({ params: { id: session.id }, body: { playerName: 'Anna Meier' } });
    await app.store.create(session);

    await handleOpponentPlayersPost(app);

    expect((await app.store.get(session.id))?.session.players).toMatchObject([
      { name: 'Anna Meier', teamId: 'home' },
      { name: 'Anna Meier', teamId: 'away' },
    ]);
  });

  test('a new Player takes their place in the alphabet, in the update and after a reload', async () => {
    const session = seedSession({
      players: [
        aPlayer({ id: 'p1', name: 'Carla', teamId: 'away' }),
        aPlayer({ id: 'p2', name: 'Anna', teamId: 'away' }),
      ],
    });
    const app = opponentApp({
      params: { id: session.id },
      body: { playerName: 'Bruno' },
      headers: { 'HX-Request': 'true' },
    });
    await app.store.create(session);

    const partial = await (await handleOpponentPlayersPost(app)).text();
    const reload = opponentApp({ params: { id: session.id }, store: app.store });
    const fullPage = await (await handleOpponentGet(reload)).text();

    for (const html of [partial, fullPage]) {
      const names = [...html.matchAll(/<div class="max">([^<]+)<\/div>/g)].map((m) => m[1]);
      expect(names).toEqual(['Anna', 'Bruno', 'Carla']);
    }
  });

  // The roster form is not rendered in Confirmed, so a 400 would show no message in a stale tab.
  test.each([
    ['en-US', OPPONENT_CONFIRMED_MESSAGE],
    ['de-CH', 'Die Verschiebung ist bestätigt: Du kannst Termine oder Spieler nicht mehr ändern.'],
  ] as const)(
    'names the lock, not the taken name, while Confirmed (%s)',
    async (locale, message) => {
      const session = seedSession({
        status: 'Confirmed',
        players: [aPlayer({ name: 'Luca Rossi', teamId: 'away' })],
      });
      const app = opponentApp({
        params: { id: session.id },
        body: { playerName: 'Luca Rossi' },
        headers: { 'HX-Request': 'true' },
        locale,
      });
      await app.store.create(session);

      await expect(handleOpponentPlayersPost(app)).rejects.toMatchObject({
        status: 409,
        message,
      });
    },
  );

  // Shares the Organizer's `addPlayer`, so it is locked the same way (ticket 15).
  test('rejects adding a player while Confirmed', async () => {
    const session = seedSession({ status: 'Confirmed' });
    const app = opponentApp({
      params: { id: session.id },
      body: { playerName: 'Alice' },
      headers: { 'HX-Request': 'true' },
    });
    await app.store.create(session);
    const saveSpy = vi.spyOn(app.store, 'save');

    await expect(handleOpponentPlayersPost(app)).rejects.toMatchObject({
      status: 409,
      message: OPPONENT_CONFIRMED_MESSAGE,
    });
    expect(saveSpy).not.toHaveBeenCalled();
  });

  // User decision (ticket 18): removing is locked in Confirmed too.
  test('rejects removing a player while Confirmed', async () => {
    const session = seedSession({
      status: 'Confirmed',
      players: [aPlayer({ id: 'ap', name: 'Alice', teamId: 'away' })],
    });
    const app = opponentApp({
      params: { id: session.id },
      body: { playerId: 'ap' },
      headers: { 'HX-Request': 'true' },
    });
    await app.store.create(session);
    const saveSpy = vi.spyOn(app.store, 'save');

    await expect(handleOpponentPlayersPost(app)).rejects.toMatchObject({
      status: 409,
      message: OPPONENT_CONFIRMED_MESSAGE,
    });
    expect(saveSpy).not.toHaveBeenCalled();
  });

  test('rejects a wrong opponent-captain password', async () => {
    const session = seedSession();
    const app = createApp({ params: { id: session.id }, body: { playerName: 'Alice' } });
    await app.store.create(session);

    await expectForbidden(handleOpponentPlayersPost(app));
  });
});
