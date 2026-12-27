import { type Client, createClient, LibsqlBatchError, LibsqlError } from '@libsql/client';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, onTestFinished, test, vi } from 'vitest';
import { aPlayer, aProposedDate, aSession, aVenue, aVote } from './__test-utils__/builders';
import { previousReleaseDatabase } from './__test-utils__/previous-release';
import { logger } from './logger';
import {
  type CheckSource,
  DEFAULT_MATCH_FORMAT,
  type Postponement,
  type ProposedDate,
  type VoteType,
} from './models';
import { PostponementRules, teamRoster } from './postponement';
import { type SessionStore, SqliteSessionStore, type StoredSession } from './session-store';

/** An in-memory store and the client under it, for raw SQL on the same database. */
function memoryStore(): { store: SqliteSessionStore; client: Client } {
  const client = createClient({ url: ':memory:' });
  return { store: new SqliteSessionStore(client), client };
}

function currentSession(id = 'current-1'): Postponement {
  return {
    id,
    clubId: 'test-club',
    name: 'Current Session',
    matchFormat: DEFAULT_MATCH_FORMAT,
    homeTeam: 'Thun',
    guestTeam: 'Bern',
    organizerCaptainPasswordHash: 'h-org-captain',
    opponentCaptainPasswordHash: 'h-opp-captain',
    homePlayerPasswordHash: 'h-home-player',
    awayPlayerPasswordHash: 'h-away-player',
    opponentCaptainPassword: 'opp-captain-pw',
    homePlayerPassword: 'home-player-pw',
    awayPlayerPassword: 'away-player-pw',
    status: 'Voting',
    organizerTeam: 'away',
    reopenCount: 1,
    confirmedProposedDateId: 'pd-1',
    checkTimes: {},
    players: [],
    venues: [],
    proposedDates: [aProposedDate({ id: 'pd-1', sessionId: id })],
    votes: [],
    createdAt: '2025-01-01T00:00:00.000Z',
  };
}

type DeepRequired<T> = T extends readonly (infer U)[]
  ? DeepRequired<U>[]
  : T extends object
    ? { [K in keyof T]-?: DeepRequired<T[K]> }
    : T;

/**
 * A Postponement with every optional field set. The return type is the guard: a field the
 * model gains, at any depth, stops this compiling until the round trip covers it. The lists
 * are deliberately not in the order of their ids.
 */
function fullSession(): DeepRequired<Postponement> {
  return {
    ...currentSession('full-1'),
    homeTeamIdentity: { championship: 'MTTV 26/27', group: '1', teamtable: '11' },
    guestTeamIdentity: { championship: 'MTTV 26/27', group: '1', teamtable: '22' },
    originalMatchDateTime: '2026-09-02T16:00',
    confirmedProposedDateId: 'pd-2',
    checkTimes: {
      home: '2026-12-01T10:00:00.000Z',
      away: '2026-12-02T10:00:00.000Z',
      venueOccupancy: '2026-12-03T10:00:00.000Z',
    },
    players: [
      aPlayer({ id: 'pl-2', name: 'Zoe', teamId: 'home' }),
      aPlayer({ id: 'pl-1', name: 'Ägidius', teamId: 'away' }),
    ],
    venues: [aVenue({ venueNumber: 2 }), aVenue({ venueNumber: 1, shortName: 'Halle 1' })],
    proposedDates: [
      fullDate('pd-2', { votable: true, opponentVotable: false, accepted: true }),
      fullDate('pd-1', { votable: false, opponentVotable: true, accepted: false }),
    ],
    votes: [
      aVote({ id: 'v-2', proposedDateId: 'pd-2', participantId: 'pl-1', type: 'IfNecessary' }),
      aVote({ id: 'v-1', proposedDateId: 'pd-2', participantId: 'pl-2', type: 'No' }),
    ],
  };
}

function fullDate(
  id: string,
  flags: Pick<ProposedDate, 'votable' | 'opponentVotable' | 'accepted'>,
): DeepRequired<ProposedDate> {
  return {
    id,
    sessionId: 'full-1',
    dateTimeRange: { start: '2026-09-10T20:00:00', end: '2026-09-10T22:00:00' },
    proposerId: 'organizer',
    venueNumber: 2,
    venueOccupancyLimit: 3,
    ...flags,
    clashes: { home: [{ opponent: 'Port', start: '2026-09-10T19:00' }], away: [] },
    venueOccupancy: {
      count: 1,
      matches: [{ opponent: 'Port', start: '2026-09-10T19:00', homeTeam: 'Thun II' }],
    },
  };
}

/** The same Postponement with every optional field absent. */
function bareSession(): Postponement {
  const {
    homeTeamIdentity: _home,
    guestTeamIdentity: _guest,
    originalMatchDateTime: _original,
    confirmedProposedDateId: _confirmed,
    ...rest
  } = fullSession();
  return {
    ...rest,
    checkTimes: {},
    proposedDates: rest.proposedDates.map(
      ({
        venueNumber: _venueNumber,
        venueOccupancyLimit: _limit,
        clashes: _clashes,
        venueOccupancy: _occupancy,
        ...date
      }) => date,
    ),
  };
}

async function load(store: SessionStore, id: string): Promise<StoredSession> {
  const stored = await store.get(id);
  if (!stored) {
    throw new Error(`expected ${id} to be readable`);
  }
  return stored;
}

async function columnsOf(client: Client, table: string): Promise<unknown[]> {
  const info = await client.execute(`PRAGMA table_info(${table})`);
  return info.rows.map((row) => row['name']);
}

async function appliedSteps(client: Client): Promise<unknown[]> {
  const { rows } = await client.execute('SELECT step FROM schema_migration ORDER BY step');
  return rows.map((row) => row['step']);
}

describe('SqliteSessionStore migrate()', () => {
  test('drops the old table and what was never moved, and keeps every Postponement in the tables', async () => {
    const moved = fullSession();
    const created = currentSession('created-1');
    const client = await previousReleaseDatabase({
      inTables: [created],
      moved: [moved],
      unmoved: [currentSession('unmoved-1')],
    });
    const store = new SqliteSessionStore(client);

    await store.migrate();

    expect((await load(store, moved.id)).session).toEqual(moved);
    expect((await load(store, created.id)).session).toEqual(created);
    await expect(store.get('unmoved-1')).resolves.toBeUndefined();
    expect(await columnsOf(client, 'sessions')).toEqual([]);
    expect(await appliedSteps(client)).toEqual([1, 2, 3]);
  });

  test.each<[string, string | undefined]>([
    ['a fresh database', undefined],
    [
      'a database from before the schema steps',
      `CREATE TABLE sessions (id TEXT PRIMARY KEY, club_id TEXT NOT NULL,
        version INTEGER NOT NULL DEFAULT 0, schema_version INTEGER NOT NULL DEFAULT 3, data TEXT NOT NULL)`,
    ],
    [
      'a database from before the version columns',
      'CREATE TABLE sessions (id TEXT PRIMARY KEY, club_id TEXT NOT NULL, data TEXT NOT NULL)',
    ],
  ])('leaves %s without the old table', async (_what, oldTable) => {
    const { store, client } = memoryStore();
    if (oldTable !== undefined) {
      await client.execute(oldTable);
      await client.execute("INSERT INTO sessions (id, club_id, data) VALUES ('old-1', 'c', '{}')");
    }

    await store.migrate();

    expect(await columnsOf(client, 'sessions')).toEqual([]);
    expect(await appliedSteps(client)).toEqual([1, 2, 3]);
    await store.create(currentSession());
    expect((await load(store, 'current-1')).session).toEqual(currentSession());
  });

  test('changes nothing on a database that is already current', async () => {
    const { store, client } = memoryStore();
    await store.create(currentSession());
    const migrate = vi.spyOn(client, 'migrate');

    const nextProcess = new SqliteSessionStore(client);
    await nextProcess.migrate();

    expect(migrate).not.toHaveBeenCalled();
    expect(await appliedSteps(client)).toEqual([1, 2, 3]);
    expect((await load(nextProcess, 'current-1')).session).toEqual(currentSession());
  });

  test('takes a step a rival just applied as done and goes on with the next', async () => {
    const { store, client } = memoryStore();
    const migrate = client.migrate.bind(client);
    // Between reading the applied steps and applying step 1, a rival cold start applies it.
    const spy = vi.spyOn(client, 'migrate').mockImplementationOnce(async (statements) => {
      await migrate(statements);
      return migrate(statements);
    });

    await store.migrate();

    await expect(spy.mock.results[0]?.value).rejects.toMatchObject({ statementIndex: 0 });
    expect(await appliedSteps(client)).toEqual([1, 2, 3]);
  });

  test('takes the last step as done when a rival just applied it', async () => {
    const { store, client } = memoryStore();
    const migrate = client.migrate.bind(client);
    vi.spyOn(client, 'migrate')
      .mockImplementationOnce(migrate)
      .mockImplementationOnce(migrate)
      .mockImplementationOnce(async (statements) => {
        await migrate(statements);
        return migrate(statements);
      });

    await store.create(currentSession());

    expect(await appliedSteps(client)).toEqual([1, 2, 3]);
  });

  test('fails on a step that cannot be applied and leaves it unmarked', async () => {
    const { store, client } = memoryStore();
    await client.execute('CREATE TABLE vote (id TEXT)');

    await expect(store.migrate()).rejects.toThrow('table vote already exists');

    expect(await appliedSteps(client)).toEqual([1]);
    expect(await columnsOf(client, 'postponement')).toEqual([]);
  });

  test.each([
    ['a constraint error of a statement after the marker', 1, 'SQLITE_CONSTRAINT'],
    ['another error of the marker', 0, 'SQLITE_BUSY'],
  ])('does not take %s for a lost race', async (_what, statementIndex, code) => {
    const { store, client } = memoryStore();
    vi.spyOn(client, 'migrate').mockRejectedValueOnce(
      new LibsqlBatchError('refused', statementIndex, code),
    );

    await expect(store.migrate()).rejects.toThrow('refused');
  });

  test('runs once for simultaneous first requests', async () => {
    const { store, client } = memoryStore();
    const execute = vi.spyOn(client, 'execute');

    await Promise.all([store.get('a'), store.get('b'), store.migrate()]);

    const creates = execute.mock.calls.filter((call) =>
      JSON.stringify(call).includes('CREATE TABLE'),
    );
    expect(creates).toHaveLength(1);
  });

  test('is tried again by the next request after a failure', async () => {
    const { store, client } = memoryStore();
    vi.spyOn(client, 'execute').mockRejectedValueOnce(new Error('connection lost'));

    await expect(store.get('current-1')).rejects.toThrow('connection lost');

    await store.create(currentSession());
    expect((await load(store, 'current-1')).session).toEqual(currentSession());
  });
});

describe('SqliteSessionStore', () => {
  test('keeps a Postponement in a database file for the next process', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'postpony-'));
    onTestFinished(() => {
      rmSync(dir, { recursive: true });
    });
    const url = `file:${path.join(dir, 'test.db')}`;
    await new SqliteSessionStore(url).create(currentSession());

    const { session } = await load(new SqliteSessionStore(url), 'current-1');

    expect(session).toEqual(currentSession());
  });

  test('creates a Postponement that reads back unchanged', async () => {
    const { store } = memoryStore();

    await store.create(currentSession());

    expect((await load(store, 'current-1')).session).toEqual(currentSession());
  });

  test('refuses to create over an existing id and keeps the stored Postponement', async () => {
    const { store } = memoryStore();
    await store.create(currentSession());

    await expect(
      store.create({ ...currentSession(), name: 'second create' }),
    ).rejects.toMatchObject({ name: 'ConflictError', status: 409 });

    expect((await load(store, 'current-1')).session.name).toBe('Current Session');
  });

  test('rejects a save that lost the race and keeps the rival write', async () => {
    const { store } = memoryStore();
    await store.create(currentSession());
    const rival = await load(store, 'current-1');
    const stale = await load(store, 'current-1');
    await store.save({ ...rival.session, name: 'rival write' }, rival.loaded);

    await expect(
      store.save({ ...stale.session, name: 'stale write' }, stale.loaded),
    ).rejects.toMatchObject({ name: 'ConflictError', status: 409 });

    expect((await load(store, 'current-1')).session.name).toBe('rival write');
  });

  test('saves again after a reload', async () => {
    const { store } = memoryStore();
    await store.create(currentSession());

    for (const name of ['first write', 'second write']) {
      const { session, loaded } = await load(store, 'current-1');
      await store.save({ ...session, name }, loaded);
      expect((await load(store, 'current-1')).session.name).toBe(name);
    }
  });

  test('rejects a save of a Postponement the store does not hold, and does not insert it', async () => {
    const { store: origin } = memoryStore();
    await origin.create(currentSession());
    const { session, loaded } = await load(origin, 'current-1');
    const { store } = memoryStore();

    await expect(store.save({ ...session, name: 'changed' }, loaded)).rejects.toMatchObject({
      name: 'ConflictError',
    });

    await expect(store.get('current-1')).resolves.toBeUndefined();
  });

  test('rejects a stored row that does not have the Postponement shape, naming the session and field', async () => {
    const { store, client } = memoryStore();
    await store.create(currentSession('broken-1'));
    await client.execute(`UPDATE proposed_date SET clashes = '{"home":"not a list"}'`);

    await expect(store.get('broken-1')).rejects.toMatchObject({
      name: 'InternalError',
      message: expect.stringMatching(/broken-1.*proposedDates\.0\.clashes\.home/),
    });
  });

  test('refuses a malformed stored time, naming the field', async () => {
    const { store, client } = memoryStore();
    await store.create(aSession());
    await client.execute("UPDATE postponement SET venue_occupancy_checked_at = 'yesterday'");

    await expect(store.get('test-session')).rejects.toThrow(
      'Session test-session: stored data does not match the Postponement shape at checkTimes.venueOccupancy',
    );
  });

  test('a missing id reads as undefined', async () => {
    const { store } = memoryStore();
    await expect(store.get('missing')).resolves.toBeUndefined();
  });

  test.each([
    ['only the home team', { home: [{ opponent: 'Port', start: '2026-09-01T19:00' }] }],
    ['only the away team', { away: [] }],
  ])('keeps a date checked for %s as it is', async (_case, clashes) => {
    const { store } = memoryStore();
    const session = aSession({ proposedDates: [aProposedDate({ clashes })] });
    await store.create(session);

    const loaded = await store.get(session.id);

    expect(loaded?.session.proposedDates[0]?.clashes).toStrictEqual(clashes);
  });

  test('builds a remote (non-file) client lazily and surfaces a bad URL at first use', async () => {
    const store = new SqliteSessionStore('libsql://db.invalid?unknown=1', 'token');

    await expect(store.get('any')).rejects.toThrow(/URL_PARAM_NOT_SUPPORTED/);
  });

  test('round-trips a Proposed Date venue occupancy limit', async () => {
    const { store } = memoryStore();
    const session = {
      ...currentSession('venue-limit'),
      confirmedProposedDateId: 'pd-limited',
      proposedDates: [
        aProposedDate({
          id: 'pd-limited',
          sessionId: 'venue-limit',
          venueOccupancyLimit: 2,
        }),
      ],
    };

    await store.create(session);

    expect((await store.get(session.id))?.session.proposedDates[0]?.venueOccupancyLimit).toBe(2);
  });
});

describe('Storage round trip', () => {
  test('keeps every field, flag and the order of the lists', async () => {
    const { store } = memoryStore();

    await store.create(fullSession());

    expect((await load(store, 'full-1')).session).toEqual(fullSession());
  });

  test('keeps optional values absent', async () => {
    const { store } = memoryStore();

    await store.create(bareSession());

    expect((await load(store, 'full-1')).session).toStrictEqual(bareSession());
  });

  test('keeps two Postponements with the same child ids apart', async () => {
    const { store } = memoryStore();
    const other = {
      ...currentSession('other-1'),
      proposedDates: [aProposedDate({ id: 'pd-1', sessionId: 'other-1', venueNumber: 7 })],
    };
    await store.create(currentSession());
    await store.create(other);

    expect((await load(store, 'current-1')).session).toEqual(currentSession());
    expect((await load(store, 'other-1')).session).toEqual(other);
  });
});

describe('SqliteSessionStore save()', () => {
  /** A stored `fullSession`, loaded. */
  async function stored(): Promise<{ store: SessionStore; client: Client } & StoredSession> {
    const memory = memoryStore();
    await memory.store.create(fullSession());
    return { ...memory, ...(await load(memory.store, 'full-1')) };
  }

  async function counters(client: Client): Promise<unknown> {
    const { rows } = await client.execute('SELECT version, revision FROM postponement');
    return { ...rows[0] };
  }

  async function rowVersions(client: Client, table: 'proposed_date' | 'vote'): Promise<unknown> {
    const { rows } = await client.execute(`SELECT id, version FROM ${table}`);
    return Object.fromEntries(rows.map((row) => [row['id'], row['version']]));
  }

  type Change = (session: Postponement) => Postponement;

  const CHILD_CHANGES: [string, Change][] = [
    [
      'a new Player',
      (s): Postponement => ({ ...s, players: [...s.players, aPlayer({ id: 'pl-0' })] }),
    ],
    [
      'a renamed Player',
      (s): Postponement => ({
        ...s,
        players: s.players.map((p) => (p.id === 'pl-1' ? { ...p, name: 'X' } : p)),
      }),
    ],
    [
      'a removed Player with their Votes',
      (s): Postponement => ({
        ...s,
        players: s.players.filter((p) => p.id !== 'pl-2'),
        votes: s.votes.filter((v) => v.participantId !== 'pl-2'),
      }),
    ],
    [
      'a removed Player whose name another one takes',
      (s): Postponement => ({
        ...s,
        players: [
          ...s.players.filter((p) => p.id !== 'pl-2'),
          aPlayer({ id: 'pl-3', name: 'zoe' }),
        ],
        votes: s.votes.filter((v) => v.participantId !== 'pl-2'),
      }),
    ],
    [
      'a new venue',
      (s): Postponement => ({ ...s, venues: [...s.venues, aVenue({ venueNumber: 3 })] }),
    ],
    [
      'a changed venue',
      (s): Postponement => ({
        ...s,
        venues: s.venues.map((v) => (v.venueNumber === 1 ? { ...v, city: 'Bern' } : v)),
      }),
    ],
    ['a removed venue', (s): Postponement => ({ ...s, venues: s.venues.slice(1) })],
    [
      'a new Proposed Date with a Vote on it',
      (s): Postponement => ({
        ...s,
        proposedDates: [...s.proposedDates, aProposedDate({ id: 'pd-0', sessionId: s.id })],
        votes: [...s.votes, aVote({ id: 'v-0', proposedDateId: 'pd-0', participantId: 'pl-2' })],
      }),
    ],
    [
      'a changed Proposed Date',
      (s): Postponement => ({
        ...s,
        proposedDates: s.proposedDates.map((pd) =>
          pd.id === 'pd-1' ? { ...pd, votable: true, clashes: { away: [] } } : pd,
        ),
      }),
    ],
    [
      'a removed Proposed Date',
      (s): Postponement => ({
        ...s,
        proposedDates: s.proposedDates.filter((pd) => pd.id !== 'pd-1'),
      }),
    ],
    [
      'a changed Vote',
      (s): Postponement => ({
        ...s,
        votes: s.votes.map((v) => (v.id === 'v-1' ? { ...v, type: 'Yes' } : v)),
      }),
    ],
    ['a removed Vote', (s): Postponement => ({ ...s, votes: s.votes.slice(1) })],
  ];

  test.each(CHILD_CHANGES)('stores %s and counts one revision', async (_what, change) => {
    const { store, client, session, loaded } = await stored();

    await store.save(change(session), loaded);

    expect((await load(store, 'full-1')).session).toEqual(change(fullSession()));
    expect(await counters(client)).toEqual({ version: 0, revision: 1 });
  });

  const ROOT_CHANGES: [string, Change][] = [
    ['a changed Status', (s): Postponement => ({ ...s, status: 'Draft' })],
    [
      'a deleted confirmed date with its Votes',
      ({ confirmedProposedDateId: _confirmed, ...s }): Postponement => ({
        ...s,
        proposedDates: s.proposedDates.filter((pd) => pd.id !== 'pd-2'),
        votes: [],
      }),
    ],
  ];

  test.each(ROOT_CHANGES)('stores %s and counts a version too', async (_what, change) => {
    const { store, client, session, loaded } = await stored();

    await store.save(change(session), loaded);

    expect((await load(store, 'full-1')).session).toEqual(change(fullSession()));
    expect(await counters(client)).toEqual({ version: 1, revision: 1 });
  });

  test('stores a new Check Time without counting a version', async () => {
    const { store, client, session, loaded } = await stored();
    const checkTimes = { home: '2026-12-09T10:00:00.000Z' };

    await store.save({ ...session, checkTimes }, loaded);

    expect((await load(store, 'full-1')).session).toEqual({ ...fullSession(), checkTimes });
    expect(await counters(client)).toEqual({ version: 0, revision: 1 });
  });

  test('counts a version on the changed Proposed Date and Vote only', async () => {
    const { store, client, session, loaded } = await stored();

    await store.save(
      {
        ...session,
        proposedDates: session.proposedDates.map((pd) =>
          pd.id === 'pd-1' ? { ...pd, accepted: true } : pd,
        ),
        votes: session.votes.map((v) => (v.id === 'v-2' ? { ...v, type: 'No' } : v)),
      },
      loaded,
    );

    expect(await rowVersions(client, 'proposed_date')).toEqual({ 'pd-1': 1, 'pd-2': 0 });
    expect(await rowVersions(client, 'vote')).toEqual({ 'v-1': 0, 'v-2': 1 });
  });

  test('leaves another Postponement with the same child ids alone', async () => {
    const { store, session, loaded } = await stored();
    const twin = {
      ...fullSession(),
      id: 'twin-1',
      proposedDates: fullSession().proposedDates.map((pd) => ({ ...pd, sessionId: 'twin-1' })),
    };
    await store.create(twin);

    await store.save(
      {
        ...session,
        name: 'changed',
        players: session.players.map((p) => ({ ...p, name: `${p.name} B` })),
        proposedDates: session.proposedDates.map((pd) => ({ ...pd, votable: !pd.votable })),
        votes: [],
      },
      loaded,
    );

    expect((await load(store, 'twin-1')).session).toEqual(twin);
  });

  test('issues no statement when nothing changed, even after a rival write', async () => {
    const { store, client, session, loaded } = await stored();
    const rival = await load(store, 'full-1');
    await store.save({ ...rival.session, name: 'rival write' }, rival.loaded);
    const batch = vi.spyOn(client, 'batch');
    const execute = vi.spyOn(client, 'execute');

    // Rebuilt equal objects count as unchanged.
    await store.save(structuredClone(session), loaded);

    expect(batch).not.toHaveBeenCalled();
    expect(execute).not.toHaveBeenCalled();
    expect(await counters(client)).toEqual({ version: 1, revision: 1 });
  });

  test('saves nothing of a change that lost the race', async () => {
    const { store, client, session, loaded } = await stored();
    const rival = await load(store, 'full-1');
    await store.save({ ...rival.session, votes: [] }, rival.loaded);
    const afterRival = (await load(store, 'full-1')).session;

    await expect(
      store.save(
        {
          ...session,
          name: 'stale write',
          players: [...session.players, aPlayer({ id: 'pl-0' })],
          proposedDates: session.proposedDates.map((pd) => ({ ...pd, votable: false })),
        },
        loaded,
      ),
    ).rejects.toMatchObject({ name: 'ConflictError', status: 409 });

    expect((await load(store, 'full-1')).session).toEqual(afterRival);
    expect(await counters(client)).toEqual({ version: 0, revision: 1 });
  });

  describe('constraint errors', () => {
    test.each<[string, Change, RegExp, string | undefined]>([
      [
        'a second Player with one name',
        (s): Postponement => ({
          ...s,
          players: [...s.players, aPlayer({ id: 'pl-0', name: 'ZOE' })],
        }),
        /UNIQUE constraint failed: player\.postponement_id, player\.team_id, player\.name_key/,
        'SQLITE_CONSTRAINT_UNIQUE',
      ],
      [
        'a Vote on an unknown Proposed Date',
        (s): Postponement => ({
          ...s,
          votes: [...s.votes, aVote({ id: 'v-0', proposedDateId: 'pd-9' })],
        }),
        /FOREIGN KEY constraint failed/,
        'SQLITE_CONSTRAINT_FOREIGNKEY',
      ],
      [
        // Deferred: refused at the commit, not at a statement.
        'an unknown confirmed date',
        (s): Postponement => ({ ...s, confirmedProposedDateId: 'pd-9' }),
        /FOREIGN KEY constraint failed/,
        'SQLITE_CONSTRAINT_FOREIGNKEY',
      ],
    ])('%s is a conflict and logs its cause', async (_what, change, message, extendedCode) => {
      const { store, session, loaded } = await stored();
      const warn = vi.spyOn(logger, 'warn').mockReturnValue();
      onTestFinished(() => {
        warn.mockRestore();
      });

      const refused = await store.save(change(session), loaded).catch((error: unknown) => error);

      expect(refused).toMatchObject({ name: 'ConflictError', status: 409 });
      expect((refused as Error).cause).toBeInstanceOf(LibsqlError);
      expect(warn.mock.calls).toEqual([
        [
          {
            operation: 'save',
            sessionId: 'full-1',
            error: expect.stringMatching(message),
            extendedCode,
          },
          expect.any(String),
        ],
      ]);
      expect((await load(store, 'full-1')).session).toEqual(fullSession());
    });

    test('creating over an existing id logs the operation', async () => {
      const { store } = await stored();
      const warn = vi.spyOn(logger, 'warn').mockReturnValue();
      onTestFinished(() => {
        warn.mockRestore();
      });

      await expect(store.create(fullSession())).rejects.toMatchObject({ name: 'ConflictError' });

      expect(warn).toHaveBeenCalledWith(
        expect.objectContaining({ operation: 'create', sessionId: 'full-1' }),
        expect.any(String),
      );
    });

    test('another database error is not a conflict', async () => {
      const { store, client, session, loaded } = await stored();
      const busy = new LibsqlError('database is locked', 'SQLITE_BUSY');
      vi.spyOn(client, 'batch').mockRejectedValueOnce(busy);

      await expect(store.save({ ...session, name: 'x' }, loaded)).rejects.toBe(busy);
    });
  });
});

// The scenarios of the capability concurrent-changes, one test each and named after it.
describe('Simultaneous changes', () => {
  const rules = new PostponementRules();

  type Change = (session: Postponement) => Postponement;

  /** Voting: Anna for the Organizer's team, Beat for the opponent's, three dates, the first one Accepted. */
  function votingSession(overrides: Parameters<typeof aSession>[0] = {}): Postponement {
    return aSession({
      status: 'Voting',
      players: [
        aPlayer({ id: 'anna', name: 'Anna', teamId: 'home' }),
        aPlayer({ id: 'beat', name: 'Beat', teamId: 'away' }),
      ],
      proposedDates: [
        aProposedDate({ id: 'pd-1', accepted: true }),
        aProposedDate({ id: 'pd-2' }),
        aProposedDate({ id: 'pd-3' }),
      ],
      ...overrides,
    });
  }

  const annaVotes =
    (votes: Readonly<Record<string, VoteType>>): Change =>
    (session) =>
      rules.applyVotes(
        session,
        'anna',
        Object.entries(votes).map(([dateId, value]) => ({ dateId, value })),
        'home',
      ).session;

  const beatVotes: Change = (session) =>
    rules.applyVotes(session, 'beat', [{ dateId: 'pd-1', value: 'No' }], 'away').session;

  const joins =
    (name: string): Change =>
    (session) =>
      rules.registerParticipant(session, 'home', { name }).session;

  const confirms: Change = (session) => rules.confirmDate(session, 'pd-1');

  const hides =
    (dateId: string): Change =>
    (session) =>
      rules.setVotable(session, dateId, false);

  const accepts =
    (dateId: string): Change =>
    (session) =>
      rules.setAccepted(session, dateId, true);

  const deletes =
    (dateId: string): Change =>
    (session) =>
      rules.deleteProposedDate(session, dateId);

  interface Outcome {
    store: SessionStore;
    /** What the later save threw. */
    refused: unknown;
    afterFirst: Postponement;
    stored: Postponement;
  }

  /** Both changes start from the same stored state; `first` is saved first. */
  async function race(given: Postponement, first: Change, second: Change): Promise<Outcome> {
    const { store } = memoryStore();
    await store.create(given);
    const one = await load(store, given.id);
    const other = await load(store, given.id);

    await store.save(first(one.session), one.loaded);
    const afterFirst = (await load(store, given.id)).session;
    const refused = await store.save(second(other.session), other.loaded).then(
      () => undefined,
      (error: unknown) => error,
    );
    return { store, refused, afterFirst, stored: (await load(store, given.id)).session };
  }

  /** The later change is a conflict, and the Postponement is as the first one left it. */
  function expectRefused({ refused, afterFirst, stored }: Outcome): void {
    expect(refused).toMatchObject({ name: 'ConflictError', status: 409 });
    expect(stored).toEqual(afterFirst);
  }

  describe('to different parts are both kept', () => {
    test('Two Participants vote at the same moment', async () => {
      const { refused, stored } = await race(
        votingSession(),
        annaVotes({ 'pd-1': 'Yes' }),
        beatVotes,
      );

      expect(refused).toBeUndefined();
      expect(stored.votes).toMatchObject([
        { participantId: 'anna', proposedDateId: 'pd-1', type: 'Yes' },
        { participantId: 'beat', proposedDateId: 'pd-1', type: 'No' },
      ]);
    });

    test('A Participant votes while a captain changes the roster', async () => {
      const { refused, stored } = await race(
        votingSession(),
        (session) => rules.addPlayer(session, 'Bruno').session,
        annaVotes({ 'pd-1': 'Yes' }),
      );

      expect(refused).toBeUndefined();
      expect(stored.players.map((p) => p.name)).toEqual(['Anna', 'Beat', 'Bruno']);
      expect(stored.votes).toMatchObject([{ participantId: 'anna', type: 'Yes' }]);
    });

    test('Two visitors join at the same moment', async () => {
      const { refused, stored } = await race(votingSession(), joins('Bruno'), joins('Carla'));

      expect(refused).toBeUndefined();
      expect(stored.players.map((p) => p.name)).toEqual(['Anna', 'Beat', 'Bruno', 'Carla']);
    });

    test('Both captains work on different Proposed Dates', async () => {
      const { refused, stored } = await race(votingSession(), hides('pd-1'), accepts('pd-2'));

      expect(refused).toBeUndefined();
      expect(stored.proposedDates).toMatchObject([
        { id: 'pd-1', votable: false, accepted: true },
        { id: 'pd-2', votable: true, accepted: true },
        { id: 'pd-3', votable: true, accepted: false },
      ]);
    });
  });

  describe('to the same part refuse the later one', () => {
    test('Hide and Accepted on the same Proposed Date', async () => {
      const outcome = await race(votingSession(), hides('pd-2'), accepts('pd-2'));

      expectRefused(outcome);
      expect(outcome.stored.proposedDates[1]).toMatchObject({ votable: false, accepted: false });
    });

    test.each<[string, Postponement['votes']]>([
      ['a changed Vote', [aVote({ participantId: 'anna', proposedDateId: 'pd-1', type: 'No' })]],
      ['a first Vote', []],
    ])('One Participant votes from two tabs: %s', async (_what, votes) => {
      const outcome = await race(
        votingSession({ votes }),
        annaVotes({ 'pd-1': 'Yes' }),
        annaVotes({ 'pd-1': 'IfNecessary' }),
      );

      expectRefused(outcome);
      expect(outcome.stored.votes).toMatchObject([{ participantId: 'anna', type: 'Yes' }]);
    });

    test('Both captains add the same name', async () => {
      const outcome = await race(
        votingSession(),
        (session) => rules.addPlayer(session, 'Bruno', 'away').session,
        (session) => rules.addPlayer(session, 'bruno', 'away').session,
      );

      expectRefused(outcome);
      expect(teamRoster(outcome.stored, 'away').map((p) => p.name)).toEqual(['Beat', 'Bruno']);
    });
  });

  describe('to the Postponement itself tolerate no other', () => {
    test('Confirm while a Vote is saved', async () => {
      const outcome = await race(votingSession(), annaVotes({ 'pd-1': 'Yes' }), confirms);

      expectRefused(outcome);
      expect(outcome.stored).toMatchObject({ status: 'Voting', votes: [{ type: 'Yes' }] });

      const reloaded = await load(outcome.store, outcome.stored.id);
      await outcome.store.save(confirms(reloaded.session), reloaded.loaded);
      expect((await load(outcome.store, outcome.stored.id)).session).toMatchObject({
        status: 'Confirmed',
        votes: [{ type: 'Yes' }],
      });
    });

    test('A Vote while the Organizer confirms', async () => {
      const outcome = await race(votingSession(), confirms, annaVotes({ 'pd-1': 'Yes' }));

      expectRefused(outcome);
      expect(outcome.stored).toMatchObject({ status: 'Confirmed', votes: [] });
    });

    test('Confirm while the same date is hidden', async () => {
      const outcome = await race(votingSession(), hides('pd-1'), confirms);

      expectRefused(outcome);
      expect(outcome.stored.status).toBe('Voting');
      expect(outcome.stored.proposedDates[0]).toMatchObject({ id: 'pd-1', votable: false });
    });

    test('The first Proposed Date while a visitor joins', async () => {
      const outcome = await race(
        votingSession({ status: 'Draft', proposedDates: [] }),
        joins('Bruno'),
        (session) =>
          rules.proposeDate(session, '2026-09-10T20:00:00', 'organizer')?.session ?? session,
      );

      expectRefused(outcome);
      expect(outcome.stored).toMatchObject({ status: 'Draft', proposedDates: [] });
      expect(outcome.stored.players.map((p) => p.name)).toEqual(['Anna', 'Beat', 'Bruno']);
    });
  });

  describe('that depend on something just removed are refused', () => {
    test('Voting on a date that is being deleted', async () => {
      const outcome = await race(votingSession(), deletes('pd-2'), annaVotes({ 'pd-2': 'Yes' }));

      expectRefused(outcome);
      expect(outcome.stored.proposedDates.map((pd) => pd.id)).toEqual(['pd-1', 'pd-3']);
      expect(outcome.stored.votes).toEqual([]);
    });

    test('Voting as a Player who is being removed', async () => {
      const outcome = await race(
        votingSession(),
        (session) => rules.removePlayer(session, 'anna'),
        annaVotes({ 'pd-1': 'Yes', 'pd-2': 'No' }),
      );

      expectRefused(outcome);
      expect(outcome.stored.players.map((p) => p.id)).toEqual(['beat']);
      expect(outcome.stored.votes).toEqual([]);
    });

    test.each<[string, Change]>([
      ['the Proposed Date', accepts('pd-2')],
      ['a Vote on it', annaVotes({ 'pd-2': 'Yes' })],
    ])('changing %s while the date is deleted', async (_what, change) => {
      const given = votingSession({
        votes: [aVote({ participantId: 'anna', proposedDateId: 'pd-2', type: 'No' })],
      });

      const outcome = await race(given, deletes('pd-2'), change);

      expectRefused(outcome);
      expect(outcome.stored.votes).toEqual([]);
    });
  });

  test('One of several Votes cannot be saved', async () => {
    const outcome = await race(
      votingSession(),
      deletes('pd-2'),
      annaVotes({ 'pd-1': 'Yes', 'pd-2': 'Yes', 'pd-3': 'Yes' }),
    );

    expectRefused(outcome);
    expect(outcome.stored.votes).toEqual([]);
  });

  describe('while a Proposed Date is deleted', () => {
    test.each<[string, Change, Change]>([
      ['Deleting a date while it is accepted', accepts('pd-2'), deletes('pd-2')],
      ['Deleting the last two dates from two tabs', deletes('pd-1'), deletes('pd-2')],
      ['Deleting one date from two tabs', deletes('pd-2'), deletes('pd-2')],
      ['Deleting a date while a Vote is saved', annaVotes({ 'pd-1': 'Yes' }), deletes('pd-2')],
    ])('%s', async (_name, first, second) => {
      const given = votingSession({
        proposedDates: [aProposedDate({ id: 'pd-1' }), aProposedDate({ id: 'pd-2' })],
      });

      expectRefused(await race(given, first, second));
    });

    test('A Vote on another date after the deletion', async () => {
      const { refused, stored } = await race(
        votingSession(),
        deletes('pd-2'),
        annaVotes({ 'pd-1': 'Yes' }),
      );

      expect(refused).toBeUndefined();
      expect(stored.proposedDates.map((pd) => pd.id)).toEqual(['pd-1', 'pd-3']);
      expect(stored.votes).toMatchObject([{ participantId: 'anna', proposedDateId: 'pd-1' }]);
    });
  });

  describe('of a schedule check', () => {
    const CHECKED_AT = '2026-12-23T10:00:00.000Z';
    const checks =
      (...sources: CheckSource[]): Change =>
      (session) => ({
        ...session,
        checkTimes: {
          ...session.checkTimes,
          ...Object.fromEntries(sources.map((source) => [source, CHECKED_AT])),
        },
        proposedDates: session.proposedDates.map((pd) => ({ ...pd, clashes: { home: [] } })),
      });

    test.each<[string, Change, Change]>([
      ['the Vote is saved first', annaVotes({ 'pd-1': 'Yes' }), checks('home', 'away')],
      ['the check is saved first', checks('home', 'away'), annaVotes({ 'pd-1': 'Yes' })],
    ])('A Participant votes during a schedule check: %s', async (_order, first, second) => {
      const { refused, stored } = await race(votingSession(), first, second);

      expect(refused).toBeUndefined();
      expect(stored.votes).toMatchObject([{ participantId: 'anna', type: 'Yes' }]);
      expect(stored.checkTimes).toEqual({ home: CHECKED_AT, away: CHECKED_AT });
      expect(stored.proposedDates).toMatchObject([
        { clashes: { home: [] } },
        { clashes: { home: [] } },
        { clashes: { home: [] } },
      ]);
    });

    test('keeps the Check Time a rival check saved for another source', async () => {
      const { refused, stored } = await race(
        votingSession({ proposedDates: [] }),
        checks('home'),
        checks('venueOccupancy'),
      );

      expect(refused).toBeUndefined();
      expect(stored.checkTimes).toEqual({ home: CHECKED_AT, venueOccupancy: CHECKED_AT });
    });

    test.each<[string, Change, Change]>([
      ['the confirm is saved first', confirms, checks('home')],
      ['the check is saved first', checks('home'), confirms],
    ])('Confirm during a schedule check: %s', async (_order, first, second) => {
      expectRefused(await race(votingSession(), first, second));
    });
  });

  test.each<[string, Change, Change]>([
    ['the confirm is saved first', confirms, joins('anna')],
    ['the pick is saved first', joins('anna'), confirms],
  ])('Picking an existing name while the Organizer confirms: %s', async (_order, first, second) => {
    const { refused, stored } = await race(votingSession(), first, second);

    expect(refused).toBeUndefined();
    expect(stored).toEqual(confirms(votingSession()));
  });
});
