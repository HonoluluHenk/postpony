import { join } from 'node:path';
import { createClient } from '@libsql/client';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { buildApp } from './build-app';
import config from './config';
import { aConfirmedSession, aPlayer, aProposedDate, aSession } from './lib/__test-utils__/builders';
import { zurichClockAt } from './lib/__test-utils__/clock';
import { hashPassword } from './lib/crypto-utils';
import { SqliteSessionStore } from './lib/session-store';

const PASSWORD = 'pw';
// One hash for every role: the access guards are not the subject here.
const passwordHash = await hashPassword(PASSWORD);

const ORGANIZER = { organizerPassword: PASSWORD };
const OPPONENT = { opponentCaptainPassword: PASSWORD };
const PLAYER = { token: PASSWORD, playerId: 'player-1' };
const DATE = { proposedDateId: 'proposed-date-1' };

const IDENTITY = { championship: 'MTTV 26/27', group: '219397', teamtable: '1732195' };

interface Mutation {
  readonly method: 'POST' | 'GET';
  /** The path as the router registers it. */
  readonly path: string;
  readonly query?: Record<string, string>;
  readonly form?: Record<string, string>;
  /** What the stored Postponement needs, beyond the Voting one, for the request to change it. */
  readonly given?: Parameters<typeof aSession>[0];
}

/** One request per route that writes, each changing the stored Postponement. */
const MUTATIONS: readonly Mutation[] = [
  {
    method: 'POST',
    path: '/create/scrape/match',
    form: {
      date: '29.08.2026',
      time: '16:00',
      homeTeam: 'Thun',
      guestTeam: 'Ostermundigen',
      teamName: 'Thun',
    },
  },
  { method: 'POST', path: '/edit/:id/players', query: ORGANIZER, form: { playerName: 'Zoe' } },
  {
    method: 'POST',
    path: '/edit/:id/proposed-dates',
    query: ORGANIZER,
    form: { proposedDateTime: '09/01/2026 08:00 pm' },
  },
  {
    method: 'POST',
    path: '/edit/:id/proposed-date-visibility',
    query: { ...ORGANIZER, ...DATE, votable: 'false' },
  },
  {
    method: 'POST',
    path: '/edit/:id/proposed-date-confirm',
    query: { ...ORGANIZER, ...DATE },
    given: { proposedDates: [aProposedDate({ accepted: true })] },
  },
  { method: 'POST', path: '/edit/:id/proposed-date-delete', query: { ...ORGANIZER, ...DATE } },
  { method: 'POST', path: '/edit/:id/refresh-clashes', query: ORGANIZER },
  { method: 'POST', path: '/edit/:id/reopen', query: ORGANIZER, given: aConfirmedSession() },
  { method: 'POST', path: '/opponent/:id/players', query: OPPONENT, form: { playerName: 'Zoe' } },
  {
    method: 'POST',
    path: '/opponent/:id/votable',
    query: { ...OPPONENT, ...DATE, opponentVotable: 'false' },
  },
  {
    method: 'POST',
    path: '/opponent/:id/accepted',
    query: { ...OPPONENT, ...DATE, accepted: 'true' },
  },
  { method: 'POST', path: '/opponent/:id/refresh-clashes', query: OPPONENT },
  {
    method: 'POST',
    path: '/join/:id/:team/register',
    query: PLAYER,
    form: { newPlayerName: 'Zoe' },
  },
  {
    method: 'POST',
    path: '/join/:id/:team/vote',
    query: PLAYER,
    form: { 'vote-proposed-date-1': 'Yes' },
  },
  // The one GET that writes, a one-click vote link. GET routes are not enumerated below, so
  // another GET that writes must be listed here by hand.
  {
    method: 'GET',
    path: '/join/:id/:team/vote',
    query: { ...PLAYER, 'vote-proposed-date-1': 'Yes' },
  },
];

function routeOf({ method, path }: { method: string; path: string }): string {
  return `${method} ${path}`;
}

// A request commits all of its changes or none only when it sends them in one write batch
// (ADR-0033). The import of an old blob on a first read and the schema steps of a cold start
// write outside the handlers and are not counted here.
describe('one write batch per request', () => {
  // The create and re-check routes scrape click-tt.ch: serve its pages from the fixtures.
  beforeEach(() => {
    config.set('click-tt-fixtures-dir', join(__dirname, 'lib/__fixtures__'));
  });

  afterEach(() => {
    config.set('click-tt-fixtures-dir', '');
    vi.restoreAllMocks();
  });

  test.each(MUTATIONS)('$method $path', async ({ method, path, query, form, given }) => {
    const client = createClient({ url: ':memory:' });
    const store = new SqliteSessionStore(client);
    await store.create(
      aSession({
        status: 'Voting',
        players: [aPlayer()],
        proposedDates: [aProposedDate()],
        homeTeamIdentity: IDENTITY,
        guestTeamIdentity: IDENTITY,
        ...given,
        organizerCaptainPasswordHash: passwordHash,
        opponentCaptainPasswordHash: passwordHash,
        homePlayerPasswordHash: passwordHash,
        awayPlayerPasswordHash: passwordHash,
      }),
    );
    const app = buildApp(store, { clockFor: () => zurichClockAt('2026-08-25T08:00') });
    const batch = vi.spyOn(client, 'batch');
    const outsideBatch = [
      vi.spyOn(client, 'execute'),
      vi.spyOn(client, 'executeMultiple'),
      vi.spyOn(client, 'migrate'),
      vi.spyOn(client, 'transaction'),
    ];

    const url = path.replace(':id', 'test-session').replace(':team', 'home');
    const response = await app.request(`${url}?${new URLSearchParams(query).toString()}`, {
      method,
      headers: { 'Accept-Language': 'en-US' },
      ...(form === undefined ? {} : { body: new URLSearchParams(form) }),
    });

    expect(response.status).toBeLessThan(400);
    expect(batch.mock.calls.filter(([, mode]) => mode !== 'read')).toHaveLength(1);
    for (const call of outsideBatch) {
      expect(call).not.toHaveBeenCalled();
    }
  });

  test('lists every route that is not a GET', () => {
    const registered = buildApp(new SqliteSessionStore(':memory:'))
      .routes.filter(({ method }) => method !== 'GET' && method !== 'ALL')
      .map(routeOf);

    expect(new Set(registered)).toEqual(
      new Set(MUTATIONS.filter(({ method }) => method !== 'GET').map(routeOf)),
    );
  });
});
