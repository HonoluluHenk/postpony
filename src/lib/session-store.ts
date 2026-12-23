import {
  type Client,
  createClient as createWebClient,
  type InStatement,
  LibsqlError,
} from '@libsql/client/web';
import { ConflictError, InternalError } from './errors';
import { logger } from './logger';
import type { Postponement } from './models';
import { type ImportRepair, readBlob, repairForTables } from './session-store-legacy';
import {
  changeStatements,
  insertStatements,
  type LoadedPostponement,
  readPostponement,
} from './session-store-rows';
import { applyMigrations } from './session-store-schema';

/**
 * What a store remembers of a Postponement it read, handed back to `save` to detect a
 * rival write. Opaque: the private field keeps callers from reading or imitating it, and
 * only the type is exported, so only a store constructs one.
 */
class LoadedState {
  readonly #contents: LoadedPostponement;

  constructor(contents: LoadedPostponement) {
    this.#contents = contents;
  }

  static contentsOf(loaded: LoadedState): LoadedPostponement {
    return loaded.#contents;
  }
}

export type { LoadedState };

/** A Postponement as read from the store, with the state `save` needs back. */
export interface StoredSession {
  readonly session: Postponement;
  readonly loaded: LoadedState;
}

export interface SessionStore {
  migrate(): Promise<void>;

  get(id: string): Promise<StoredSession | undefined>;

  /** Inserts a new Postponement; throws `ConflictError` when its id is already stored. */
  create(session: Postponement): Promise<void>;

  /**
   * Writes what differs between `loaded` and `session`, all of it or nothing; no difference,
   * no write. Throws `ConflictError` on a lost race or when it is no longer stored.
   */
  save(session: Postponement, loaded: LoadedState): Promise<void>;
}

// `file:` and `:memory:` use the Node client; `libsql://` (Turso) uses the web client,
// which also runs on Cloudflare Workers. The web client is a static import so it ships
// with the Worker.
async function openClient(url: string, authToken: string | undefined): Promise<Client> {
  const clientConfig = { url, ...(authToken === undefined ? {} : { authToken }) };
  if (url.startsWith('file:') || url === ':memory:') {
    // ponytail: node client is for dev (file: URLs) and specs (:memory:) only.
    // Non-literal specifier keeps it out of the Cloudflare Worker bundle — this
    // branch is never reached on the Worker (which uses libsql:// Turso URLs).
    const nodeMod = '@libsql/client';
    // A non-literal import() is typed `any`; the specifier above names the module.
    // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- see above
    const mod = (await import(nodeMod)) as typeof import('@libsql/client');
    return mod.createClient(clientConfig);
  }
  return createWebClient(clientConfig);
}

function isRefusal(error: unknown): error is LibsqlError {
  return error instanceof LibsqlError && error.code.startsWith('SQLITE_CONSTRAINT');
}

/**
 * Logs a refused constraint and makes it the `ConflictError` to throw. The log names the
 * constraint; a libSQL constraint message holds table and column names, never the values.
 */
function conflictOf(
  operation: 'create' | 'save' | 'import',
  sessionId: string,
  refusal: LibsqlError,
): ConflictError {
  // `extendedCode` is missing over HTTP (Turso); there only the message names the constraint.
  logger.warn(
    { operation, sessionId, error: refusal.message, extendedCode: refusal.extendedCode },
    'Postponement write refused by the database',
  );
  return new ConflictError(undefined, { cause: refusal });
}

/**
 * Runs the statements all or none. A refused constraint, the conflict guard's included, is the
 * trace of a lost race and becomes a `ConflictError` (ADR-0033).
 */
async function writeBatch(
  client: Client,
  operation: 'create' | 'save',
  sessionId: string,
  statements: InStatement[],
): Promise<void> {
  try {
    await client.batch(statements, 'write');
  } catch (error) {
    throw isRefusal(error) ? conflictOf(operation, sessionId, error) : error;
  }
}

/** A Postponement moved from its blob into the tables, as they hold it now. */
export interface ImportedPostponement {
  readonly found: LoadedPostponement;
  readonly repairs: readonly ImportRepair[];
}

/**
 * Copies a Postponement stored as a blob by an older release into the tables, repaired where
 * they would refuse it; the blob stays as it is. `undefined` when there is none. Exported for
 * the dry run (`import-dry-run.ts`) only.
 */
export async function importBlob(
  client: Client,
  id: string,
): Promise<ImportedPostponement | undefined> {
  const stored = await readBlob(client, id);
  if (!stored) {
    return undefined;
  }
  const { session, repairs } = repairForTables(stored);
  try {
    await client.batch(insertStatements(session), 'write');
  } catch (error) {
    if (!isRefusal(error)) {
      throw error;
    }
    // Refused because a simultaneous first read imported it meanwhile? Then the tables hold it.
    const rival = await readPostponement(client, id);
    if (!rival) {
      throw conflictOf('import', id, error);
    }
    logger.info(
      { operation: 'import', sessionId: id, error: error.message },
      'Postponement already imported by a simultaneous read',
    );
    return { found: rival, repairs: [] };
  }
  const found = await readPostponement(client, id);
  if (!found) {
    throw new InternalError(
      `Postponement ${id}: not in the tables after its import; its blob holds the id ${session.id}`,
    );
  }
  return { found, repairs };
}

/** Imports a Postponement on its first read and logs what had to be repaired. */
async function firstRead(client: Client, id: string): Promise<LoadedPostponement | undefined> {
  const imported = await importBlob(client, id);
  for (const repair of imported?.repairs ?? []) {
    logger.warn(
      { operation: 'import', sessionId: id, ...repair },
      'Stored Postponement repaired on import',
    );
  }
  return imported?.found;
}

export class SqliteSessionStore implements SessionStore {
  private readonly open: () => Promise<Client>;
  private client: Client | undefined;
  private migrated: Promise<Client> | undefined;

  /** `source` is a database URL (`file:`, `:memory:`, `libsql:`) or an already-open client. */
  constructor(source: string | Client, authToken?: string) {
    this.open =
      typeof source === 'string'
        ? (): Promise<Client> => openClient(source, authToken)
        : (): Promise<Client> => Promise.resolve(source);
  }

  async migrate(): Promise<void> {
    await this.migratedClient();
  }

  /** The client, once its schema is current. A failed migration is forgotten, so the next call retries. */
  private migratedClient(): Promise<Client> {
    this.migrated ??= this.openAndMigrate().catch((error: unknown) => {
      this.migrated = undefined;
      throw error;
    });
    return this.migrated;
  }

  private async openAndMigrate(): Promise<Client> {
    this.client ??= await this.open();
    await applyMigrations(this.client);
    return this.client;
  }

  async get(id: string): Promise<StoredSession | undefined> {
    const client = await this.migratedClient();
    const found = (await readPostponement(client, id)) ?? (await firstRead(client, id));
    return found && { session: found.session, loaded: new LoadedState(found) };
  }

  async create(session: Postponement): Promise<void> {
    const client = await this.migratedClient();
    await writeBatch(client, 'create', session.id, insertStatements(session));
  }

  async save(session: Postponement, loaded: LoadedState): Promise<void> {
    const statements = changeStatements(LoadedState.contentsOf(loaded), session);
    if (statements.length === 0) {
      return;
    }
    const client = await this.migratedClient();
    await writeBatch(client, 'save', session.id, statements);
  }
}
