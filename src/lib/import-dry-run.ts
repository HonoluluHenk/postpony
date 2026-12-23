import { type Client, createClient } from '@libsql/client';
import * as v from 'valibot';
import { AppError } from './errors';
import { type ImportedPostponement, importBlob } from './session-store';
import { applyMigrations } from './session-store-schema';

// Node only, for `npm run db:import-dry-run`: the app must not import this file, or the Node
// client above ends up in the Worker bundle.

const PAGE_SIZE = 100;

const BlobRowSchema = v.object({
  position: v.number(),
  id: v.string(),
  schema_version: v.number(),
  data: v.string(),
});
type BlobRow = v.InferOutput<typeof BlobRowSchema>;

/**
 * Imports every blob of `source` into an in-memory database and prints what the import would
 * repair or fail on: ids and reasons, never stored values. Only reads from `source`. Returns
 * the exit code: 1 when a blob cannot be imported.
 */
export async function importDryRun(source: Client, print: (line: string) => void): Promise<0 | 1> {
  const { rows: columns } = await source.execute('PRAGMA table_info(sessions)');
  if (columns.length === 0) {
    print('FAILED    the database has no table sessions: is APP_DB_URL right?');
    return 1;
  }
  // The migration gives rows from before this column version 0 too.
  const schemaVersion = columns.some((column) => column['name'] === 'schema_version')
    ? 'schema_version'
    : '0';

  const counts = { clean: 0, repaired: 0, absent: 0, FAILED: 0 };
  for await (const row of storedBlobs(source, schemaVersion)) {
    const { outcome, details } = await tryImport(row);
    counts[outcome]++;
    for (const detail of details) {
      print(`${outcome.padEnd(8)}  ${row.id}: ${detail}`);
    }
  }
  const { clean, repaired, absent, FAILED: failed } = counts;
  print(
    `${clean + repaired + absent + failed} blobs: ${clean} clean, ${repaired} repaired, ${absent} absent, ${failed} failed`,
  );
  return failed === 0 ? 0 : 1;
}

async function* storedBlobs(source: Client, schemaVersion: string): AsyncGenerator<BlobRow> {
  let page: BlobRow[];
  let position = 0;
  do {
    const { rows } = await source.execute({
      sql: `SELECT rowid AS position, id, ${schemaVersion} AS schema_version, data
        FROM sessions WHERE rowid > ? ORDER BY rowid LIMIT ?`,
      args: [position, PAGE_SIZE],
    });
    page = v.parse(v.array(BlobRowSchema), rows);
    for (const row of page) {
      position = row.position;
      yield row;
    }
  } while (page.length === PAGE_SIZE);
}

interface ImportResult {
  readonly outcome: 'clean' | 'repaired' | 'absent' | 'FAILED';
  readonly details: readonly string[];
}

/** Runs the import a first read runs, in a database of its own. */
async function tryImport(row: BlobRow): Promise<ImportResult> {
  const target = createClient({ url: ':memory:' });
  try {
    await applyMigrations(target);
    await target.execute({
      sql: "INSERT INTO sessions (id, club_id, schema_version, data) VALUES (?, '', ?, ?)",
      args: [row.id, row.schema_version, row.data],
    });
    return resultOf(await importBlob(target, row.id));
  } catch (error) {
    return { outcome: 'FAILED', details: [reasonOf(error)] };
  } finally {
    target.close();
  }
}

function resultOf(imported: ImportedPostponement | undefined): ImportResult {
  if (!imported) {
    return {
      outcome: 'absent',
      details: ['no usable id or clubId in the blob; it reads as not found'],
    };
  }
  return {
    outcome: imported.repairs.length === 0 ? 'clean' : 'repaired',
    details: imported.repairs.map(({ repair, partId }) => `${repair} ${partId}`),
  };
}

/**
 * The app's own messages and the database's constraint messages name fields only. Any other
 * message may quote the blob (`JSON.parse` does), secrets included, so it is withheld.
 */
function reasonOf(error: unknown): string {
  if (error instanceof AppError) {
    return error.cause instanceof Error ? error.cause.message : error.message;
  }
  return 'broken JSON or an unexpected error (message withheld: it may quote the blob)';
}
