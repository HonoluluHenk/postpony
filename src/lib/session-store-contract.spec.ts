import { createClient } from '@libsql/client';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import { DEFAULT_MATCH_FORMAT, type Postponement } from './models';
import {
  type SessionStore,
  type StoredSession,
  MemorySessionStore,
  SqliteSessionStore,
} from './session-store';

/**
 * Every behavior the two SessionStore implementations must share: the guarded
 * save, `create`, and migrate-once. ADR-0028 keeps both stores behind
 * one seam, so a divergence here is a bug, not a store detail.
 */
interface Harness {
  store: SessionStore;

  /** Seeds a raw row as an older release wrote it; `schemaVersion` defaults to 0 (pre-migration). */
  seedStale(id: string, raw: Record<string, unknown>, schemaVersion?: number): Promise<void>;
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

function tempDbUrl(): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'postpony-'));
  return `file:${path.join(dir, 'contract.db')}`;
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

async function load(store: SessionStore, id: string): Promise<StoredSession> {
  const stored = await store.get(id);
  if (!stored) {
    throw new Error(`expected ${id} to be readable`);
  }
  return stored;
}

function runStoreContract(name: string, makeHarness: () => Promise<Harness>): void {
  describe(`SessionStore contract: ${name}`, () => {
    test('creates a Postponement that reads back unchanged', async () => {
      const { store } = await makeHarness();

      await store.create(currentSession());

      expect((await load(store, 'current-1')).session).toEqual(currentSession());
    });

    test('refuses to create over an existing id and keeps the stored Postponement', async () => {
      const { store } = await makeHarness();
      await store.create(currentSession());

      await expect(
        store.create({ ...currentSession(), name: 'second create' }),
      ).rejects.toMatchObject({ name: 'ConflictError', status: 409 });

      expect((await load(store, 'current-1')).session.name).toBe('Current Session');
    });

    test('rejects a save that lost the race and keeps the rival write', async () => {
      const { store } = await makeHarness();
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
      const { store } = await makeHarness();
      await store.create(currentSession());

      for (const name of ['first write', 'second write']) {
        const { session, loaded } = await load(store, 'current-1');
        await store.save({ ...session, name }, loaded);
        expect((await load(store, 'current-1')).session.name).toBe(name);
      }
    });

    test('rejects a save of a Postponement the store does not hold, and does not insert it', async () => {
      const { store: origin } = await makeHarness();
      await origin.create(currentSession());
      const { session, loaded } = await load(origin, 'current-1');
      const { store } = await makeHarness();

      await expect(store.save(session, loaded)).rejects.toMatchObject({ name: 'ConflictError' });

      await expect(store.get('current-1')).resolves.toBeUndefined();
    });

    test('migrates a stale row without counting it as a change', async () => {
      const harness = await makeHarness();
      await harness.seedStale('legacy-1', staleSession());

      const first = await load(harness.store, 'legacy-1');
      expect(first.session.status).toBe('Voting');
      expect(first.session.proposedDates).toEqual([]);

      // Second read parses the migrated shape straight (idempotent).
      const second = await load(harness.store, 'legacy-1');
      expect(second.session).toEqual(first.session);

      // The state loaded by the migrating read still wins; the next save on the same one loses.
      await harness.store.save(first.session, first.loaded);
      await expect(harness.store.save(second.session, second.loaded)).rejects.toMatchObject({
        name: 'ConflictError',
      });
    });

    test('rejects a stored row that does not have the Postponement shape, naming the session and field', async () => {
      const harness = await makeHarness();
      await harness.seedStale('broken-1', { ...staleSession('broken-1'), players: 'not a list' });

      await expect(harness.store.get('broken-1')).rejects.toMatchObject({
        name: 'InternalError',
        message: expect.stringMatching(/broken-1.*players/),
      });
    });

    for (const shape of LEGACY_ROW_SHAPES) {
      test(`loads a legacy v0 row: ${shape.name}`, async () => {
        const harness = await makeHarness();
        await harness.seedStale('legacy-1', shape.raw(staleSession()));

        const stored = await harness.store.get('legacy-1');
        if (!stored) {
          throw new Error('expected the seeded row to be readable');
        }
        shape.check(stored.session);
      });

      test(`loads a legacy v1 row: ${shape.name}`, async () => {
        const harness = await makeHarness();
        await harness.seedStale('legacy-1', shape.raw({ ...currentSession('legacy-1') }), 1);

        const stored = await harness.store.get('legacy-1');
        if (!stored) {
          throw new Error('expected the seeded row to be readable');
        }
        shape.check(stored.session);
        // The repaired row is persisted: the next read gets the same session.
        expect((await harness.store.get('legacy-1'))?.session).toEqual(stored.session);
      });
    }

    test('a row without an id or clubId reads as undefined', async () => {
      const harness = await makeHarness();
      await harness.seedStale('no-club', { id: 'no-club', name: 'no clubId' });

      await expect(harness.store.get('no-club')).resolves.toBeUndefined();
    });

    test('a missing id reads as undefined', async () => {
      const { store } = await makeHarness();
      await expect(store.get('missing')).resolves.toBeUndefined();
    });
  });
}

runStoreContract('SqliteSessionStore', async (): Promise<Harness> => {
  const url = tempDbUrl();
  const store = new SqliteSessionStore(url);
  await store.migrate();
  return {
    store,
    seedStale: async (id, raw, schemaVersion = 0): Promise<void> => {
      await createClient({ url }).execute({
        sql: 'INSERT INTO sessions (id, club_id, version, schema_version, data) VALUES (?, ?, ?, ?, ?)',
        args: [id, String(raw['clubId']), 0, schemaVersion, JSON.stringify(raw)],
      });
    },
  };
});

runStoreContract('MemorySessionStore', (): Promise<Harness> => {
  const store = new MemorySessionStore();
  return Promise.resolve({
    store,
    seedStale: (id, raw, schemaVersion = 0): Promise<void> => {
      store.seedStaleRow(id, raw, schemaVersion);
      return Promise.resolve();
    },
  });
});
