import { type Client, createClient, LibsqlBatchError } from '@libsql/client';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, onTestFinished, test, vi } from 'vitest';
import { aProposedDate, aSession } from './__test-utils__/builders';
import { DEFAULT_MATCH_FORMAT, type Postponement } from './models';
import { type SessionStore, SqliteSessionStore, type StoredSession } from './session-store';
import { CURRENT_SCHEMA_VERSION, normalize } from './session-store-legacy';

/** An in-memory store and the client under it, for raw SQL on the same database. */
function memoryStore(): { store: SqliteSessionStore; client: Client } {
  const client = createClient({ url: ':memory:' });
  return { store: new SqliteSessionStore(client), client };
}

function legacySession(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: 'legacy-1',
    clubId: 'test-club',
    name: 'Legacy Session',
    organizerPasswordHash: 'h-organizer',
    invitationPasswordHash: 'h-invite',
    invitationPassword: 'pw',
    status: 'Proposed',
    players: [],
    proposedDates: [
      {
        id: 'pd-1',
        sessionId: 'legacy-1',
        dateTimeRange: { start: '2025-09-01T20:00:00', end: '2025-09-01T22:00:00' },
        proposerId: 'player-1',
        awayTeamVotable: true,
      },
    ],
    votes: [],
    createdAt: '2025-01-01T00:00:00.000Z',
    ...overrides,
  };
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
    proposedDates: [],
    votes: [],
    createdAt: '2025-01-01T00:00:00.000Z',
  };
}

function staleSession(id = 'legacy-1'): Record<string, unknown> {
  return {
    id,
    clubId: 'test-club',
    name: 'Legacy Session',
    organizerPasswordHash: 'h-organizer',
    invitationPasswordHash: 'h-invite',
    invitationPassword: 'pw',
    status: 'Proposed',
    players: [],
    proposedDates: [],
    votes: [],
    createdAt: '2025-01-01T00:00:00.000Z',
  };
}

/** Seeds a raw row as an older release wrote it; `schemaVersion` defaults to 0 (pre-migration). */
async function seedStaleRow(
  { store, client }: { store: SessionStore; client: Client },
  id: string,
  raw: Record<string, unknown>,
  schemaVersion = 0,
): Promise<void> {
  await store.migrate();
  await client.execute({
    sql: 'INSERT INTO sessions (id, club_id, version, schema_version, data) VALUES (?, ?, 0, ?, ?)',
    args: [id, String(raw['clubId']), schemaVersion, JSON.stringify(raw)],
  });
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

/**
 * Rows an older release wrote, as they can still sit in production. Each must keep
 * loading; the comment names the release history that produced the shape.
 */
const LEGACY_ROW_SHAPES: {
  name: string;
  raw: (base: Record<string, unknown>) => Record<string, unknown>;
  check: (session: Postponement) => void;
}[] = [
  {
    // b1adfde renamed the vote type without migrating stored votes.
    name: 'a Maybe vote reads as IfNecessary',
    raw: (base) => ({
      ...base,
      votes: [{ id: 'v-1', proposedDateId: 'pd-1', participantId: 'p-1', type: 'Maybe' }],
    }),
    check: (session): void => {
      expect(session.votes).toEqual([
        { id: 'v-1', proposedDateId: 'pd-1', participantId: 'p-1', type: 'IfNecessary' },
      ]);
    },
  },
  {
    // The old read path counted no vote of an unknown type.
    name: 'a vote of an unknown type is dropped',
    raw: (base) => ({
      ...base,
      votes: [{ id: 'v-1', proposedDateId: 'pd-1', participantId: 'p-1', type: 'Perhaps' }],
    }),
    check: (session): void => {
      expect(session.votes).toEqual([]);
    },
  },
  {
    // Before a915c4a, players were added with the free-string team 'home-team'.
    name: "a 'home-team' player reads as a home player",
    raw: (base) => ({ ...base, players: [{ id: 'p-1', name: 'Ann', teamId: 'home-team' }] }),
    check: (session): void => {
      expect(session.players).toEqual([{ id: 'p-1', name: 'Ann', teamId: 'home' }]);
    },
  },
  {
    // A player on no known team showed in neither team's list.
    name: 'a player on an unknown team is dropped',
    raw: (base) => ({ ...base, players: [{ id: 'p-1', name: 'Ann', teamId: 'guests' }] }),
    check: (session): void => {
      expect(session.players).toEqual([]);
    },
  },
  {
    name: 'missing name, createdAt, players and votes read as empty',
    raw: ({ name: _name, createdAt: _createdAt, players: _players, votes: _votes, ...base }) =>
      base,
    check: (session): void => {
      expect(session).toMatchObject({ name: '', createdAt: '', players: [], votes: [] });
    },
  },
  {
    name: 'missing home and guest team names read as empty',
    raw: ({ homeTeam: _homeTeam, guestTeam: _guestTeam, ...base }) => base,
    check: (session): void => {
      expect(session).toMatchObject({ homeTeam: '', guestTeam: '' });
    },
  },
  {
    name: 'a Proposed Date without an end reads as ending at its start',
    raw: (base) => ({
      ...base,
      proposedDates: [
        {
          id: 'pd-1',
          sessionId: 'legacy-1',
          dateTimeRange: { start: '2026-09-01T20:00:00' },
          proposerId: 'p-1',
          votable: true,
          opponentVotable: true,
          accepted: false,
        },
      ],
    }),
    check: (session): void => {
      expect(session.proposedDates[0]?.dateTimeRange).toEqual({
        start: '2026-09-01T20:00:00',
        end: '2026-09-01T20:00:00',
      });
    },
  },
];

async function appliedSteps(client: Client): Promise<unknown[]> {
  const { rows } = await client.execute('SELECT step FROM schema_migration ORDER BY step');
  return rows.map((row) => row['step']);
}

describe('normalize', () => {
  test('upgrades a legacy row: flag rename, defaults, and status remap', () => {
    const session = normalize('legacy-1', legacySession());

    expect(session.status).toBe('Voting');
    expect(session.organizerTeam).toBe('home');
    expect(session.reopenCount).toBe(0);
    expect(session.confirmedProposedDateId).toBeUndefined();
    // row only carries the pre-rename awayTeamVotable key; the legacy value surfaces as votable
    expect(session.proposedDates[0]?.votable).toBe(true);
    // no opponent flags on the row: read as fully votable by the opponent, not accepted
    expect(session.proposedDates[0]?.opponentVotable).toBe(true);
    expect(session.proposedDates[0]?.accepted).toBe(false);
    expect(session.proposedDates[0]).not.toHaveProperty('venueOccupancyLimit');
  });

  test('preserves a venue occupancy limit while legacy dates remain unlimited', () => {
    const session = normalize(
      'legacy-1',
      legacySession({
        proposedDates: [
          {
            id: 'pd-limited',
            sessionId: 'legacy-1',
            dateTimeRange: { start: '2025-09-01T20:00:00', end: '2025-09-01T22:00:00' },
            proposerId: 'player-1',
            awayTeamVotable: true,
            venueOccupancyLimit: 3,
          },
          {
            id: 'pd-unlimited',
            sessionId: 'legacy-1',
            dateTimeRange: { start: '2025-09-08T20:00:00', end: '2025-09-08T22:00:00' },
            proposerId: 'player-1',
            awayTeamVotable: true,
          },
        ],
      }),
    );

    expect(session.proposedDates).toMatchObject([
      { id: 'pd-limited', venueOccupancyLimit: 3 },
      { id: 'pd-unlimited' },
    ]);
    expect(session.proposedDates[1]).not.toHaveProperty('venueOccupancyLimit');
  });

  test('reads a row without proposed dates as having none', () => {
    const raw = legacySession();
    delete raw['proposedDates'];

    expect(normalize('legacy-1', raw).proposedDates).toEqual([]);
  });

  test('defaults secrets to empty string when neither legacy nor modern fields exist', () => {
    const session = normalize(
      'legacy-1',
      legacySession({
        organizerPasswordHash: undefined,
        invitationPasswordHash: undefined,
        invitationPassword: undefined,
      }),
    );

    expect(session.organizerCaptainPasswordHash).toBe('');
    expect(session.opponentCaptainPasswordHash).toBe('');
    expect(session.homePlayerPasswordHash).toBe('');
    expect(session.awayPlayerPasswordHash).toBe('');
    expect(session.opponentCaptainPassword).toBe('');
    expect(session.homePlayerPassword).toBe('');
    expect(session.awayPlayerPassword).toBe('');
  });

  test('maps retired dual-password fields onto the four-secret model', () => {
    const session = normalize('legacy-1', legacySession());

    expect(session.organizerCaptainPasswordHash).toBe('h-organizer');
    expect(session.opponentCaptainPasswordHash).toBe('h-invite');
    expect(session.homePlayerPasswordHash).toBe('h-invite');
    expect(session.awayPlayerPasswordHash).toBe('h-invite');
    expect(session.opponentCaptainPassword).toBe('pw');
    expect(session.homePlayerPassword).toBe('pw');
    expect(session.awayPlayerPassword).toBe('pw');
  });

  test('keeps modern four-secret fields when already present', () => {
    const session = normalize(
      'legacy-1',
      legacySession({
        organizerCaptainPasswordHash: 'h-org-cap',
        homePlayerPasswordHash: 'h-home',
        awayPlayerPasswordHash: 'h-away',
        opponentCaptainPasswordHash: 'h-opp-cap',
        homePlayerPassword: 'home-pw',
        awayPlayerPassword: 'away-pw',
        opponentCaptainPassword: 'opp-pw',
      }),
    );

    expect(session.organizerCaptainPasswordHash).toBe('h-org-cap');
    expect(session.homePlayerPasswordHash).toBe('h-home');
    expect(session.awayPlayerPasswordHash).toBe('h-away');
    expect(session.opponentCaptainPasswordHash).toBe('h-opp-cap');
    expect(session.homePlayerPassword).toBe('home-pw');
    expect(session.awayPlayerPassword).toBe('away-pw');
    expect(session.opponentCaptainPassword).toBe('opp-pw');
  });

  test('maps the other legacy status to Voting', () => {
    expect(normalize('legacy-1', legacySession({ status: 'Confirmed by Opponent' })).status).toBe(
      'Voting',
    );
  });

  test('keeps current statuses', () => {
    expect(normalize('legacy-1', legacySession({ status: 'Draft' })).status).toBe('Draft');
    expect(normalize('legacy-1', legacySession({ status: 'Voting' })).status).toBe('Voting');
    expect(normalize('legacy-1', legacySession({ status: 'Confirmed' })).status).toBe('Confirmed');
  });

  test('keeps the modern votable flag when present', () => {
    const session = normalize(
      'legacy-1',
      legacySession({
        status: 'Voting',
        organizerTeam: 'away',
        reopenCount: 2,
        confirmedProposedDateId: 'pd-1',
        proposedDates: [
          {
            id: 'pd-1',
            sessionId: 'legacy-1',
            dateTimeRange: { start: '2025-09-01T20:00:00', end: '2025-09-01T22:00:00' },
            proposerId: 'player-1',
            votable: false,
          },
        ],
      }),
    );

    expect(session.status).toBe('Voting');
    expect(session.organizerTeam).toBe('away');
    expect(session.reopenCount).toBe(2);
    expect(session.confirmedProposedDateId).toBe('pd-1');
    expect(session.proposedDates[0]?.votable).toBe(false);
  });

  test('falls back to the old votableByOpponent key when votable is absent', () => {
    const session = normalize(
      'legacy-1',
      legacySession({
        proposedDates: [
          {
            id: 'pd-1',
            sessionId: 'legacy-1',
            dateTimeRange: { start: '2025-09-01T20:00:00', end: '2025-09-01T22:00:00' },
            proposerId: 'player-1',
            votableByOpponent: false,
          },
        ],
      }),
    );

    expect(session.proposedDates[0]?.votable).toBe(false);
  });

  test('defaults the flag to false when no votable key is present', () => {
    const raw = legacySession();
    const rawDates = raw['proposedDates'] as Record<string, unknown>[];
    delete rawDates[0]?.['awayTeamVotable'];

    expect(normalize('legacy-1', raw).proposedDates[0]?.votable).toBe(false);
  });

  test('maps a legacy vetoed date to opponentVotable off', () => {
    const session = normalize(
      'legacy-1',
      legacySession({
        proposedDates: [
          {
            id: 'pd-1',
            sessionId: 'legacy-1',
            dateTimeRange: { start: '2025-09-01T20:00:00', end: '2025-09-01T22:00:00' },
            proposerId: 'player-1',
            votable: true,
            vetoed: true,
          },
        ],
      }),
    );

    expect(session.proposedDates[0]?.opponentVotable).toBe(false);
  });

  test('maps a legacy acceptable date to accepted', () => {
    const session = normalize(
      'legacy-1',
      legacySession({
        proposedDates: [
          {
            id: 'pd-1',
            sessionId: 'legacy-1',
            dateTimeRange: { start: '2025-09-01T20:00:00', end: '2025-09-01T22:00:00' },
            proposerId: 'player-1',
            votable: true,
            acceptable: true,
          },
        ],
      }),
    );

    expect(session.proposedDates[0]?.accepted).toBe(true);
  });

  test('reads absent opponent flags as fully votable and not accepted', () => {
    const raw = legacySession();
    const rawDates = raw['proposedDates'] as Record<string, unknown>[];
    delete rawDates[0]?.['awayTeamVotable'];

    const session = normalize('legacy-1', raw);

    expect(session.proposedDates[0]?.opponentVotable).toBe(true);
    expect(session.proposedDates[0]?.accepted).toBe(false);
  });

  test('keeps the modern opponent flags when present', () => {
    const session = normalize(
      'legacy-1',
      legacySession({
        proposedDates: [
          {
            id: 'pd-1',
            sessionId: 'legacy-1',
            dateTimeRange: { start: '2025-09-01T20:00:00', end: '2025-09-01T22:00:00' },
            proposerId: 'player-1',
            votable: true,
            opponentVotable: false,
            accepted: true,
          },
        ],
      }),
    );

    expect(session.proposedDates[0]?.opponentVotable).toBe(false);
    expect(session.proposedDates[0]?.accepted).toBe(true);
  });

  test('does not write the derived flags back into the input row (read-time migration only)', () => {
    const raw = legacySession({
      proposedDates: [
        {
          id: 'pd-1',
          sessionId: 'legacy-1',
          dateTimeRange: { start: '2025-09-01T20:00:00', end: '2025-09-01T22:00:00' },
          proposerId: 'player-1',
          votable: true,
          vetoed: true,
          acceptable: true,
        },
      ],
    });
    const before = JSON.stringify(raw);

    normalize('legacy-1', raw);

    expect(JSON.stringify(raw)).toBe(before);
  });

  test('leaves a session without proposed dates alone', () => {
    const session = normalize('legacy-1', legacySession({ proposedDates: [] }));

    expect(session.proposedDates).toEqual([]);
  });

  test('reads absent home/guest team names as empty for sessions without match details', () => {
    const session = normalize('legacy-1', legacySession());

    expect(session.homeTeam).toBe('');
    expect(session.guestTeam).toBe('');
  });

  test('does not migrate legacy metadata.match details into typed home/guest team fields', () => {
    const session = normalize(
      'legacy-1',
      legacySession({
        metadata: {
          source: 'click-tt.ch',
          match: { homeTeam: 'Thun', guestTeam: 'Ostermundigen' },
        },
      }),
    );

    // The legacy metadata.match migration is removed: no typed fields are back-filled.
    expect(session.homeTeam).toBe('');
    expect(session.guestTeam).toBe('');
  });

  test('defaults the match format for a row written before the field existed', () => {
    const session = normalize('legacy-1', legacySession());

    expect(session.matchFormat).toEqual(DEFAULT_MATCH_FORMAT);
  });

  test('keeps a stored match format unchanged on read', () => {
    const custom = { name: 'Custom Format', minPlayers: 1, maxPlayers: 4 };
    const session = normalize('legacy-1', legacySession({ matchFormat: custom }));

    expect(session.matchFormat).toEqual(custom);
  });

  test('does not write the match format default back into the input row', () => {
    const raw = legacySession();
    const before = JSON.stringify(raw);

    normalize('legacy-1', raw);

    expect(JSON.stringify(raw)).toBe(before);
  });
});

describe('SqliteSessionStore migrate()', () => {
  test('creates a fresh table with the version columns', async () => {
    const { store, client } = memoryStore();

    await store.migrate();

    expect(await columnsOf(client, 'sessions')).toEqual([
      'id',
      'club_id',
      'version',
      'schema_version',
      'data',
    ]);
    expect(await appliedSteps(client)).toEqual([1, 2]);
  });

  test('keeps the rows of a database from before the schema steps', async () => {
    const { store, client } = memoryStore();
    await client.execute(
      `CREATE TABLE sessions (id TEXT PRIMARY KEY, club_id TEXT NOT NULL,
        version INTEGER NOT NULL DEFAULT 0, schema_version INTEGER NOT NULL DEFAULT 3, data TEXT NOT NULL)`,
    );
    await client.execute({
      sql: 'INSERT INTO sessions (id, club_id, version, data) VALUES (?, ?, 7, ?)',
      args: ['current-1', 'test-club', JSON.stringify(currentSession())],
    });

    await store.migrate();

    const { rows } = await client.execute('SELECT version, schema_version FROM sessions');
    expect(rows).toMatchObject([{ version: 7, schema_version: 3 }]);
    expect((await load(store, 'current-1')).session).toEqual(currentSession());
    expect(await appliedSteps(client)).toEqual([1, 2]);
  });

  test('changes nothing on a database that is already current', async () => {
    const { store, client } = memoryStore();
    await store.create(currentSession());
    const migrate = vi.spyOn(client, 'migrate');

    const nextProcess = new SqliteSessionStore(client);
    await nextProcess.migrate();

    expect(migrate).not.toHaveBeenCalled();
    expect(await appliedSteps(client)).toEqual([1, 2]);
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
    expect(await appliedSteps(client)).toEqual([1, 2]);
  });

  test('takes the last step as done when a rival just applied it', async () => {
    const { store, client } = memoryStore();
    const migrate = client.migrate.bind(client);
    vi.spyOn(client, 'migrate')
      .mockImplementationOnce(migrate)
      .mockImplementationOnce(async (statements) => {
        await migrate(statements);
        return migrate(statements);
      });

    await store.create(currentSession());

    expect(await appliedSteps(client)).toEqual([1, 2]);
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

  test('upgrades a pre-version table, whose rows then still migrate', async () => {
    const { store, client } = memoryStore();
    await client.execute(
      'CREATE TABLE sessions (id TEXT PRIMARY KEY, club_id TEXT NOT NULL, data TEXT NOT NULL)',
    );
    await client.execute({
      sql: 'INSERT INTO sessions (id, club_id, data) VALUES (?, ?, ?)',
      args: ['legacy-1', 'test-club', JSON.stringify(legacySession())],
    });

    await store.migrate();

    // The existing row must NOT be stamped current: a legacy blob must still migrate.
    const { rows } = await client.execute('SELECT version, schema_version FROM sessions');
    expect(rows).toMatchObject([{ version: 0, schema_version: 0 }]);
    const { session } = await load(store, 'legacy-1');
    expect(session.status).toBe('Voting');
    expect(session.proposedDates[0]?.votable).toBe(true);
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

    await expect(store.save(session, loaded)).rejects.toMatchObject({ name: 'ConflictError' });

    await expect(store.get('current-1')).resolves.toBeUndefined();
  });

  test('migrates a stale row without counting it as a change', async () => {
    const memory = memoryStore();
    await seedStaleRow(memory, 'legacy-1', staleSession());

    const first = await load(memory.store, 'legacy-1');
    expect(first.session.status).toBe('Voting');
    expect(first.session.proposedDates).toEqual([]);

    // Second read parses the migrated shape straight (idempotent).
    const second = await load(memory.store, 'legacy-1');
    expect(second.session).toEqual(first.session);

    // The state loaded by the migrating read still wins; the next save on the same one loses.
    await memory.store.save(first.session, first.loaded);
    await expect(memory.store.save(second.session, second.loaded)).rejects.toMatchObject({
      name: 'ConflictError',
    });
  });

  test('rejects a stored row that does not have the Postponement shape, naming the session and field', async () => {
    const memory = memoryStore();
    await seedStaleRow(memory, 'broken-1', { ...staleSession('broken-1'), players: 'not a list' });

    await expect(memory.store.get('broken-1')).rejects.toMatchObject({
      name: 'InternalError',
      message: expect.stringMatching(/broken-1.*players/),
    });
  });

  for (const shape of LEGACY_ROW_SHAPES) {
    test(`loads a legacy v0 row: ${shape.name}`, async () => {
      const memory = memoryStore();
      await seedStaleRow(memory, 'legacy-1', shape.raw(staleSession()));

      const stored = await load(memory.store, 'legacy-1');
      shape.check(stored.session);
    });

    test(`loads a legacy v1 row: ${shape.name}`, async () => {
      const memory = memoryStore();
      await seedStaleRow(memory, 'legacy-1', shape.raw({ ...currentSession('legacy-1') }), 1);

      const stored = await load(memory.store, 'legacy-1');
      shape.check(stored.session);
      // The repaired row is persisted: the next read gets the same session.
      expect((await memory.store.get('legacy-1'))?.session).toEqual(stored.session);
    });
  }

  test('a row without an id or clubId reads as undefined', async () => {
    const memory = memoryStore();
    await seedStaleRow(memory, 'no-club', { id: 'no-club', name: 'no clubId' });

    await expect(memory.store.get('no-club')).resolves.toBeUndefined();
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
    const store = new SqliteSessionStore('libsql://db.invalid?unknown=1');

    await expect(store.get('any')).rejects.toThrow(/URL_PARAM_NOT_SUPPORTED/);
  });

  test('migrates a stale row once on get and persists it', async () => {
    const { store, client } = memoryStore();
    await seedStaleRow({ store, client }, 'legacy-1', legacySession());

    const stored = await store.get('legacy-1');

    expect(stored?.session.status).toBe('Voting');
    expect(stored?.session.organizerTeam).toBe('home');
    expect(stored?.session.reopenCount).toBe(0);
    expect(stored?.session.proposedDates[0]?.votable).toBe(true);

    const row = (
      await client.execute({
        sql: 'SELECT schema_version, data FROM sessions WHERE id = ?',
        args: ['legacy-1'],
      })
    ).rows[0] as Record<string, unknown>;
    expect(Number(row['schema_version'])).toBe(CURRENT_SCHEMA_VERSION);
    const persisted = JSON.parse(row['data'] as string) as Record<string, unknown>;
    // the migrated current shape is what got persisted
    expect(persisted['status']).toBe('Voting');
    expect(persisted['organizerCaptainPasswordHash']).toBe('h-organizer');
  });

  test('treats corrupt session data (missing id/clubId) as absent', async () => {
    const memory = memoryStore();
    await seedStaleRow(memory, 'x', { name: 'no id or clubId' }, CURRENT_SCHEMA_VERSION);

    await expect(memory.store.get('x')).resolves.toBeUndefined();
  });

  test('round-trips a Proposed Date venue occupancy limit', async () => {
    const { store } = memoryStore();
    const session = {
      ...currentSession('venue-limit'),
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

describe('Rows stored before schema version 3', () => {
  test.each([2, 3])('drops the retired stale mark of a schema-version-%i row', async (version) => {
    const memory = memoryStore();
    await seedStaleRow(memory, 'test-session', { ...aSession(), clashDataStale: true }, version);

    const stored = await memory.store.get('test-session');

    expect(stored?.session.id).toBe('test-session');
    expect(stored?.session).not.toHaveProperty('clashDataStale');
  });

  const CREATED_AT = '2026-11-03T18:00:00.000Z';
  const checked = { clashes: { home: [], away: [] } };
  const counted = { venueOccupancy: { count: 1, matches: [] } };

  /** A schema-version-2 blob: the current shape without `checkTimes`. */
  function versionTwoBlob(overrides: Parameters<typeof aSession>[0]): Record<string, unknown> {
    const { checkTimes: _checkTimes, ...blob } = aSession({ createdAt: CREATED_AT, ...overrides });
    return blob;
  }

  async function loadVersionTwo(
    overrides: Parameters<typeof aSession>[0],
  ): Promise<{ store: SessionStore; session: Postponement | undefined }> {
    const memory = memoryStore();
    await seedStaleRow(memory, 'test-session', versionTwoBlob(overrides), 2);
    return { store: memory.store, session: (await memory.store.get('test-session'))?.session };
  }

  test('clash data and counts: all three sources get the creation time', async () => {
    // The data may sit on different dates: one date with it is enough.
    const { session } = await loadVersionTwo({
      proposedDates: [
        aProposedDate({ id: 'pd-new' }),
        aProposedDate({ id: 'pd-checked', ...checked }),
        aProposedDate({ id: 'pd-counted', ...counted }),
      ],
    });

    expect(session?.checkTimes).toEqual({
      home: CREATED_AT,
      away: CREATED_AT,
      venueOccupancy: CREATED_AT,
    });
  });

  test('clash data only: both team schedules get it, the home club none', async () => {
    const { session } = await loadVersionTwo({ proposedDates: [aProposedDate(checked)] });

    expect(session?.checkTimes).toEqual({ home: CREATED_AT, away: CREATED_AT });
  });

  test('never checked: no Check Time', async () => {
    const { session } = await loadVersionTwo({ proposedDates: [aProposedDate()] });

    expect(session?.checkTimes).toEqual({});
  });

  test.each([
    ['an empty', ''],
    ['an unreadable', 'long ago'],
  ])('%s creation time: no Check Time, and the row still loads', async (_kind, createdAt) => {
    const { session } = await loadVersionTwo({
      createdAt,
      proposedDates: [aProposedDate({ ...checked, ...counted })],
    });

    expect(session).toMatchObject({ createdAt, checkTimes: {} });
  });

  test('a second read changes nothing', async () => {
    const { store, session } = await loadVersionTwo({
      proposedDates: [aProposedDate({ ...checked, ...counted })],
    });

    expect((await store.get('test-session'))?.session).toEqual(session);
  });

  test('normalizing a row that has Check Times keeps them', () => {
    const checkTimes = { away: '2026-12-22T13:05:00.000Z' };
    const session = aSession({ checkTimes, proposedDates: [aProposedDate(checked)] });

    expect(normalize(session.id, { ...session })).toEqual(session);
  });

  test('refuses a malformed stored time, naming the field', async () => {
    const { store } = memoryStore();
    await store.create(aSession({ checkTimes: { venueOccupancy: 'yesterday' } }));

    await expect(store.get('test-session')).rejects.toThrow(
      'Session test-session: stored data does not match the Postponement shape at checkTimes.venueOccupancy',
    );
  });
});
