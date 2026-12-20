/**
 * Version of the JSON blob schema (schema_version column), used for migrate-once
 * on read. Bump it whenever the stored Postponement shape breaks; add one
 * forward-migration step in `migrateStoredData` per new version.
 */
export const CURRENT_SCHEMA_VERSION = 1;

/**
 * A session as read from the store, paired with the storage-level `version` it
 * was loaded at. `save` must be handed this exact version; a rival writer that
 * bumped it in between turns the guarded save into a `ConflictError`.
 */
export interface StoredSession {
  session: Postponement;
  version: number;
}

import type { Client } from '@libsql/client/web';
import { ConflictError } from './errors';
import {
  DEFAULT_MATCH_FORMAT,
  type MatchFormat,
  type Postponement,
  type PostponementStatus,
  type ProposedDate,
  type Venue,
} from './models';

export interface SessionStore {
  migrate(): Promise<void>;

  get(id: string): Promise<StoredSession | undefined>;

  /**
   * Guarded upsert: only overwrites the row when its stored `version` equals the
   * one this session was loaded with, then bumps it. 0 affected rows (a lost
   * race) throws `ConflictError`.
   */
  save(session: Postponement, version: number): Promise<void>;
}

/**
 * Upgrades a session read from the store to the current shape. Old rows predate
 * `votable`, `organizerTeam`, `reopenCount`, `confirmedProposedDateId`, and `venues`,
 * used removed statuses, and carried the retired `vetoed`/`acceptable` date flags.
 * This is the v0 → `CURRENT_SCHEMA_VERSION` forward migration: applied exactly
 * once per stale row, then persisted.
 */
export function normalize(data: Record<string, unknown>): Postponement {
  const status: PostponementStatus =
    data['status'] === 'Draft' || data['status'] === 'Voting' || data['status'] === 'Confirmed'
    ? data['status']
    : 'Voting';

  const homeTeam = data['homeTeam'] as string | undefined;
  const guestTeam = data['guestTeam'] as string | undefined;

  // Retired dual-password fields (ADR-0025): the old shared invitation secret maps
  // onto the opponent-captain + both player secrets so pre-migration rows keep a
  // working credential instead of normalizing to `undefined`.
  const legacyOrganizerHash = data['organizerPasswordHash'] as string | undefined;
  const legacyInvitationHash = data['invitationPasswordHash'] as string | undefined;
  const legacyInvitationPlain = data['invitationPassword'] as string | undefined;

  const proposedDates: ProposedDate[] = (
    data['proposedDates'] as Record<string, unknown>[] | undefined ?? []
  ).map((pd): ProposedDate => {
    // Retired opponent flags: derive the current flags from legacy rows.
    // `vetoed` was the negation of `opponentVotable`; `acceptable` became `accepted`.
    // Absent flags read as fully votable and not accepted.
    const legacyVetoed = typeof pd['vetoed'] === 'boolean' ? pd['vetoed'] : false;
    const legacyAcceptable = typeof pd['acceptable'] === 'boolean' ? pd['acceptable'] : false;
    return {
      id: pd['id'] as string,
      sessionId: pd['sessionId'] as string,
      dateTimeRange: pd['dateTimeRange'] as ProposedDate['dateTimeRange'],
      proposerId: pd['proposerId'] as string,
      venueNumber: pd['venueNumber'] as ProposedDate['venueNumber'],
      ...(pd['venueOccupancyLimit'] === 1 || pd['venueOccupancyLimit'] === 2
          || pd['venueOccupancyLimit'] === 3 || pd['venueOccupancyLimit'] === 4
          ? {venueOccupancyLimit: pd['venueOccupancyLimit']}
          : {}),
      votable:
        typeof pd['votable'] === 'boolean'
        ? pd['votable']
        : typeof pd['votableByOpponent'] === 'boolean'
          ? pd['votableByOpponent']
          : typeof pd['awayTeamVotable'] === 'boolean'
            ? pd['awayTeamVotable']
            : false,
      opponentVotable:
        typeof pd['opponentVotable'] === 'boolean' ? pd['opponentVotable'] : !legacyVetoed,
      accepted: typeof pd['accepted'] === 'boolean' ? pd['accepted'] : legacyAcceptable,
      clashes: pd['clashes'] as ProposedDate['clashes'],
      venueOccupancy: pd['venueOccupancy'] as ProposedDate['venueOccupancy'],
    };
  });

  const venues: Venue[] = data['venues'] as Venue[] | undefined ?? [];

  return {
    ...(data as unknown as Postponement),
    homeTeam,
    guestTeam,
    organizerTeam: data['organizerTeam'] === 'away' ? 'away' : 'home',
    reopenCount: typeof data['reopenCount'] === 'number' ? data['reopenCount'] : 0,
    organizerCaptainPasswordHash: (data['organizerCaptainPasswordHash'] as string | undefined) ?? legacyOrganizerHash ??
      '',
    opponentCaptainPasswordHash: (data['opponentCaptainPasswordHash'] as string | undefined) ?? legacyInvitationHash ??
      '',
    homePlayerPasswordHash: (data['homePlayerPasswordHash'] as string | undefined) ?? legacyInvitationHash ?? '',
    awayPlayerPasswordHash: (data['awayPlayerPasswordHash'] as string | undefined) ?? legacyInvitationHash ?? '',
    opponentCaptainPassword: (data['opponentCaptainPassword'] as string | undefined) ?? legacyInvitationPlain ?? '',
    homePlayerPassword: (data['homePlayerPassword'] as string | undefined) ?? legacyInvitationPlain ?? '',
    awayPlayerPassword: (data['awayPlayerPassword'] as string | undefined) ?? legacyInvitationPlain ?? '',
    status,
    proposedDates,
    venues,
    matchFormat: (data['matchFormat'] as MatchFormat | undefined) ?? DEFAULT_MATCH_FORMAT,
  };
}

/**
 * Migrate-once step: a blob whose stored `schema_version` is older than current
 * passes through the forward migrations exactly once. Current-shape blobs come
 * back untouched so reads parse straight.
 */
export function migrateStoredData(
  data: Record<string, unknown>,
  storedSchema: number,
): {
  data: unknown;
  schemaVersion: number
}
{
  if (storedSchema >= CURRENT_SCHEMA_VERSION) {
    return {data, schemaVersion: storedSchema};
  }
  // v0 → CURRENT: today's normalize() mapping, applied once per stale row.
  return {data: normalize(data), schemaVersion: CURRENT_SCHEMA_VERSION};
}

export class MemorySessionStore implements SessionStore {
  private readonly store = new Map<string, StoredSession & {
    schemaVersion: number
  }>();

  async migrate(): Promise<void> {
    // In-memory store needs no schema setup.
  }

  /**
   * Test seam: seeds a v0-schema row exactly as a pre-migration write would look,
   * letting the migrate-once get path run against memory like it does on disk.
   */
  seedStaleRow(id: string, session: Record<string, unknown>): void {
    this.store.set(id, {
      session: session as unknown as Postponement,
      version: 0,
      schemaVersion: 0,
    });
  }

  get(id: string): Promise<StoredSession | undefined> {
    const entry = this.store.get(id);
    if (!entry) {
      return Promise.resolve(undefined);
    }
    const migrated = migrateStoredData(
      entry.session as unknown as Record<string, unknown>,
      entry.schemaVersion,
    );
    if (migrated.schemaVersion !== entry.schemaVersion) {
      this.store.set(id, {
        session: migrated.data as Postponement,
        version: entry.version,
        schemaVersion: migrated.schemaVersion,
      });
    }
    return Promise.resolve({
      session: migrated.data as Postponement,
      version: entry.version,
    });
  }

  save(session: Postponement, version: number): Promise<void> {
    const existing = this.store.get(session.id);
    if (existing) {
      if (existing.version !== version) {
        return Promise.reject(new ConflictError());
      }
      this.store.set(session.id, {
        session,
        version: version + 1,
        schemaVersion: CURRENT_SCHEMA_VERSION,
      });
      return Promise.resolve();
    }
    // Fresh row mirrors the SQL INSERT path: it stores the literal version 0.
    this.store.set(session.id, {
      session,
      version,
      schemaVersion: CURRENT_SCHEMA_VERSION,
    });
    return Promise.resolve();
  }
}

export class SqliteSessionStore implements SessionStore {
  private client: Client | undefined;
  private readonly url: string;
  private readonly authToken: string | undefined;

  constructor(url: string, authToken?: string) {
    this.url = url;
    this.authToken = authToken;
  }

  // ponytail: the libSQL client is loaded lazily. `file:` URLs use the Node
  // client; `libsql://` (Turso) uses the web client which also runs on
  // Cloudflare Workers. Non-literal specifiers keep both clients out of the
  // Worker bundle — only the web branch is ever reached there.
  private async getClient(): Promise<Client> {
    if (this.client) {
      return this.client;
    }
    let client: Client;
    const clientConfig = {url: this.url, ...(this.authToken === undefined ? {} : {authToken: this.authToken})};
    if (this.url.startsWith('file:')) {
      // ponytail: node client is dev-only (file: URLs). Non-literal specifier
      // keeps it out of the Cloudflare Worker bundle — this branch is never
      // reached on the Worker (which uses libsql:// Turso URLs).
      const nodeMod = '@libsql/client';
      const mod = (await import(nodeMod)) as typeof import('@libsql/client');
      client = mod.createClient(clientConfig);
    } else {
      // ponytail: the web client MUST be bundled into the Worker (literal
      // specifier) so the Turso HTTP client actually ships with the deploy.
      const mod = await import('@libsql/client/web');
      client = mod.createClient(clientConfig);
    }
    this.client = client;
    return client;
  }

  async migrate(): Promise<void> {
    const client = await this.getClient();
    await client.execute(
      `CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        club_id TEXT NOT NULL,
        version INTEGER NOT NULL DEFAULT 0,
        schema_version INTEGER NOT NULL DEFAULT ${CURRENT_SCHEMA_VERSION},
        data TEXT NOT NULL
      )`,
    );
    // SQLite has no ADD COLUMN IF NOT EXISTS; guard against re-running on a
    // table that already gained the columns. Existing rows keep schema_version 0
    // so the migrate-once read path picks them up (ALTER would otherwise stamp
    // CURRENT onto legacy blobs and normalise() them straight into the void).
    const info = await client.execute('PRAGMA table_info(sessions)');
    const columns = new Set(
      (info.rows as Record<string, unknown>[]).map((row) => String(row['name'])),
    );
    if (!columns.has('version')) {
      await client.execute('ALTER TABLE sessions ADD COLUMN version INTEGER NOT NULL DEFAULT 0');
    }
    if (!columns.has('schema_version')) {
      await client.execute('ALTER TABLE sessions ADD COLUMN schema_version INTEGER NOT NULL DEFAULT 0');
    }
  }

  async get(id: string): Promise<StoredSession | undefined> {
    const client = await this.getClient();
    const result = await client.execute({
      sql: 'SELECT data, version, schema_version FROM sessions WHERE id = ?',
      args: [id],
    });
    if (result.rows.length === 0) {
      return undefined;
    }
    const row = result.rows[0] as Record<string, unknown>;
    const data = JSON.parse(row['data'] as string) as Record<string, unknown>;
    // ponytail: libSQL always returns the requested column; a row without a
    // usable id/clubId is treated as absent rather than a 500.
    if (!data['id'] || !data['clubId']) {
      return undefined;
    }
    const version = Number(row['version'] ?? 0);
    const storedSchema = Number(row['schema_version'] ?? 0);
    const migrated = migrateStoredData(data, storedSchema);
    if (migrated.schemaVersion !== storedSchema) {
      // Guarded on schema_version so a concurrent current-shape write is never
      // clobbered; a stale row that loses the guard race is re-migrated next
      // read. This persist is read-path hygiene and never bumps `version`.
      await client.execute({
        sql: 'UPDATE sessions SET schema_version = ?, data = ? WHERE id = ? AND schema_version = ?',
        args: [migrated.schemaVersion, JSON.stringify(migrated.data), id, storedSchema],
      });
    }
    return {
      session: migrated.data as Postponement,
      version,
    };
  }

  async save(session: Postponement, version: number): Promise<void> {
    const client = await this.getClient();
    const result = await client.execute({
      sql: `INSERT INTO sessions (id, club_id, version, schema_version, data)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          data = excluded.data,
          version = sessions.version + 1,
          schema_version = excluded.schema_version
        WHERE sessions.version = ?`,
      args: [session.id, session.clubId, version, CURRENT_SCHEMA_VERSION, JSON.stringify(session), version],
    });
    if (result.rowsAffected === 0) {
      throw new ConflictError();
    }
  }
}
