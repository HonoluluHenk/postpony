import { describe, expect, test, vi } from 'vitest';
import { buildApp } from '../../build-app';
import { aPlayer, aProposedDate, aSession } from '../../lib/__test-utils__/builders';
import { hashPassword } from '../../lib/crypto-utils';
import type { Postponement } from '../../lib/models';
import { SqliteSessionStore } from '../../lib/session-store';
import { seedSession, TOKEN } from './__test-utils__/join-session';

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
