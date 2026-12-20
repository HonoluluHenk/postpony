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
import * as v from 'valibot';
import { ConflictError, InternalError } from './errors';
import { DEFAULT_MATCH_FORMAT, type Postponement } from './models';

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

const TeamSchema = v.picklist(['home', 'away']);
const ClashSchema = v.object({opponent: v.string(), start: v.string()});
const TeamIdentitySchema = v.object({championship: v.string(), group: v.string(), teamtable: v.string()});

const ProposedDateSchema = v.object({
  id: v.string(),
  sessionId: v.string(),
  dateTimeRange: v.object({start: v.string(), end: v.string()}),
  proposerId: v.string(),
  venueNumber: v.optional(v.number()),
  venueOccupancyLimit: v.exactOptional(v.picklist([1, 2, 3, 4])),
  votable: v.boolean(),
  opponentVotable: v.boolean(),
  accepted: v.boolean(),
  clashes: v.optional(v.object({home: v.array(ClashSchema), away: v.array(ClashSchema)})),
  venueOccupancy: v.optional(v.object({
    count: v.number(),
    matches: v.array(v.object({...ClashSchema.entries, homeTeam: v.exactOptional(v.string())})),
  })),
});

/**
 * The stored JSON blob is untrusted (anti-corruption at the adapter): every read
 * parses it into a `Postponement`. Unknown keys (retired legacy fields) are dropped.
 */
const PostponementSchema = v.object({
  id: v.string(),
  clubId: v.string(),
  name: v.string(),
  matchFormat: v.object({name: v.string(), minPlayers: v.number(), maxPlayers: v.number()}),
  homeTeam: v.optional(v.string()),
  guestTeam: v.optional(v.string()),
  homeTeamIdentity: v.optional(TeamIdentitySchema),
  guestTeamIdentity: v.optional(TeamIdentitySchema),
  organizerCaptainPasswordHash: v.string(),
  opponentCaptainPasswordHash: v.string(),
  homePlayerPasswordHash: v.string(),
  awayPlayerPasswordHash: v.string(),
  opponentCaptainPassword: v.string(),
  homePlayerPassword: v.string(),
  awayPlayerPassword: v.string(),
  status: v.picklist(['Draft', 'Voting', 'Confirmed']),
  organizerTeam: TeamSchema,
  reopenCount: v.number(),
  confirmedProposedDateId: v.optional(v.string()),
  clashDataStale: v.optional(v.boolean()),
  players: v.array(v.object({id: v.string(), name: v.string(), teamId: TeamSchema})),
  venues: v.array(v.object({
    venueNumber: v.number(),
    name: v.string(),
    shortName: v.string(),
    address: v.string(),
    postalCode: v.string(),
    city: v.string(),
  })),
  proposedDates: v.array(ProposedDateSchema),
  votes: v.array(v.object({
    id: v.string(),
    proposedDateId: v.string(),
    participantId: v.string(),
    type: v.picklist(['Yes', 'No', 'IfNecessary']),
  })),
  originalMatchDateTime: v.optional(v.string()),
  createdAt: v.string(),
}) satisfies v.GenericSchema<unknown, Postponement>;

// Change-proof types: a field added to Postponement but missing from the schema
// would be silently dropped on every read. This line stops compiling instead.
const _schemaCoversEveryField: Exclude<keyof Postponement, keyof v.InferOutput<typeof PostponementSchema>> extends never
                               ? true
                               : never = true;

function parseStoredPostponement(id: string, data: unknown): Postponement {
  const result = v.safeParse(PostponementSchema, data);
  if (!result.success) {
    // Paths only: the received values may hold secrets.
    const fields = result.issues.map((issue) => v.getDotPath(issue) ?? '(root)').join(', ');
    throw new InternalError(`Session ${id}: stored data does not match the Postponement shape at ${fields}`);
  }
  return result.output;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stringField(data: Record<string, unknown>, key: string): string | undefined {
  const value = data[key];
  return typeof value === 'string' ? value : undefined;
}

function booleanField(data: Record<string, unknown>, key: string): boolean | undefined {
  const value = data[key];
  return typeof value === 'boolean' ? value : undefined;
}

/**
 * Upgrades a session read from the store to the current shape. Old rows predate
 * `votable`, `organizerTeam`, `reopenCount`, `confirmedProposedDateId`, and `venues`,
 * used removed statuses, and carried the retired `vetoed`/`acceptable` date flags.
 * This is the v0 → `CURRENT_SCHEMA_VERSION` forward migration: applied exactly
 * once per stale row, then persisted.
 */
export function normalize(data: Record<string, unknown>): Postponement {
  const id = stringField(data, 'id') ?? '';
  const status = data['status'] === 'Draft' || data['status'] === 'Voting' || data['status'] === 'Confirmed'
                 ? data['status']
                 : 'Voting';

  // Retired dual-password fields (ADR-0025): the old shared invitation secret maps
  // onto the opponent-captain + both player secrets so pre-migration rows keep a
  // working credential instead of normalizing to `undefined`.
  const legacyOrganizerHash = stringField(data, 'organizerPasswordHash');
  const legacyInvitationHash = stringField(data, 'invitationPasswordHash');
  const legacyInvitationPlain = stringField(data, 'invitationPassword');

  const storedDates = Array.isArray(data['proposedDates']) ? data['proposedDates'] : [];
  // Non-record entries pass through untouched so the parse below rejects them.
  const proposedDates = storedDates.map((pd: unknown) => isRecord(pd) ? normalizeProposedDate(pd) : pd);

  return parseStoredPostponement(id, {
    ...data,
    organizerTeam: data['organizerTeam'] === 'away' ? 'away' : 'home',
    reopenCount: typeof data['reopenCount'] === 'number' ? data['reopenCount'] : 0,
    organizerCaptainPasswordHash: stringField(data, 'organizerCaptainPasswordHash') ?? legacyOrganizerHash ?? '',
    opponentCaptainPasswordHash: stringField(data, 'opponentCaptainPasswordHash') ?? legacyInvitationHash ?? '',
    homePlayerPasswordHash: stringField(data, 'homePlayerPasswordHash') ?? legacyInvitationHash ?? '',
    awayPlayerPasswordHash: stringField(data, 'awayPlayerPasswordHash') ?? legacyInvitationHash ?? '',
    opponentCaptainPassword: stringField(data, 'opponentCaptainPassword') ?? legacyInvitationPlain ?? '',
    homePlayerPassword: stringField(data, 'homePlayerPassword') ?? legacyInvitationPlain ?? '',
    awayPlayerPassword: stringField(data, 'awayPlayerPassword') ?? legacyInvitationPlain ?? '',
    status,
    proposedDates,
    venues: data['venues'] ?? [],
    matchFormat: data['matchFormat'] ?? DEFAULT_MATCH_FORMAT,
  });
}

function normalizeProposedDate(pd: Record<string, unknown>): Record<string, unknown> {
  // Retired opponent flags: derive the current flags from legacy rows.
  // `vetoed` was the negation of `opponentVotable`; `acceptable` became `accepted`.
  // Absent flags read as fully votable and not accepted.
  const legacyVetoed = booleanField(pd, 'vetoed') ?? false;
  const legacyAcceptable = booleanField(pd, 'acceptable') ?? false;
  return {
    id: pd['id'],
    sessionId: pd['sessionId'],
    dateTimeRange: pd['dateTimeRange'],
    proposerId: pd['proposerId'],
    venueNumber: pd['venueNumber'],
    ...(pd['venueOccupancyLimit'] === 1 || pd['venueOccupancyLimit'] === 2
        || pd['venueOccupancyLimit'] === 3 || pd['venueOccupancyLimit'] === 4
        ? {venueOccupancyLimit: pd['venueOccupancyLimit']}
        : {}),
    votable: booleanField(pd, 'votable') ?? booleanField(pd, 'votableByOpponent') ?? booleanField(pd, 'awayTeamVotable')
      ?? false,
    opponentVotable: booleanField(pd, 'opponentVotable') ?? !legacyVetoed,
    accepted: booleanField(pd, 'accepted') ?? legacyAcceptable,
    clashes: pd['clashes'],
    venueOccupancy: pd['venueOccupancy'],
  };
}

/**
 * Migrate-once step: a blob whose stored `schema_version` is older than current
 * passes through the forward migrations exactly once. Current-shape blobs come
 * back untouched so reads parse straight.
 */
export function migrateStoredData(
  id: string,
  data: unknown,
  storedSchema: number,
): {
  session: Postponement;
  schemaVersion: number
}
{
  if (storedSchema >= CURRENT_SCHEMA_VERSION || !isRecord(data)) {
    return {session: parseStoredPostponement(id, data), schemaVersion: storedSchema};
  }
  // v0 → CURRENT: today's normalize() mapping, applied once per stale row.
  return {session: normalize(data), schemaVersion: CURRENT_SCHEMA_VERSION};
}

export class MemorySessionStore implements SessionStore {
  // Rows hold the JSON blob, like the SQL column, so reads parse it the same way.
  private readonly store = new Map<string, {
    data: string;
    version: number;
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
    this.store.set(id, {data: JSON.stringify(session), version: 0, schemaVersion: 0});
  }

  get(id: string): Promise<StoredSession | undefined> {
    // The executor turns a parse failure into a rejection, as in the SQL store's async get.
    return new Promise((resolve) => {
      resolve(this.read(id));
    });
  }

  private read(id: string): StoredSession | undefined {
    const entry = this.store.get(id);
    if (!entry) {
      return undefined;
    }
    const migrated = migrateStoredData(id, JSON.parse(entry.data), entry.schemaVersion);
    if (migrated.schemaVersion !== entry.schemaVersion) {
      this.store.set(id, {
        data: JSON.stringify(migrated.session),
        version: entry.version,
        schemaVersion: migrated.schemaVersion,
      });
    }
    return {session: migrated.session, version: entry.version};
  }

  save(session: Postponement, version: number): Promise<void> {
    const existing = this.store.get(session.id);
    const data = JSON.stringify(session);
    if (existing) {
      if (existing.version !== version) {
        return Promise.reject(new ConflictError());
      }
      this.store.set(session.id, {data, version: version + 1, schemaVersion: CURRENT_SCHEMA_VERSION});
      return Promise.resolve();
    }
    // Fresh row mirrors the SQL INSERT path: it stores the literal version 0.
    this.store.set(session.id, {data, version, schemaVersion: CURRENT_SCHEMA_VERSION});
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
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- a non-literal import() is typed `any`; the specifier above names the module.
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
    const columns = new Set(info.rows.map((row) => row['name']));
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
    const row = result.rows[0];
    const blob = row?.['data'];
    const data: unknown = typeof blob === 'string' ? JSON.parse(blob) : undefined;
    // ponytail: libSQL always returns the requested column; a row without a
    // usable id/clubId is treated as absent rather than a 500.
    if (!isRecord(data) || !data['id'] || !data['clubId']) {
      return undefined;
    }
    const version = Number(row?.['version'] ?? 0);
    const storedSchema = Number(row?.['schema_version'] ?? 0);
    const migrated = migrateStoredData(id, data, storedSchema);
    if (migrated.schemaVersion !== storedSchema) {
      // Guarded on schema_version so a concurrent current-shape write is never
      // clobbered; a stale row that loses the guard race is re-migrated next
      // read. This persist is read-path hygiene and never bumps `version`.
      await client.execute({
        sql: 'UPDATE sessions SET schema_version = ?, data = ? WHERE id = ? AND schema_version = ?',
        args: [migrated.schemaVersion, JSON.stringify(migrated.session), id, storedSchema],
      });
    }
    return {session: migrated.session, version};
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
