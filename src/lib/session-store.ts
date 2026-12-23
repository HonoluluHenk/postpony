/**
 * Version of the JSON blob schema (schema_version column), used for migrate-once
 * on read. Bump it whenever the stored Postponement shape breaks; add one
 * forward-migration step in `migrateStoredData` per new version.
 */
export const CURRENT_SCHEMA_VERSION = 3;
// History: v0 → v1 introduced migrate-once (`normalize()`); v1 → v2 re-runs the
// extended `normalize()`, because v1 rows can still hold values it once let
// through (`Maybe` votes, free-string teams, missing fields); v2 → v3 adds `checkTimes`.

import type { Client } from '@libsql/client/web';
import * as v from 'valibot';
import { ConflictError, InternalError } from './errors';
import {
  type CheckSource,
  type CheckTimes,
  DEFAULT_MATCH_FORMAT,
  type Postponement,
  POSTPONEMENT_STATUSES,
  type Team,
  TEAMS,
  VENUE_OCCUPANCY_LIMITS,
  VOTE_TYPES,
  type VoteType,
} from './models';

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

const TeamSchema = v.picklist(TEAMS);
const StatusSchema = v.picklist(POSTPONEMENT_STATUSES);
const VoteTypeSchema = v.picklist(VOTE_TYPES);
const VenueOccupancyLimitSchema = v.picklist(VENUE_OCCUPANCY_LIMITS);
const CheckTimeSchema = v.pipe(v.string(), v.isoTimestamp());
// `satisfies` makes a new source a compile error here. The transform names the output type:
// nested in `PostponementSchema`, `v.readonly()` fails the exact match with the model below.
const CheckTimesSchema = v.pipe(
  v.object({
    home: v.exactOptional(CheckTimeSchema),
    away: v.exactOptional(CheckTimeSchema),
    venueOccupancy: v.exactOptional(CheckTimeSchema),
  } satisfies Record<CheckSource, unknown>),
  v.transform((checkTimes): CheckTimes => checkTimes),
);
const ClashSchema = v.object({ opponent: v.string(), start: v.string() });
const TeamIdentitySchema = v.object({
  championship: v.string(),
  group: v.string(),
  teamtable: v.string(),
});

const ProposedDateSchema = v.object({
  id: v.string(),
  sessionId: v.string(),
  dateTimeRange: v.object({ start: v.string(), end: v.string() }),
  proposerId: v.string(),
  venueNumber: v.exactOptional(v.number()),
  venueOccupancyLimit: v.exactOptional(VenueOccupancyLimitSchema),
  votable: v.boolean(),
  opponentVotable: v.boolean(),
  accepted: v.boolean(),
  clashes: v.exactOptional(
    v.object({
      home: v.exactOptional(v.array(ClashSchema)),
      away: v.exactOptional(v.array(ClashSchema)),
    }),
  ),
  venueOccupancy: v.exactOptional(
    v.object({
      count: v.number(),
      matches: v.array(v.object({ ...ClashSchema.entries, homeTeam: v.exactOptional(v.string()) })),
    }),
  ),
});

/**
 * The stored JSON blob is untrusted (anti-corruption at the adapter): every read
 * parses it into a `Postponement`. Unknown keys (retired legacy fields) are dropped.
 */
const PostponementSchema = v.object({
  id: v.string(),
  clubId: v.string(),
  name: v.string(),
  matchFormat: v.object({ name: v.string(), minPlayers: v.number(), maxPlayers: v.number() }),
  homeTeam: v.string(),
  guestTeam: v.string(),
  homeTeamIdentity: v.exactOptional(TeamIdentitySchema),
  guestTeamIdentity: v.exactOptional(TeamIdentitySchema),
  organizerCaptainPasswordHash: v.string(),
  opponentCaptainPasswordHash: v.string(),
  homePlayerPasswordHash: v.string(),
  awayPlayerPasswordHash: v.string(),
  opponentCaptainPassword: v.string(),
  homePlayerPassword: v.string(),
  awayPlayerPassword: v.string(),
  status: StatusSchema,
  organizerTeam: TeamSchema,
  reopenCount: v.number(),
  confirmedProposedDateId: v.exactOptional(v.string()),
  checkTimes: CheckTimesSchema,
  players: v.array(v.object({ id: v.string(), name: v.string(), teamId: TeamSchema })),
  venues: v.array(
    v.object({
      venueNumber: v.number(),
      name: v.string(),
      shortName: v.string(),
      address: v.string(),
      postalCode: v.string(),
      city: v.string(),
    }),
  ),
  proposedDates: v.array(ProposedDateSchema),
  votes: v.array(
    v.object({
      id: v.string(),
      proposedDateId: v.string(),
      participantId: v.string(),
      type: VoteTypeSchema,
    }),
  ),
  originalMatchDateTime: v.exactOptional(v.string()),
  createdAt: v.string(),
});

// Change-proof types: the schema must produce exactly a `Postponement`. A model field
// (at any depth) missing from the schema would be dropped on read and lost on the next
// save; a union member missing from a picklist would fail every read. Both stop this
// line compiling instead.
// Exact type equality: two generic signatures are mutually assignable only when A and B
// are identical, where plain assignability would accept a missing optional field.
/* eslint-disable @typescript-eslint/no-unnecessary-type-parameters -- the idiom needs the one-use T */
type Equals<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
/* eslint-enable @typescript-eslint/no-unnecessary-type-parameters */
const _schemaMatchesModel: Equals<v.InferOutput<typeof PostponementSchema>, Postponement> = true;

function parseStoredPostponement(id: string, data: unknown): Postponement {
  const result = v.safeParse(PostponementSchema, data);
  if (!result.success) {
    // Paths only: the received values may hold secrets.
    const fields = result.issues.map((issue) => v.getDotPath(issue) ?? '(root)').join(', ');
    throw new InternalError(
      `Session ${id}: stored data does not match the Postponement shape at ${fields}`,
    );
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

// Values older releases stored before a closed set was renamed (b1adfde: `Maybe`) or
// typed (a915c4a: the free-string team 'home-team').
const LEGACY_VOTE_TYPES = new Map<unknown, VoteType>([['Maybe', 'IfNecessary']]);
const LEGACY_TEAMS = new Map<unknown, Team>([['home-team', 'home']]);

/**
 * Repairs each record entry of a stored list; `repair` returns `undefined` to drop an
 * entry the old read path ignored. A missing list reads as empty; a non-list and
 * non-record entries pass through untouched so the parse rejects them.
 */
function repairList(
  value: unknown,
  repair: (entry: Record<string, unknown>) => Record<string, unknown> | undefined,
): unknown {
  if (value === undefined) {
    return [];
  }
  if (!Array.isArray(value)) {
    return value;
  }
  return value.flatMap((entry: unknown) => {
    if (!isRecord(entry)) {
      return [entry];
    }
    const repaired = repair(entry);
    return repaired ? [repaired] : [];
  });
}

/** A legacy vote type is renamed; any other unknown type is dropped, as `tally()` never counted it. */
function repairVote(vote: Record<string, unknown>): Record<string, unknown> | undefined {
  const type = v.is(VoteTypeSchema, vote['type'])
    ? vote['type']
    : LEGACY_VOTE_TYPES.get(vote['type']);
  return type === undefined ? undefined : { ...vote, type };
}

/** A legacy team is renamed; a player on any other team is dropped, as no team list showed them. */
function repairPlayer(player: Record<string, unknown>): Record<string, unknown> | undefined {
  const teamId = v.is(TeamSchema, player['teamId'])
    ? player['teamId']
    : LEGACY_TEAMS.get(player['teamId']);
  return teamId === undefined ? undefined : { ...player, teamId };
}

/**
 * Upgrades a session read from the store to the current shape. Old rows predate
 * `votable`, `organizerTeam`, `reopenCount`, `confirmedProposedDateId`, `venues` and
 * the team names, used removed statuses, vote types and teams, carried the retired
 * `vetoed`/`acceptable` date flags, and may lack fields the old read path left
 * `undefined`. Rows before v3 have no Check Times. It is idempotent on a current-shape row. This is the forward migration
 * to `CURRENT_SCHEMA_VERSION`: applied exactly once per stale row, then persisted.
 */
export function normalize(id: string, data: Record<string, unknown>): Postponement {
  // Retired dual-password fields (ADR-0025): the old shared invitation secret maps
  // onto the opponent-captain + both player secrets so pre-migration rows keep a
  // working credential instead of normalizing to `undefined`.
  const legacyOrganizerHash = stringField(data, 'organizerPasswordHash');
  const legacyInvitationHash = stringField(data, 'invitationPasswordHash');
  const legacyInvitationPlain = stringField(data, 'invitationPassword');

  return parseStoredPostponement(id, {
    ...data,
    name: data['name'] ?? '',
    createdAt: data['createdAt'] ?? '',
    homeTeam: data['homeTeam'] ?? '',
    guestTeam: data['guestTeam'] ?? '',
    organizerTeam: data['organizerTeam'] === 'away' ? 'away' : 'home',
    reopenCount: typeof data['reopenCount'] === 'number' ? data['reopenCount'] : 0,
    organizerCaptainPasswordHash:
      stringField(data, 'organizerCaptainPasswordHash') ?? legacyOrganizerHash ?? '',
    opponentCaptainPasswordHash:
      stringField(data, 'opponentCaptainPasswordHash') ?? legacyInvitationHash ?? '',
    homePlayerPasswordHash:
      stringField(data, 'homePlayerPasswordHash') ?? legacyInvitationHash ?? '',
    awayPlayerPasswordHash:
      stringField(data, 'awayPlayerPasswordHash') ?? legacyInvitationHash ?? '',
    opponentCaptainPassword:
      stringField(data, 'opponentCaptainPassword') ?? legacyInvitationPlain ?? '',
    homePlayerPassword: stringField(data, 'homePlayerPassword') ?? legacyInvitationPlain ?? '',
    awayPlayerPassword: stringField(data, 'awayPlayerPassword') ?? legacyInvitationPlain ?? '',
    status: v.is(StatusSchema, data['status']) ? data['status'] : 'Voting',
    players: repairList(data['players'], repairPlayer),
    votes: repairList(data['votes'], repairVote),
    proposedDates: repairList(data['proposedDates'], normalizeProposedDate),
    venues: data['venues'] ?? [],
    matchFormat: data['matchFormat'] ?? DEFAULT_MATCH_FORMAT,
    checkTimes: data['checkTimes'] ?? defaultCheckTimes(data),
  });
}

/**
 * Check Times of a row stored before they existed: its creation time for every source it
 * holds data from, so the shown age is never newer than the truth (ADR-0035). An empty or
 * unreadable creation time gives none rather than failing the parse.
 */
function defaultCheckTimes(data: Record<string, unknown>): CheckTimes {
  const createdAt = data['createdAt'];
  if (!v.is(CheckTimeSchema, createdAt)) {
    return {};
  }
  const dates: unknown[] = Array.isArray(data['proposedDates']) ? data['proposedDates'] : [];
  function has(key: string): boolean {
    return dates.some((date) => isRecord(date) && date[key] !== undefined);
  }
  return {
    ...(has('clashes') ? { home: createdAt, away: createdAt } : {}),
    ...(has('venueOccupancy') ? { venueOccupancy: createdAt } : {}),
  };
}

function normalizeProposedDate(pd: Record<string, unknown>): Record<string, unknown> {
  // Retired opponent flags: derive the current flags from legacy rows.
  // `vetoed` was the negation of `opponentVotable`; `acceptable` became `accepted`.
  // Absent flags read as fully votable and not accepted.
  const { venueOccupancyLimit, dateTimeRange, ...rest } = pd;
  const legacyVetoed = booleanField(pd, 'vetoed') ?? false;
  const legacyAcceptable = booleanField(pd, 'acceptable') ?? false;
  return {
    ...rest,
    // A range stored without an end reads as a zero-length slot at its start.
    dateTimeRange:
      isRecord(dateTimeRange) && dateTimeRange['end'] === undefined
        ? { ...dateTimeRange, end: dateTimeRange['start'] }
        : dateTimeRange,
    // An unknown limit reads as unlimited, like a date stored before limits existed.
    ...(v.is(VenueOccupancyLimitSchema, venueOccupancyLimit) ? { venueOccupancyLimit } : {}),
    votable:
      booleanField(pd, 'votable')
      ?? booleanField(pd, 'votableByOpponent')
      ?? booleanField(pd, 'awayTeamVotable')
      ?? false,
    opponentVotable: booleanField(pd, 'opponentVotable') ?? !legacyVetoed,
    accepted: booleanField(pd, 'accepted') ?? legacyAcceptable,
  };
}

/**
 * Migrate-once step: a blob whose stored `schema_version` is older than current
 * passes through `normalize()` exactly once. Current-shape blobs skip it; every
 * blob still parses through `PostponementSchema`. A row without a usable
 * id/clubId is treated as absent rather than a 500.
 */
function migrateStoredData(
  id: string,
  data: unknown,
  storedSchema: number,
):
  | {
      session: Postponement;
      schemaVersion: number;
    }
  | undefined {
  if (!isRecord(data) || !data['id'] || !data['clubId']) {
    return undefined;
  }
  if (storedSchema >= CURRENT_SCHEMA_VERSION) {
    return { session: parseStoredPostponement(id, data), schemaVersion: storedSchema };
  }
  return { session: normalize(id, data), schemaVersion: CURRENT_SCHEMA_VERSION };
}

export class MemorySessionStore implements SessionStore {
  // Rows hold the JSON blob, like the SQL column, so reads parse it the same way.
  private readonly store = new Map<
    string,
    {
      data: string;
      version: number;
      schemaVersion: number;
    }
  >();

  async migrate(): Promise<void> {
    // In-memory store needs no schema setup.
  }

  /**
   * Test seam: seeds a row exactly as an older release wrote it (schema v0 unless
   * given), letting the migrate-once get path run against memory like it does on disk.
   */
  seedStaleRow(id: string, session: Record<string, unknown>, schemaVersion = 0): void {
    this.store.set(id, { data: JSON.stringify(session), version: 0, schemaVersion });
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
    if (!migrated) {
      return undefined;
    }
    if (migrated.schemaVersion !== entry.schemaVersion) {
      this.store.set(id, {
        data: JSON.stringify(migrated.session),
        version: entry.version,
        schemaVersion: migrated.schemaVersion,
      });
    }
    return storedSession(migrated.session, entry.version);
  }

  create(session: Postponement): Promise<void> {
    if (this.store.has(session.id)) {
      return Promise.reject(new ConflictError());
    }
    this.write(session, 0);
    return Promise.resolve();
  }

  save(session: Postponement, loaded: LoadedState): Promise<void> {
    const { version } = LoadedState.contentsOf(loaded);
    if (this.store.get(session.id)?.version !== version) {
      return Promise.reject(new ConflictError());
    }
    this.write(session, version + 1);
    return Promise.resolve();
  }

  private write(session: Postponement, version: number): void {
    this.store.set(session.id, {
      data: JSON.stringify(session),
      version,
      schemaVersion: CURRENT_SCHEMA_VERSION,
    });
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
    const clientConfig = {
      url: this.url,
      ...(this.authToken === undefined ? {} : { authToken: this.authToken }),
    };
    if (this.url.startsWith('file:')) {
      // ponytail: node client is dev-only (file: URLs). Non-literal specifier
      // keeps it out of the Cloudflare Worker bundle — this branch is never
      // reached on the Worker (which uses libsql:// Turso URLs).
      const nodeMod = '@libsql/client';
      // A non-literal import() is typed `any`; the specifier above names the module.
      // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- see above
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
      await client.execute(
        'ALTER TABLE sessions ADD COLUMN schema_version INTEGER NOT NULL DEFAULT 0',
      );
    }
  }

  async get(id: string): Promise<StoredSession | undefined> {
    const client = await this.getClient();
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
    const client = await this.getClient();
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
    const client = await this.getClient();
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
