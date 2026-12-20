import { createClient } from '@libsql/client';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, test } from 'vitest';
import { DEFAULT_MATCH_FORMAT, type Postponement } from './models';
import { type SessionStore, MemorySessionStore, SqliteSessionStore } from './session-store';

/**
 * Every behavior the two SessionStore implementations must share: the guarded
 * save, the version counter, and migrate-once. ADR-0028 keeps both stores behind
 * one seam, so a divergence here is a bug, not a store detail.
 */
interface Harness {
  store: SessionStore;
  seedStale(id: string, raw: Record<string, unknown>): Promise<void>;
}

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

function runStoreContract(name: string, makeHarness: () => Promise<Harness>): void {
  describe(`SessionStore contract: ${name}`, () => {
    test('rejects a guarded save that lost a version race', async () => {
      const {store} = await makeHarness();
      const session = currentSession();

      await store.save(session, 0);
      await store.save({...session, name: 'second writer'}, 0);

      await expect(store.save({...session, name: 'stale writer'}, 0))
        .rejects
        .toMatchObject({name: 'ConflictError', status: 409});
    });

    test('increments version on real writes only', async () => {
      const {store} = await makeHarness();
      const session = currentSession();

      await store.save(session, 0);
      expect((await store.get(session.id))?.version)
        .toBe(0);

      await store.save({...session, name: 'real write 1'}, 0);
      expect((await store.get(session.id))?.session.name)
        .toBe('real write 1');
      expect((await store.get(session.id))?.version)
        .toBe(1);

      await store.save({...session, name: 'real write 2'}, 1);
      expect((await store.get(session.id))?.version)
        .toBe(2);
    });

    test('migrates a stale row once and never touches its version', async () => {
      const harness = await makeHarness();
      await harness.seedStale('legacy-1', staleSession());

      const first = await harness.store.get('legacy-1');
      expect(first?.session.status)
        .toBe('Voting');
      expect(first?.session.proposedDates)
        .toEqual([]);
      expect(first?.version)
        .toBe(0);

      // Second read parses the migrated shape straight (idempotent).
      const second = await harness.store.get('legacy-1');
      expect(second?.session.status)
        .toBe('Voting');
      expect(second?.version)
        .toBe(0);
      if (!second) {
        throw new Error('expected the seeded row to be readable');
      }

      // The migration consumed no version: a save at 0 still wins the race.
      await harness.store.save(second.session, 0);
      expect((await harness.store.get('legacy-1'))?.version)
        .toBe(1);
    });

    test('rejects a stored row that does not have the Postponement shape, naming the session and field', async () => {
      const harness = await makeHarness();
      await harness.seedStale('broken-1', {...staleSession('broken-1'), players: 'not a list'});

      await expect(harness.store.get('broken-1'))
        .rejects
        .toMatchObject({
          name: 'InternalError',
          message: expect.stringMatching(/broken-1.*players/),
        });
    });

    test('a missing id reads as undefined', async () => {
      const {store} = await makeHarness();
      await expect(store.get('missing'))
        .resolves
        .toBeUndefined();
    });
  });
}

runStoreContract('SqliteSessionStore', async (): Promise<Harness> => {
  const url = tempDbUrl();
  const store = new SqliteSessionStore(url);
  await store.migrate();
  return {
    store,
    seedStale: async (id, raw): Promise<void> => {
      await createClient({url}).execute({
        sql: 'INSERT INTO sessions (id, club_id, version, schema_version, data) VALUES (?, ?, ?, ?, ?)',
        args: [id, String(raw['clubId']), 0, 0, JSON.stringify(raw)],
      });
    },
  };
});

runStoreContract('MemorySessionStore', (): Promise<Harness> => {
  const store = new MemorySessionStore();
  return Promise.resolve({
    store,
    seedStale: (id, raw): Promise<void> => {
      store.seedStaleRow(id, raw);
      return Promise.resolve();
    },
  });
});