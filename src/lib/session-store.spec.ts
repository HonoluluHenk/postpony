import { createClient } from '@libsql/client';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import { aProposedDate, aSession } from './__test-utils__/builders';
import { DEFAULT_MATCH_FORMAT, type Postponement } from './models';
import {
  CURRENT_SCHEMA_VERSION,
  MemorySessionStore,
  normalize,
  SqliteSessionStore,
} from './session-store';

function tempDbUrl(): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'postpony-'));
  return `file:${path.join(dir, 'test.db')}`;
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

/** Seeds a v0-schema row exactly as a pre-migration write would look. */
async function seedStaleSqlite(url: string, raw: Record<string, unknown>): Promise<void> {
  const client = createClient({ url });
  await client.execute({
    sql: 'INSERT INTO sessions (id, club_id, version, schema_version, data) VALUES (?, ?, ?, ?, ?)',
    args: [String(raw['id']), String(raw['clubId']), 0, 0, JSON.stringify(raw)],
  });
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
    const url = tempDbUrl();
    const store = new SqliteSessionStore(url);
    await store.migrate();

    const info = await createClient({ url }).execute('PRAGMA table_info(sessions)');
    const columns = (info.rows as Record<string, unknown>[]).map((row) => String(row['name']));
    expect(columns).toEqual(
      expect.arrayContaining(['id', 'club_id', 'version', 'schema_version', 'data']),
    );
  });

  test('upgrades a pre-existing-shape table by adding the version columns', async () => {
    const url = tempDbUrl();
    const client = createClient({ url });
    await client.execute(
      'CREATE TABLE sessions (id TEXT PRIMARY KEY, club_id TEXT NOT NULL, data TEXT NOT NULL)',
    );

    const store = new SqliteSessionStore(url);
    await store.migrate();

    const info = await client.execute('PRAGMA table_info(sessions)');
    const columns = (info.rows as Record<string, unknown>[]).map((row) => String(row['name']));
    expect(columns).toEqual(expect.arrayContaining(['version', 'schema_version']));
    // Existing rows must NOT be stamped current: a legacy blob must still migrate.
    const stale = legacySession();
    await client.execute({
      sql: 'INSERT INTO sessions (id, club_id, data) VALUES (?, ?, ?)',
      args: [String(stale['id']), String(stale['clubId']), JSON.stringify(stale)],
    });
    const stored = await store.get(stale['id'] as string);
    expect(stored?.session.status).toBe('Voting');
    expect(stored?.session.proposedDates[0]?.votable).toBe(true);
  });

  test('migrate() is idempotent', async () => {
    const url = tempDbUrl();
    const store = new SqliteSessionStore(url);
    await store.migrate();
    await store.migrate();
  });
});

describe('SqliteSessionStore', () => {
  test.each([
    ['only the home team', { home: [{ opponent: 'Port', start: '2026-09-01T19:00' }] }],
    ['only the away team', { away: [] }],
  ])('keeps a date checked for %s as it is', async (_case, clashes) => {
    const store = new SqliteSessionStore(tempDbUrl());
    await store.migrate();
    const session = aSession({ proposedDates: [aProposedDate({ clashes })] });
    await store.save(session, 0);

    const loaded = await store.get(session.id);

    expect(loaded?.session.proposedDates[0]?.clashes).toStrictEqual(clashes);
  });

  test('builds a remote (non-file) client lazily and surfaces a bad URL at first use', async () => {
    const store = new SqliteSessionStore('libsql://db.invalid?unknown=1');

    await expect(store.get('any')).rejects.toThrow(/URL_PARAM_NOT_SUPPORTED/);
  });

  test('migrates a stale row once on get and persists it', async () => {
    const url = tempDbUrl();
    const store = new SqliteSessionStore(url);
    await store.migrate();
    await seedStaleSqlite(url, legacySession());

    const stored = await store.get('legacy-1');

    expect(stored?.session.status).toBe('Voting');
    expect(stored?.session.organizerTeam).toBe('home');
    expect(stored?.session.reopenCount).toBe(0);
    expect(stored?.session.proposedDates[0]?.votable).toBe(true);

    const client = createClient({ url });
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

  test('reads a migrated row straight on the second get', async () => {
    const url = tempDbUrl();
    const store = new SqliteSessionStore(url);
    await store.migrate();
    await seedStaleSqlite(url, legacySession());

    await store.get('legacy-1');
    const second = await store.get('legacy-1');

    expect(second?.session.status).toBe('Voting');
    expect(second?.version).toBe(0);
  });

  test('returns undefined for a missing id', async () => {
    const store = new SqliteSessionStore(tempDbUrl());
    await store.migrate();

    await expect(store.get('missing')).resolves.toBeUndefined();
  });

  test('treats corrupt session data (missing id/clubId) as absent', async () => {
    const url = tempDbUrl();
    const store = new SqliteSessionStore(url);
    await store.migrate();
    const raw = createClient({ url });
    await raw.execute({
      sql: 'INSERT INTO sessions (id, club_id, data) VALUES (?, ?, ?)',
      args: ['x', 'club-x', JSON.stringify({ name: 'no id or clubId' })],
    });

    await expect(store.get('x')).resolves.toBeUndefined();
  });

  test('keeps a fresh row version 0 and bumps it on each real write', async () => {
    const store = new SqliteSessionStore(tempDbUrl());
    await store.migrate();

    const session = currentSession('v-1');
    await store.save(session, 0);
    expect((await store.get('v-1'))?.version).toBe(0);
    await store.save({ ...session, name: 'second write' }, 0);
    expect((await store.get('v-1'))?.session.name).toBe('second write');
    expect((await store.get('v-1'))?.version).toBe(1);
  });

  test('round-trips a Proposed Date venue occupancy limit', async () => {
    const store = new SqliteSessionStore(tempDbUrl());
    await store.migrate();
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

    await store.save(session, 0);

    expect((await store.get(session.id))?.session.proposedDates[0]?.venueOccupancyLimit).toBe(2);
  });
});

describe('Rows stored before schema version 3', () => {
  test.each([2, 3])('drops the retired stale mark of a schema-version-%i row', async (version) => {
    const store = new MemorySessionStore();
    store.seedStaleRow('test-session', { ...aSession(), clashDataStale: true }, version);

    const stored = await store.get('test-session');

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
  ): Promise<{ store: MemorySessionStore; session: Postponement | undefined }> {
    const store = new MemorySessionStore();
    store.seedStaleRow('test-session', versionTwoBlob(overrides), 2);
    return { store, session: (await store.get('test-session'))?.session };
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
    const store = new MemorySessionStore();
    await store.save(aSession({ checkTimes: { venueOccupancy: 'yesterday' } }), 0);

    await expect(store.get('test-session')).rejects.toThrow(
      'Session test-session: stored data does not match the Postponement shape at checkTimes.venueOccupancy',
    );
  });
});

describe('MemorySessionStore.migrate', () => {
  test('needs no schema setup and leaves stored sessions readable', async () => {
    const store = new MemorySessionStore();
    await store.save(currentSession(), 0);

    await store.migrate();

    expect((await store.get('current-1'))?.session).toEqual(currentSession());
  });
});

describe('MemorySessionStore.get', () => {
  test('returns a current-shaped session unchanged on read', async () => {
    const store = new MemorySessionStore();
    await store.save(currentSession(), 0);

    const stored = await store.get('current-1');

    expect(stored?.session).toEqual(currentSession());
    expect(stored?.version).toBe(0);
  });

  test('migrates a seeded stale row on get without bumping version', async () => {
    const store = new MemorySessionStore();
    store.seedStaleRow('legacy-1', legacySession());

    const stored = await store.get('legacy-1');

    expect(stored?.session.status).toBe('Voting');
    expect(stored?.session.proposedDates[0]?.votable).toBe(true);
    expect(stored?.version).toBe(0);
  });
});
