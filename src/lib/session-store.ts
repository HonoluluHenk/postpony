import {
  type Client,
  createClient as createWebClient,
  type InStatement,
  LibsqlError,
} from '@libsql/client/web';
import { ConflictError } from './errors';
import { logger } from './logger';
import type { Postponement } from './models';
import { readBlob } from './session-store-legacy';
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

/**
 * Runs the statements all or none. A refused constraint, the conflict guard's included, is the
 * trace of a lost race and becomes a `ConflictError` (ADR-0033). The log names the constraint;
 * a libSQL constraint message holds table and column names, never the values.
 */
async function writeBatch(
  client: Client,
  operation: 'create' | 'save' | 'import',
  sessionId: string,
  statements: InStatement[],
): Promise<void> {
  try {
    await client.batch(statements, 'write');
  } catch (error) {
    if (!(error instanceof LibsqlError) || !error.code.startsWith('SQLITE_CONSTRAINT')) {
      throw error;
    }
    // `extendedCode` is missing over HTTP (Turso); there only the message names the constraint.
    logger.warn(
      { operation, sessionId, error: error.message, extendedCode: error.extendedCode },
      'Postponement write refused by the database',
    );
    throw new ConflictError(undefined, { cause: error });
  }
}

/**
 * Copies a Postponement stored as a blob by an older release into the tables; the blob stays as
 * it is. Returns whether there was one.
 */
async function importBlob(client: Client, id: string): Promise<boolean> {
  const session = await readBlob(client, id);
  if (!session) {
    return false;
  }
  await writeBatch(client, 'import', id, insertStatements(session));
  return true;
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
    let found = await readPostponement(client, id);
    if (!found && (await importBlob(client, id))) {
      found = await readPostponement(client, id);
    }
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
