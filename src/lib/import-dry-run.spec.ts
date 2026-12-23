import { type Client, createClient } from '@libsql/client';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { beforeEach, describe, expect, onTestFinished, test, vi } from 'vitest';
import { aPlayer, aSession } from './__test-utils__/builders';
import { importDryRun } from './import-dry-run';
import { logger } from './logger';
import { CURRENT_SCHEMA_VERSION } from './session-store-legacy';

const SECRET = 'opponent-captain-pw';

/** A source database file with the `sessions` table of a release before the schema steps. */
async function sourceDatabase(
  versionColumns = `version INTEGER NOT NULL DEFAULT 0,
    schema_version INTEGER NOT NULL DEFAULT ${String(CURRENT_SCHEMA_VERSION)},`,
): Promise<{ client: Client; file: string }> {
  const dir = mkdtempSync(path.join(tmpdir(), 'postpony-dry-run-'));
  const file = path.join(dir, 'source.db');
  const client = createClient({ url: `file:${file}` });
  onTestFinished(() => {
    client.close();
    rmSync(dir, { recursive: true });
  });
  await client.execute(
    `CREATE TABLE sessions (id TEXT PRIMARY KEY, club_id TEXT NOT NULL, ${versionColumns} data TEXT NOT NULL)`,
  );
  return { client, file };
}

async function seed(client: Client, id: string, data: string): Promise<void> {
  await client.execute({
    sql: "INSERT INTO sessions (id, club_id, data) VALUES (?, 'test-club', ?)",
    args: [id, data],
  });
}

function blob(id: string, overrides: Parameters<typeof aSession>[0] = {}): string {
  return JSON.stringify(aSession({ id, ...overrides }));
}

async function run(client: Client): Promise<{ exitCode: number; lines: string[] }> {
  const lines: string[] = [];
  const exitCode = await importDryRun(client, (line) => {
    lines.push(line);
  });
  return { exitCode, lines };
}

const twoAnnas = [aPlayer({ id: 'pl-1', name: 'Anna' }), aPlayer({ id: 'pl-2', name: 'Anna' })];

describe('importDryRun', () => {
  beforeEach(() => {
    const warn = vi.spyOn(logger, 'warn').mockReturnValue();
    return (): void => {
      warn.mockRestore();
    };
  });

  test('reports each blob and leaves the source database as it is', async () => {
    const { client, file } = await sourceDatabase();
    await seed(client, 'clean', blob('clean'));
    await seed(client, 'repairable', blob('repairable', { players: twoAnnas }));
    await seed(client, 'misshapen', JSON.stringify({ ...aSession(), status: 'Unknown' }));
    await seed(
      client,
      'refused',
      blob('refused', { players: [aPlayer({ id: 'pl-1', name: 'A' }), aPlayer({ id: 'pl-1' })] }),
    );
    await seed(client, 'no-club', JSON.stringify({ id: 'no-club' }));
    const before = readFileSync(file);

    const { exitCode, lines } = await run(client);

    expect(lines).toEqual([
      'repaired  repairable: player-renamed pl-2',
      'FAILED    misshapen: Session misshapen: stored data does not match the Postponement shape at status',
      expect.stringMatching(/^FAILED {4}refused: .*UNIQUE constraint failed: player\.id/),
      'absent    no-club: no usable id or clubId in the blob; it reads as not found',
      '5 blobs: 1 clean, 1 repaired, 1 absent, 2 failed',
    ]);
    expect(exitCode).toBe(1);
    expect(readFileSync(file).equals(before)).toBe(true);
  });

  test('exits with 0 when every blob can be imported', async () => {
    const { client } = await sourceDatabase();
    await seed(client, 'clean', blob('clean'));
    await seed(client, 'repairable', blob('repairable', { players: twoAnnas }));

    const { exitCode, lines } = await run(client);

    expect(exitCode).toBe(0);
    expect(lines.at(-1)).toBe('2 blobs: 1 clean, 1 repaired, 0 absent, 0 failed');
  });

  test('never quotes the stored data of a broken blob', async () => {
    const { client } = await sourceDatabase();
    await seed(client, 'broken', `"${SECRET}" is no JSON`);

    const { exitCode, lines } = await run(client);

    expect(exitCode).toBe(1);
    expect(lines[0]).toMatch(/^FAILED {4}broken: broken JSON/);
    expect(lines.join('\n')).not.toContain(SECRET);
  });

  test('reads a table from before the version columns as legacy blobs', async () => {
    const { client, file } = await sourceDatabase('');
    const { checkTimes: _checkTimes, venues: _venues, ...legacy } = aSession({ id: 'legacy' });
    await seed(client, 'legacy', JSON.stringify(legacy));
    const before = readFileSync(file);

    const { exitCode, lines } = await run(client);

    expect(lines).toEqual(['1 blobs: 1 clean, 0 repaired, 0 absent, 0 failed']);
    expect(exitCode).toBe(0);
    expect(readFileSync(file).equals(before)).toBe(true);
  });

  test('reads past one page of rows', async () => {
    const { client } = await sourceDatabase();
    await client.batch(
      Array.from({ length: 101 }, (_, index) => ({
        sql: "INSERT INTO sessions (id, club_id, data) VALUES (?, 'test-club', '{}')",
        args: [`row-${String(index)}`],
      })),
      'write',
    );

    const { lines } = await run(client);

    expect(lines.at(-1)).toBe('101 blobs: 0 clean, 0 repaired, 101 absent, 0 failed');
  });

  test('fails on a database without the sessions table', async () => {
    const client = createClient({ url: ':memory:' });

    const { exitCode, lines } = await run(client);

    expect(lines).toEqual(['FAILED    the database has no table sessions: is APP_DB_URL right?']);
    expect(exitCode).toBe(1);
  });
});
