import { type Client, createClient } from '@libsql/client';
import type { Postponement } from '../models';
import { SqliteSessionStore } from '../session-store';

/**
 * An in-memory database as the release before schema step 3 left it: the tables, `sessions`
 * and the markers of steps 1 and 2. `inTables` are in the tables only, `moved` in the tables
 * and still in `sessions`, `unmoved` in `sessions` only.
 */
export async function previousReleaseDatabase(stored: {
  readonly inTables?: readonly Postponement[];
  readonly moved?: readonly Postponement[];
  readonly unmoved?: readonly Postponement[];
}): Promise<Client> {
  const { inTables = [], moved = [], unmoved = [] } = stored;
  const client = createClient({ url: ':memory:' });
  const store = new SqliteSessionStore(client);
  await store.migrate();
  for (const session of [...inTables, ...moved]) {
    await store.create(session);
  }
  await client.batch(
    [
      'DELETE FROM schema_migration WHERE step > 2',
      `CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, club_id TEXT NOT NULL,
        version INTEGER NOT NULL DEFAULT 0, schema_version INTEGER NOT NULL DEFAULT 3, data TEXT NOT NULL)`,
      ...[...moved, ...unmoved].map((session) => ({
        sql: 'INSERT INTO sessions (id, club_id, data) VALUES (?, ?, ?)',
        args: [session.id, session.clubId, JSON.stringify(session)],
      })),
    ],
    'write',
  );
  return client;
}
