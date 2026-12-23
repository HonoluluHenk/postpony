import { type Client, createClient, LibsqlBatchError, LibsqlError } from '@libsql/client';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, type MockInstance, onTestFinished, test, vi } from 'vitest';
import { aPlayer, aProposedDate, aSession, aVenue, aVote } from './__test-utils__/builders';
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

async function blobRow(client: Client): Promise<unknown> {
  return { ...(await client.execute('SELECT * FROM sessions')).rows[0] };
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
      players: [{ id: 'p-1', name: 'Ann', teamId: 'home' }],
      proposedDates: [aProposedDate({ id: 'pd-1', sessionId: 'legacy-1' })],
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

    await expect(store.save({ ...session, name: 'changed' }, loaded)).rejects.toMatchObject({
      name: 'ConflictError',
    });

    await expect(store.get('current-1')).resolves.toBeUndefined();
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
      // The second read comes from the tables.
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
    const store = new SqliteSessionStore('libsql://db.invalid?unknown=1', 'token');

    await expect(store.get('any')).rejects.toThrow(/URL_PARAM_NOT_SUPPORTED/);
  });

  test('moves a stale blob into the tables on the first read and leaves it untouched', async () => {
    const { store, client } = memoryStore();
    await seedStaleRow({ store, client }, 'legacy-1', legacySession());
    const blob = await blobRow(client);

    const first = await load(store, 'legacy-1');

    expect(first.session).toMatchObject({
      status: 'Voting',
      organizerTeam: 'home',
      reopenCount: 0,
      organizerCaptainPasswordHash: 'h-organizer',
      proposedDates: [{ id: 'pd-1', votable: true }],
    });
    expect(await blobRow(client)).toEqual(blob);

    // Without the blob, only the tables can answer the second read.
    await client.execute('DELETE FROM sessions');
    expect((await load(store, 'legacy-1')).session).toEqual(first.session);
  });

  test('saves a change to an imported Postponement in the tables only', async () => {
    const { store, client } = memoryStore();
    await seedStaleRow({ store, client }, 'legacy-1', legacySession());
    const blob = await blobRow(client);
    const { session, loaded } = await load(store, 'legacy-1');

    await store.save({ ...session, name: 'renamed' }, loaded);

    expect((await load(store, 'legacy-1')).session.name).toBe('renamed');
    expect(await blobRow(client)).toEqual(blob);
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

describe('Import of a stored blob', () => {
  function spyOnLog(level: 'info' | 'warn'): MockInstance {
    const spy = vi.spyOn(logger, level).mockReturnValue();
    onTestFinished(() => {
      spy.mockRestore();
    });
    return spy;
  }

  /** A store whose only Postponement is a blob in the current shape. */
  async function storeWithBlob(
    session: Postponement,
  ): Promise<{ store: SqliteSessionStore; client: Client }> {
    const memory = memoryStore();
    await seedStaleRow(memory, session.id, { ...session }, CURRENT_SCHEMA_VERSION);
    return memory;
  }

  const anna = aPlayer({ id: 'pl-1', name: 'Anna' });
  const secondAnna = aPlayer({ id: 'pl-2', name: 'anna' });
  const date = aProposedDate({ id: 'pd-1' });
  const vote = aVote({ id: 'v-1', proposedDateId: 'pd-1', participantId: 'pl-1', type: 'Yes' });

  const REPAIRS: {
    name: string;
    stored: Partial<Postponement>;
    expected: Partial<Postponement>;
    logged: { repair: string; partId: string | number }[];
  }[] = [
    {
      name: 'An existing Postponement holds two Players with one name',
      stored: {
        players: [anna, secondAnna],
        proposedDates: [date],
        votes: [vote, { ...vote, id: 'v-2', participantId: 'pl-2', type: 'No' }],
      },
      expected: {
        players: [anna, { ...secondAnna, name: 'anna (2)' }],
        votes: [vote, { ...vote, id: 'v-2', participantId: 'pl-2', type: 'No' }],
      },
      logged: [{ repair: 'player-renamed', partId: 'pl-2' }],
    },
    {
      name: 'a Vote without its Player or its Proposed Date is dropped',
      stored: {
        players: [anna],
        proposedDates: [date],
        votes: [
          { ...vote, id: 'v-8', participantId: 'gone' },
          vote,
          { ...vote, id: 'v-9', proposedDateId: 'gone' },
        ],
      },
      expected: { votes: [vote] },
      logged: [
        { repair: 'orphan-vote-dropped', partId: 'v-8' },
        { repair: 'orphan-vote-dropped', partId: 'v-9' },
      ],
    },
    {
      name: 'of several Votes by one Participant on one date the last is kept',
      stored: {
        players: [anna],
        proposedDates: [date],
        votes: [vote, { ...vote, id: 'v-2', type: 'No' }],
      },
      expected: { votes: [{ ...vote, id: 'v-2', type: 'No' }] },
      logged: [{ repair: 'duplicate-vote-dropped', partId: 'v-1' }],
    },
    {
      name: 'of several Venues with one number the first is kept',
      stored: { venues: [aVenue({ venueNumber: 1, name: 'A' }), aVenue({ venueNumber: 1 })] },
      expected: { venues: [aVenue({ venueNumber: 1, name: 'A' })] },
      logged: [{ repair: 'duplicate-venue-dropped', partId: 1 }],
    },
  ];

  for (const { name, stored, expected, logged } of REPAIRS) {
    test(name, async () => {
      const { store } = await storeWithBlob(aSession(stored));
      const warn = spyOnLog('warn');

      const { session } = await load(store, 'test-session');

      expect(session).toEqual({ ...aSession(stored), ...expected });
      expect(warn.mock.calls.map(([fields]) => fields as unknown)).toEqual(
        logged.map((repair) => ({ operation: 'import', sessionId: 'test-session', ...repair })),
      );

      // The next read comes from the tables: same content, nothing left to repair.
      expect((await load(store, 'test-session')).session).toEqual(session);
      expect(warn).toHaveBeenCalledTimes(logged.length);
    });
  }

  test('a confirmed date without its Proposed Date is dropped', async () => {
    const { store } = await storeWithBlob(aSession({ confirmedProposedDateId: 'gone' }));
    const warn = spyOnLog('warn');

    const { session } = await load(store, 'test-session');

    expect(session).not.toHaveProperty('confirmedProposedDateId');
    expect(warn.mock.calls.map(([fields]) => fields as unknown)).toEqual([
      {
        operation: 'import',
        sessionId: 'test-session',
        repair: 'confirmed-date-dropped',
        partId: 'gone',
      },
    ]);
  });

  test('a blob the tables take as it is needs no repair', async () => {
    const { store } = await storeWithBlob(fullSession());
    const warn = spyOnLog('warn');

    expect((await load(store, 'full-1')).session).toEqual(fullSession());

    expect(warn).not.toHaveBeenCalled();
  });

  test('two simultaneous first reads resolve to one Postponement', async () => {
    const { store, client } = await storeWithBlob(fullSession());
    const info = spyOnLog('info');
    const warn = spyOnLog('warn');

    const reads = await Promise.all([load(store, 'full-1'), load(store, 'full-1')]);

    expect(reads.map(({ session }) => session)).toEqual([fullSession(), fullSession()]);
    const { rows } = await client.execute(
      `SELECT (SELECT count(*) FROM postponement) AS postponements,
        (SELECT count(*) FROM player) AS players, (SELECT count(*) FROM vote) AS votes`,
    );
    expect(rows).toMatchObject([{ postponements: 1, players: 2, votes: 2 }]);
    // One of them lost the race, which is no problem worth a warning.
    expect(info).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ operation: 'import', sessionId: 'full-1' }),
      expect.any(String),
    );
    expect(warn).not.toHaveBeenCalled();
  });

  test('a refused import that no rival explains is an error, not a missing Postponement', async () => {
    const { store } = await storeWithBlob(aSession({ players: [anna, { ...anna, name: 'Ben' }] }));
    const warn = spyOnLog('warn');

    await expect(store.get('test-session')).rejects.toMatchObject({
      name: 'ConflictError',
      cause: { message: expect.stringContaining('player.id, player.postponement_id') },
    });

    expect(warn).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ operation: 'import', sessionId: 'test-session' }),
      expect.any(String),
    );
  });

  test('another database error during the import surfaces as it is', async () => {
    const { store, client } = await storeWithBlob(aSession());
    const busy = new LibsqlError('database is locked', 'SQLITE_BUSY');
    const batch = client.batch.bind(client);
    vi.spyOn(client, 'batch').mockImplementationOnce(batch).mockRejectedValueOnce(busy);

    await expect(store.get('test-session')).rejects.toBe(busy);
  });

  test('a blob filed under another id than its own is an error', async () => {
    const memory = memoryStore();
    await seedStaleRow(memory, 'row-id', { ...aSession() }, CURRENT_SCHEMA_VERSION);

    await expect(memory.store.get('row-id')).rejects.toThrow(
      'Postponement row-id: not in the tables after its import; its blob holds the id test-session',
    );
  });
});
