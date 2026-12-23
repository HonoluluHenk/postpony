import { type Client, createClient as createWebClient } from '@libsql/client/web';
import { ConflictError } from './errors';
import type { Postponement } from './models';
import { CURRENT_SCHEMA_VERSION, migrateStoredData } from './session-store-legacy';
import { applyMigrations } from './session-store-schema';

interface LoadedContents {
  readonly session: Postponement;
  readonly version: number;
}

/**
 * What a store remembers of a Postponement it read, handed back to `save` to detect a
 * rival write. Opaque: the private field keeps callers from reading or imitating it, and
 * only the type is exported, so only a store constructs one.
 */
class LoadedState {
  readonly #contents: LoadedContents;

  constructor(contents: LoadedContents) {
    this.#contents = contents;
  }

  static contentsOf(loaded: LoadedState): LoadedContents {
    return loaded.#contents;
  }
}

export type { LoadedState };

/** A Postponement as read from the store, with the state `save` needs back. */
export interface StoredSession {
  readonly session: Postponement;
  readonly loaded: LoadedState;
}

function storedSession(session: Postponement, version: number): StoredSession {
  return { session, loaded: new LoadedState({ session, version }) };
}

export interface SessionStore {
  migrate(): Promise<void>;

  get(id: string): Promise<StoredSession | undefined>;

  /** Inserts a new Postponement; throws `ConflictError` when its id is already stored. */
  create(session: Postponement): Promise<void>;

  /**
   * Overwrites the stored Postponement only while it is still as `loaded` found it;
   * throws `ConflictError` on a lost race or when it is no longer stored.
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
    const result = await client.execute({
      sql: 'SELECT data, version, schema_version FROM sessions WHERE id = ?',
      args: [id],
    });
    const [row] = result.rows;
    if (!row) {
      return undefined;
    }
    const blob = row['data'];
    const data: unknown = typeof blob === 'string' ? JSON.parse(blob) : undefined;
    // Both columns are NOT NULL DEFAULT 0, so libSQL always returns a number.
    const version = Number(row['version']);
    const storedSchema = Number(row['schema_version']);
    const migrated = migrateStoredData(id, data, storedSchema);
    if (!migrated) {
      return undefined;
    }
    if (migrated.schemaVersion !== storedSchema) {
      // Guarded on schema_version so a concurrent current-shape write is never
      // clobbered; a stale row that loses the guard race is re-migrated next
      // read. This persist is read-path hygiene and never bumps `version`.
      await client.execute({
        sql: 'UPDATE sessions SET schema_version = ?, data = ? WHERE id = ? AND schema_version = ?',
        args: [migrated.schemaVersion, JSON.stringify(migrated.session), id, storedSchema],
      });
    }
    return storedSession(migrated.session, version);
  }

  async create(session: Postponement): Promise<void> {
    const client = await this.migratedClient();
    const result = await client.execute({
      sql: `INSERT INTO sessions (id, club_id, version, schema_version, data)
        VALUES (?, ?, 0, ?, ?)
        ON CONFLICT(id) DO NOTHING`,
      args: [session.id, session.clubId, CURRENT_SCHEMA_VERSION, JSON.stringify(session)],
    });
    if (result.rowsAffected === 0) {
      throw new ConflictError();
    }
  }

  async save(session: Postponement, loaded: LoadedState): Promise<void> {
    const client = await this.migratedClient();
    const result = await client.execute({
      sql: `UPDATE sessions SET data = ?, version = version + 1, schema_version = ?
        WHERE id = ? AND version = ?`,
      args: [
        JSON.stringify(session),
        CURRENT_SCHEMA_VERSION,
        session.id,
        LoadedState.contentsOf(loaded).version,
      ],
    });
    if (result.rowsAffected === 0) {
      throw new ConflictError();
    }
  }
}
