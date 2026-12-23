import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { App } from '../../app';
import { aPlayer, aProposedDate, aSession, aVote } from '../../lib/__test-utils__/builders';
import { zurichClockAt } from '../../lib/__test-utils__/clock';
import { createApp, type MockOptions } from '../../lib/__test-utils__/create-app';
import { fetchClubMeetings, fetchMatches } from '../../lib/click-tt-scraper';
import { hashPassword } from '../../lib/crypto-utils';
import { AppError, ClickTTError } from '../../lib/errors';
import type { Postponement } from '../../lib/models';
import { handleOpponentAcceptedPost } from './accepted-post';
import { handleOpponentGet } from './opponent-get';
import { handleOpponentPlayersPost } from './players-post';
import { handleOpponentRefreshPost } from './refresh-clashes-post';
import { handleOpponentVotablePost } from './votable-post';

vi.mock('../../lib/click-tt-scraper', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../lib/click-tt-scraper')>();
  return {
    ...actual,
    fetchMatches: vi.fn(),
    fetchClubMeetings: vi.fn(),
  };
});

const mockFetchMatches = vi.mocked(fetchMatches);
const mockFetchClubMeetings = vi.mocked(fetchClubMeetings);

const OPPONENT_PASSWORD = 'opponent-captain-pw';
// ponytail: one precomputed hash shared by every seeded session, so the
// opponent-captain guard can be satisfied without a PBKDF2 derivation per test.
const opponentPasswordHash = await hashPassword(OPPONENT_PASSWORD);

function seedSession(overrides: Parameters<typeof aSession>[0] = {}): Postponement {
  return aSession({ opponentCaptainPasswordHash: opponentPasswordHash, ...overrides });
}

function opponentApp(options: MockOptions = {}): App {
  return createApp({
    ...options,
    queries: { ...options.queries, opponentCaptainPassword: OPPONENT_PASSWORD },
  });
}

const OPPONENT_CONFIRMED_MESSAGE =
  'The postponement is confirmed: you can no longer change proposed dates or players.';

// A stale tab or a hand-made request must not change a Confirmed Postponement (user decision: toggles too).
async function expectOpponentConfirmedRejected(
  handler: (app: App) => Promise<Response>,
  queries: Record<string, string>,
): Promise<void> {
  const session = seedSession({
    status: 'Confirmed',
    confirmedProposedDateId: 'pd-1',
    proposedDates: [
      aProposedDate({ id: 'pd-1', votable: true, opponentVotable: true, accepted: true }),
    ],
  });
  const app = opponentApp({
    params: { id: session.id },
    queries,
    headers: { 'HX-Request': 'true' },
  });
  await app.store.create(session);
  const saveSpy = vi.spyOn(app.store, 'save');

  await expect(handler(app)).rejects.toMatchObject({
    status: 409,
    message: OPPONENT_CONFIRMED_MESSAGE,
  });
  expect(saveSpy).not.toHaveBeenCalled();
}

async function expectForbidden(promise: Promise<Response>): Promise<void> {
  const error = await promise.catch((e: unknown) => e);
  expect(error).toBeInstanceOf(AppError);
  expect((error as AppError).status).toBe(403);
  expect((error as AppError).message).toBe('Invalid opponent captain password.');
}

describe('opponent handlers', () => {
  describe('handleOpponentGet', () => {
    test('throws when the session does not exist', async () => {
      const app = opponentApp({ params: { id: 'missing' } });

      await expect(handleOpponentGet(app)).rejects.toThrow('Session not found');
    });

    test('rejects a bare URL without the opponent-captain password', async () => {
      const session = seedSession();
      const app = createApp({ params: { id: session.id } });
      await app.store.create(session);

      await expectForbidden(handleOpponentGet(app));
    });

    test('rejects a wrong opponent-captain password', async () => {
      const session = seedSession();
      const app = createApp({
        params: { id: session.id },
        queries: { opponentCaptainPassword: 'wrong' },
      });
      await app.store.create(session);

      await expectForbidden(handleOpponentGet(app));
    });

    test('renders only the opponent team roster and tally, never the organizer side', async () => {
      const session = seedSession({
        homeTeam: 'Organizer Squad',
        guestTeam: 'Opponent Squad',
        players: [
          aPlayer({ id: 'op', name: 'Organizer Player', teamId: 'home' }),
          aPlayer({ id: 'ap', name: 'Opponent Player', teamId: 'away' }),
        ],
        proposedDates: [aProposedDate({ id: 'pd-1', votable: true })],
        votes: [
          aVote({ id: 'v1', proposedDateId: 'pd-1', participantId: 'op', type: 'Yes' }),
          aVote({ id: 'v2', proposedDateId: 'pd-1', participantId: 'ap', type: 'No' }),
        ],
      });
      const app = opponentApp({ params: { id: session.id } });
      await app.store.create(session);

      const response = await handleOpponentGet(app);
      const body = await response.text();

      expect(response.status).toBe(200);
      expect(body).toContain('Opponent Squad');
      expect(body).toContain('Opponent Player');
      expect(body).toContain('Votes team Opponent Squad: 0 (0/0/1)');
      expect(body).not.toContain('Organizer Squad');
      expect(body).not.toContain('Organizer Player');
    });

    test('has no propose, votable-toggle, or confirm affordance', async () => {
      const session = seedSession({
        proposedDates: [aProposedDate({ id: 'pd-1', votable: true })],
      });
      const app = opponentApp({ params: { id: session.id } });
      await app.store.create(session);

      const body = await (await handleOpponentGet(app)).text();

      expect(body).not.toContain('Confirm date');
      expect(body).not.toContain('Add proposed date');
      expect(body).not.toContain('Allow voting');
    });
  });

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

  // Ticket 19: a partial swap after the Organizer confirmed or reopened must not leave a stale head.
  describe('partial page head', () => {
    function headSession(overrides: Parameters<typeof aSession>[0]): Postponement {
      return seedSession({
        organizerTeam: 'home',
        homeTeam: 'Home Team',
        guestTeam: 'Guest Team',
        proposedDates: [
          aProposedDate({
            id: 'pd-1',
            dateTimeRange: { start: '2026-09-01T20:00', end: '2026-09-01T22:00' },
          }),
        ],
        ...overrides,
      });
    }

    async function partialHtml(session: Postponement): Promise<string> {
      const app = opponentApp({ params: { id: session.id }, headers: { 'HX-Request': 'true' } });
      await app.store.create(session);
      return (await handleOpponentGet(app)).text();
    }

    test('swaps in the confirmed date as the h1 and empties the header title when Confirmed', async () => {
      const html = await partialHtml(
        headSession({ status: 'Confirmed', confirmedProposedDateId: 'pd-1' }),
      );

      expect(html).toContain('<span id="site-title" hidden="" hx-swap-oob="true"></span>');
      expect(html).toContain(
        '<header id="opponent-head" class="edit-head opponent-head" hx-swap-oob="true"><h1>Tu September 1 8:00 PM 2026</h1>',
      );
      // Ticket 30: the status travels with the head's meta line; the stale tab's status card goes with the view.
      expect(html).toMatch(
        /<span>Status: Confirmed<\/span>[\s\S]*<p>Export the date to your calendar\.<\/p><\/div><\/div><\/header>/,
      );
      expect(html.match(/id="status-chip"/g)).toHaveLength(1);
    });

    test('swaps the team name back into the header title while voting', async () => {
      const html = await partialHtml(headSession({ status: 'Voting' }));

      expect(html).toContain(
        '<h1 id="site-title" class="site-header__title" hx-swap-oob="true">Guest Team</h1>',
      );
      expect(html).toContain('<span id="opponent-head" hidden="" hx-swap-oob="true"></span>');
      expect(html).toContain(
        '<li>Switch off &#39;Votable&#39; for dates that don&#39;t work.</li>',
      );
      expect(html.match(/id="status-chip"/g)).toHaveLength(1);
    });

    test.each([
      ['2026-12-17T12:00', '<p>Wait until the organizer proposes dates.</p>'],
      ['2026-12-18T12:00', '<span id="status-chip">Status: Draft</span>'],
    ])('Draft on %s, around the end of the Planning Window: shows %s', async (now, status) => {
      const session = headSession({
        status: 'Draft',
        originalMatchDateTime: '2026-11-20T19:30',
        proposedDates: [],
      });
      const app = opponentApp({ params: { id: session.id }, clock: zurichClockAt(now) });
      await app.store.create(session);

      expect(await (await handleOpponentGet(app)).text()).toContain(status);
    });

    // Ticket 27: a tab opened while voting must not keep listing the Voting steps after a confirm.
    test('swaps in the confirmed note for "How it works" when Confirmed', async () => {
      const html = await partialHtml(
        headSession({ status: 'Confirmed', confirmedProposedDateId: 'pd-1' }),
      );

      expect(html).toMatch(
        /<details id="opponent-workflow"[^>]*hx-swap-oob="true"[^>]*><summary>How it works<\/summary><p class="mt-2">The organizer has confirmed a date\./,
      );
    });

    test('swaps the steps back into "How it works" while voting', async () => {
      const html = await partialHtml(headSession({ status: 'Voting' }));

      expect(html).toMatch(
        /<details id="opponent-workflow"[^>]*hx-swap-oob="true"[^>]*><summary>How it works<\/summary><ol/,
      );
    });
  });

  describe('handleOpponentPlayersPost', () => {
    test('adds a player to the opponent team, not the organizer team', async () => {
      const session = seedSession();
      const app = opponentApp({ params: { id: session.id }, body: { playerName: 'Alice' } });
      await app.store.create(session);

      await handleOpponentPlayersPost(app);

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

      await handleOpponentPlayersPost(app);

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.players).toMatchObject([
        { id: 'op', name: 'Organizer Player', teamId: 'home' },
      ]);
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

      await handleOpponentPlayersPost(app);

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.players).toHaveLength(2);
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

    test('redirects without adding when the name is missing', async () => {
      const session = seedSession();
      const app = opponentApp({ params: { id: session.id }, body: {} });
      await app.store.create(session);

      const response = await handleOpponentPlayersPost(app);

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.players).toHaveLength(0);
      expect(response.status).toBe(302);
      expect(response.headers.get('Location') ?? '').toBe(
        `/opponent/${session.id}?opponentCaptainPassword=${OPPONENT_PASSWORD}`,
      );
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
      [
        'de-CH',
        'Die Verschiebung ist bestätigt: Du kannst Termine oder Spieler nicht mehr ändern.',
      ],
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

  describe('handleOpponentVotablePost', () => {
    test('rejects the toggle while Confirmed', async () => {
      await expectOpponentConfirmedRejected(handleOpponentVotablePost, {
        proposedDateId: 'pd-1',
        opponentVotable: 'false',
      });
    });

    test('turns the opponent team votable off', async () => {
      const session = seedSession({
        proposedDates: [aProposedDate({ id: 'pd-1', votable: true, opponentVotable: true })],
      });
      const app = opponentApp({
        params: { id: session.id },
        queries: { proposedDateId: 'pd-1', opponentVotable: 'false' },
      });
      await app.store.create(session);

      await handleOpponentVotablePost(app);

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.proposedDates[0]?.opponentVotable).toBe(false);
    });

    test('turns the opponent team votable back on', async () => {
      const session = seedSession({
        proposedDates: [
          aProposedDate({
            id: 'pd-1',
            votable: true,
            opponentVotable: false,
          }),
        ],
      });
      const app = opponentApp({
        params: { id: session.id },
        queries: { proposedDateId: 'pd-1', opponentVotable: 'true' },
      });
      await app.store.create(session);

      await handleOpponentVotablePost(app);

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.proposedDates[0]?.opponentVotable).toBe(true);
    });

    test('is a no-op on a non-votable date', async () => {
      const session = seedSession({
        proposedDates: [
          aProposedDate({
            id: 'pd-1',
            votable: false,
            opponentVotable: true,
          }),
        ],
      });
      const app = opponentApp({
        params: { id: session.id },
        queries: { proposedDateId: 'pd-1', opponentVotable: 'false' },
      });
      await app.store.create(session);

      await handleOpponentVotablePost(app);

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.proposedDates[0]?.opponentVotable).toBe(true);
    });

    test('is a no-op when the proposedDateId is missing', async () => {
      const session = seedSession({
        proposedDates: [aProposedDate({ id: 'pd-1', votable: true, opponentVotable: true })],
      });
      const app = opponentApp({
        params: { id: session.id },
        queries: { opponentVotable: 'false' },
      });
      await app.store.create(session);

      await handleOpponentVotablePost(app);

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.proposedDates[0]?.opponentVotable).toBe(true);
    });

    test('renders the page instead of redirecting (alwaysRender)', async () => {
      const session = seedSession({
        proposedDates: [aProposedDate({ id: 'pd-1', votable: true })],
      });
      const app = opponentApp({
        params: { id: session.id },
        queries: { proposedDateId: 'pd-1', opponentVotable: 'false' },
      });
      await app.store.create(session);

      const response = await handleOpponentVotablePost(app);

      expect(response.status).toBe(200);
      expect(response.headers.get('location')).toBeNull();
    });

    test('rejects a wrong opponent-captain password', async () => {
      const session = seedSession({ proposedDates: [aProposedDate({ id: 'pd-1' })] });
      const app = createApp({
        params: { id: session.id },
        queries: { proposedDateId: 'pd-1', opponentVotable: 'false' },
      });
      await app.store.create(session);

      await expectForbidden(handleOpponentVotablePost(app));
    });
  });

  describe('handleOpponentAcceptedPost', () => {
    test('rejects the toggle while Confirmed', async () => {
      await expectOpponentConfirmedRejected(handleOpponentAcceptedPost, {
        proposedDateId: 'pd-1',
        accepted: 'false',
      });
    });

    test('marks a date accepted', async () => {
      const session = seedSession({
        proposedDates: [aProposedDate({ id: 'pd-1', votable: true, accepted: false })],
      });
      const app = opponentApp({
        params: { id: session.id },
        queries: { proposedDateId: 'pd-1', accepted: 'true' },
      });
      await app.store.create(session);

      await handleOpponentAcceptedPost(app);

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.proposedDates[0]?.accepted).toBe(true);
    });

    test('un-marks a date accepted', async () => {
      const session = seedSession({
        proposedDates: [aProposedDate({ id: 'pd-1', votable: true, accepted: true })],
      });
      const app = opponentApp({
        params: { id: session.id },
        queries: { proposedDateId: 'pd-1', accepted: 'false' },
      });
      await app.store.create(session);

      await handleOpponentAcceptedPost(app);

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.proposedDates[0]?.accepted).toBe(false);
    });

    test('is a no-op when the proposedDateId is missing', async () => {
      const session = seedSession({
        proposedDates: [aProposedDate({ id: 'pd-1', votable: true, accepted: false })],
      });
      const app = opponentApp({ params: { id: session.id }, queries: { accepted: 'true' } });
      await app.store.create(session);

      await handleOpponentAcceptedPost(app);

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.proposedDates[0]?.accepted).toBe(false);
    });

    test('rejects a wrong opponent-captain password', async () => {
      const session = seedSession({ proposedDates: [aProposedDate({ id: 'pd-1' })] });
      const app = createApp({
        params: { id: session.id },
        queries: { proposedDateId: 'pd-1', accepted: 'true' },
      });
      await app.store.create(session);

      await expectForbidden(handleOpponentAcceptedPost(app));
    });
  });

  describe('handleOpponentRefreshPost', () => {
    const identities = {
      home: { championship: 'MTTV 26/27', group: '219397', teamtable: '1732195' },
      away: { championship: 'MTTV 26/27', group: '219397', teamtable: '1732193' },
    };

    beforeEach(() => {
      mockFetchMatches.mockReset();
      mockFetchClubMeetings.mockReset();
    });

    function checkedSession(): Postponement {
      return seedSession({
        homeTeam: 'Home Team',
        guestTeam: 'Guest Team',
        homeTeamIdentity: identities.home,
        guestTeamIdentity: identities.away,
        proposedDates: [
          aProposedDate({
            id: 'pd-1',
            clashes: {
              home: [{ opponent: 'Old Home Opp', start: '2025-09-01T08:00' }],
              away: [{ opponent: 'Old Away Opp', start: '2025-09-01T08:00' }],
            },
          }),
        ],
      });
    }

    test('rejects a wrong opponent-captain password', async () => {
      const session = checkedSession();
      const app = createApp({
        params: { id: session.id },
        queries: { opponentCaptainPassword: 'wrong' },
      });
      await app.store.create(session);

      await expectForbidden(handleOpponentRefreshPost(app));
    });

    // Ticket 27: a stale Voting tab must not re-check (and so change) a Confirmed Postponement.
    test('rejects the re-check while Confirmed without scraping', async () => {
      await expectOpponentConfirmedRejected(handleOpponentRefreshPost, {});
      expect(mockFetchMatches).not.toHaveBeenCalled();
    });

    test('scrapes only the opponent side, replaces its lines, and preserves the organizer side byte-identical', async () => {
      const session = checkedSession();
      mockFetchMatches.mockResolvedValue([
        {
          day: 'Mo',
          date: '01.09.2025',
          time: '19:00',
          homeTeam: 'Home Team',
          guestTeam: 'Guest Team',
        },
      ]);
      const app = opponentApp({ params: { id: session.id }, headers: { 'HX-Request': 'true' } });
      await app.store.create(session);
      const saveSpy = vi.spyOn(app.store, 'save');

      const response = await handleOpponentRefreshPost(app);
      const html = await response.text();

      expect(mockFetchMatches).toHaveBeenCalledTimes(1);
      expect(mockFetchMatches).toHaveBeenCalledWith('MTTV 26/27', '219397', '1732193');
      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.proposedDates[0]?.clashes?.home).toEqual([
        { opponent: 'Old Home Opp', start: '2025-09-01T08:00' },
      ]);
      expect(stored?.proposedDates[0]?.clashes?.away).toEqual([
        { opponent: 'Home Team', start: '2025-09-01T19:00' },
      ]);
      expect(saveSpy).toHaveBeenCalledTimes(1);
      // The opponent partial re-renders with the fresh own-side line, the kept other side and the
      // reused success announcement, without a failure notice.
      expect(response.status).toBe(200);
      expect(html).toContain('id="opponent-view"');
      expect(html).toContain('8:00 AM vs Old Home Opp');
      expect(html).toContain('7:00 PM vs Home Team');
      expect(html).not.toContain('Old Away Opp');
      expect(html).not.toContain('showing the previous results');
      expect(html).toContain(
        '<p id="clipboard-status" class="visually-hidden" role="status" hx-swap-oob="true">Schedule check refreshed</p>',
      );
    });

    test("a first check leaves the Organizer's team not checked, never clear", async () => {
      const session = seedSession({
        homeTeam: 'Home Team',
        guestTeam: 'Guest Team',
        homeTeamIdentity: identities.home,
        guestTeamIdentity: identities.away,
        proposedDates: [aProposedDate({ id: 'pd-1' })],
      });
      mockFetchMatches.mockResolvedValue([]);
      const app = opponentApp({ params: { id: session.id }, headers: { 'HX-Request': 'true' } });
      await app.store.create(session);

      const html = await (await handleOpponentRefreshPost(app)).text();

      expect((await app.store.get(session.id))?.session.proposedDates[0]?.clashes).toStrictEqual({
        away: [],
      });
      expect(html).toContain('<span>Schedule not checked</span>');
      expect(html).toContain('<p>Home Team</p><p>Not checked</p>');
      expect(html).toContain('<p>Guest Team</p><p>No other matches</p>');
    });

    test('never flips the symmetric votable switch', async () => {
      const session = seedSession({
        homeTeam: 'Home Team',
        guestTeam: 'Guest Team',
        homeTeamIdentity: identities.home,
        guestTeamIdentity: identities.away,
        proposedDates: [
          aProposedDate({ id: 'pd-open', votable: true, clashes: { home: [], away: [] } }),
          aProposedDate({ id: 'pd-closed', votable: false, clashes: { home: [], away: [] } }),
        ],
      });
      mockFetchMatches.mockResolvedValue([
        {
          day: 'Mo',
          date: '01.09.2025',
          time: '19:00',
          homeTeam: 'Home Team',
          guestTeam: 'Guest Team',
        },
      ]);
      const app = opponentApp({ params: { id: session.id }, headers: { 'HX-Request': 'true' } });
      await app.store.create(session);

      await handleOpponentRefreshPost(app);

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.proposedDates).toMatchObject([
        { id: 'pd-open', votable: true },
        { id: 'pd-closed', votable: false },
      ]);
    });

    test('a failed refresh keeps the previous snapshot and renders the warning without a write', async () => {
      const session = checkedSession();
      mockFetchMatches.mockRejectedValue(new ClickTTError('click-tt is down'));
      const app = opponentApp({ params: { id: session.id }, headers: { 'HX-Request': 'true' } });
      await app.store.create(session);
      const saveSpy = vi.spyOn(app.store, 'save');

      const html = await (await handleOpponentRefreshPost(app)).text();

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.proposedDates[0]?.clashes).toEqual({
        home: [{ opponent: 'Old Home Opp', start: '2025-09-01T08:00' }],
        away: [{ opponent: 'Old Away Opp', start: '2025-09-01T08:00' }],
      });
      // The command seam only writes a changed session; keeping the stale
      // snapshot is a no-op.
      expect(saveSpy).not.toHaveBeenCalled();
      expect(stored?.checkTimes).toEqual({});
      // The stale snapshot still renders, with the reused failure notice and
      // no success announcement.
      expect(html).toContain('8:00 AM vs Old Away Opp');
      expect(html).toContain('showing the previous results');
      expect(html).not.toContain('Schedule check refreshed');
    });

    test('first check fails: no snapshot existed, so an alert says only that the check failed', async () => {
      const session = seedSession({
        homeTeam: 'Home Team',
        guestTeam: 'Guest Team',
        homeTeamIdentity: identities.home,
        guestTeamIdentity: identities.away,
        proposedDates: [aProposedDate({ id: 'pd-1' })],
      });
      mockFetchMatches.mockRejectedValue(new ClickTTError('click-tt is down'));
      const app = opponentApp({ params: { id: session.id }, headers: { 'HX-Request': 'true' } });
      await app.store.create(session);

      const html = await (await handleOpponentRefreshPost(app)).text();

      expect(html).toContain(
        'role="alert">Schedule check failed. Try again with &quot;Refresh schedule check&quot;.</p>',
      );
      expect(html).not.toContain('showing the previous results');
      expect(html).not.toContain('Schedule check refreshed');
      expect(html).toContain('<span>Schedule not checked</span>');
    });

    test('without an opponent-side identity nothing is fetched and the session is untouched', async () => {
      const session = checkedSession();
      delete session.guestTeamIdentity;
      const app = opponentApp({ params: { id: session.id }, headers: { 'HX-Request': 'true' } });
      await app.store.create(session);
      const saveSpy = vi.spyOn(app.store, 'save');

      const html = await (await handleOpponentRefreshPost(app)).text();

      expect(mockFetchMatches).not.toHaveBeenCalled();
      expect(saveSpy).not.toHaveBeenCalled();
      expect(html).toContain('showing the previous results');
    });

    test('on the home side the occupancy snapshot is re-fetched alongside the clashes', async () => {
      const session = seedSession({
        organizerTeam: 'away',
        homeTeam: 'Home Team',
        guestTeam: 'Guest Team',
        clubId: '33282',
        homeTeamIdentity: identities.home,
        guestTeamIdentity: identities.away,
        proposedDates: [
          aProposedDate({
            id: 'pd-1',
            clashes: { home: [], away: [] },
            venueOccupancyLimit: 1,
            venueOccupancy: { count: 0, matches: [] },
          }),
        ],
      });
      mockFetchMatches.mockResolvedValue([]);
      mockFetchClubMeetings.mockResolvedValue([
        {
          day: 'Di',
          date: '01.09.2025',
          time: '19:30',
          homeTeam: 'Ostermundigen',
          guestTeam: 'Köniz II',
          venueNumber: 1,
        },
      ]);
      const app = opponentApp({ params: { id: session.id }, headers: { 'HX-Request': 'true' } });
      await app.store.create(session);

      await handleOpponentRefreshPost(app);

      expect(mockFetchMatches).toHaveBeenCalledTimes(1);
      expect(mockFetchMatches).toHaveBeenCalledWith('MTTV 26/27', '219397', '1732195');
      expect(mockFetchClubMeetings).toHaveBeenCalledTimes(1);
      expect(mockFetchClubMeetings).toHaveBeenCalledWith('33282', '01.07.2026', '30.06.2027');
      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.proposedDates[0]?.venueOccupancy).toEqual({
        count: 1,
        matches: [{ homeTeam: 'Ostermundigen', opponent: 'Köniz II', start: '2025-09-01T19:30' }],
      });
      expect(stored?.proposedDates[0]?.votable).toBe(true);
    });

    test('on the home side a failed occupancy fetch preserves the previous occupancy', async () => {
      const earlier = '2026-12-01T10:00:00.000Z';
      const session = seedSession({
        checkTimes: { home: earlier, away: earlier, venueOccupancy: earlier },
        organizerTeam: 'away',
        homeTeam: 'Home Team',
        guestTeam: 'Guest Team',
        clubId: '33282',
        homeTeamIdentity: identities.home,
        guestTeamIdentity: identities.away,
        proposedDates: [
          aProposedDate({
            id: 'pd-1',
            clashes: { home: [], away: [] },
            venueOccupancy: {
              count: 2,
              matches: [{ opponent: 'Old Hall Opp', start: '2025-09-01T19:30' }],
            },
          }),
        ],
      });
      mockFetchMatches.mockResolvedValue([]);
      mockFetchClubMeetings.mockRejectedValue(new ClickTTError('click-tt is down'));
      const app = opponentApp({
        params: { id: session.id },
        headers: { 'HX-Request': 'true' },
        clock: zurichClockAt('2026-12-22T14:05'),
      });
      await app.store.create(session);

      const html = await (await handleOpponentRefreshPost(app)).text();

      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.proposedDates[0]?.venueOccupancy).toEqual({
        count: 2,
        matches: [{ opponent: 'Old Hall Opp', start: '2025-09-01T19:30' }],
      });
      expect(stored?.checkTimes).toEqual({
        home: '2026-12-22T13:05:00.000Z',
        away: earlier,
        venueOccupancy: earlier,
      });
      // The team scrape succeeded, so the refresh still announces success; this page
      // never shows Venue Occupancy, so it does not mention the kept count.
      expect(html).toContain('Schedule check refreshed');
      expect(html).not.toContain('role="alert"');
    });

    test.each([
      ['away', 'home', ['away']],
      ['home', 'away', ['home', 'venueOccupancy']],
    ] as const)(
      "on the %s side a re-check moves only that side's Check Times",
      async (_side, organizerTeam, moved) => {
        const earlier = '2026-12-01T10:00:00.000Z';
        const earlierTimes = { home: earlier, away: earlier, venueOccupancy: earlier };
        const session = seedSession({
          organizerTeam,
          clubId: '33282',
          homeTeamIdentity: identities.home,
          guestTeamIdentity: identities.away,
          checkTimes: earlierTimes,
          proposedDates: [aProposedDate({ id: 'pd-1' })],
        });
        mockFetchMatches.mockResolvedValue([]);
        mockFetchClubMeetings.mockResolvedValue([]);
        const app = opponentApp({
          params: { id: session.id },
          headers: { 'HX-Request': 'true' },
          clock: zurichClockAt('2026-12-22T14:05'),
        });
        await app.store.create(session);

        const html = await (await handleOpponentRefreshPost(app)).text();

        // The partial and a later page load name the own side's new Check Time.
        const lastChecked = 'Last checked: Tu December 22 2:05 PM 2026.</span>';
        expect(html).toContain(lastChecked);
        expect(await (await handleOpponentGet(app)).text()).toContain(lastChecked);
        expect((await app.store.get(session.id))?.session.checkTimes).toEqual({
          ...earlierTimes,
          ...Object.fromEntries(moved.map((source) => [source, '2026-12-22T13:05:00.000Z'])),
        });
      },
    );

    test('on the away side occupancy is left untouched and never fetched', async () => {
      const session = seedSession({
        homeTeam: 'Home Team',
        guestTeam: 'Guest Team',
        clubId: '33282',
        homeTeamIdentity: identities.home,
        guestTeamIdentity: identities.away,
        proposedDates: [
          aProposedDate({
            id: 'pd-1',
            clashes: { home: [], away: [] },
            venueOccupancy: {
              count: 2,
              matches: [{ opponent: 'Old Hall Opp', start: '2025-09-01T19:30' }],
            },
          }),
        ],
      });
      mockFetchMatches.mockResolvedValue([]);
      const app = opponentApp({ params: { id: session.id }, headers: { 'HX-Request': 'true' } });
      await app.store.create(session);

      await handleOpponentRefreshPost(app);

      expect(mockFetchClubMeetings).not.toHaveBeenCalled();
      const stored = (await app.store.get(session.id))?.session;
      expect(stored?.proposedDates[0]?.venueOccupancy).toEqual({
        count: 2,
        matches: [{ opponent: 'Old Hall Opp', start: '2025-09-01T19:30' }],
      });
    });
  });
});
