/**
 * Version of the JSON blob schema (schema_version column), used for migrate-once
 * on read. Bump it whenever the stored Postponement shape breaks; add one
 * forward-migration step in `migrateStoredData` per new version.
 */
export const CURRENT_SCHEMA_VERSION = 3;
// History: v0 → v1 introduced migrate-once (`normalize()`); v1 → v2 re-runs the
// extended `normalize()`, because v1 rows can still hold values it once let
// through (`Maybe` votes, free-string teams, missing fields); v2 → v3 adds `checkTimes`.

import { type Client, createClient as createWebClient, LibsqlBatchError } from '@libsql/client/web';
import * as v from 'valibot';
import { ConflictError, InternalError } from './errors';
import { logger } from './logger';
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

/** The members of a closed set as the list of an SQL `IN (…)`. */
function sqlList(values: readonly (string | number)[]): string {
  return values
    .map((value) => (typeof value === 'number' ? String(value) : `'${value}'`))
    .join(', ');
}

/** Step 1: the blob table of the releases before the schema steps, so it may already exist. */
const SESSIONS_TABLE: readonly string[] = [
  `CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    club_id TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 0,
    schema_version INTEGER NOT NULL DEFAULT ${CURRENT_SCHEMA_VERSION},
    data TEXT NOT NULL
  )`,
];

/** Step 2: one table per entity (ADR-0033), and the guard that lets a batch check a version. */
const POSTPONEMENT_TABLES: readonly string[] = [
  `CREATE TABLE postponement (
    id TEXT PRIMARY KEY,
    club_id TEXT NOT NULL,
    version INTEGER NOT NULL DEFAULT 0,   -- bumped when this row changes
    revision INTEGER NOT NULL DEFAULT 0,  -- bumped on every save
    name TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN (${sqlList(POSTPONEMENT_STATUSES)})),
    organizer_team TEXT NOT NULL CHECK (organizer_team IN (${sqlList(TEAMS)})),
    reopen_count INTEGER NOT NULL,
    confirmed_proposed_date_id TEXT,
    home_checked_at TEXT,             -- Check Times (ADR-0035), ISO instants; NULL = never fetched
    away_checked_at TEXT,
    venue_occupancy_checked_at TEXT,
    home_team TEXT NOT NULL,
    guest_team TEXT NOT NULL,
    home_championship TEXT, home_group TEXT, home_teamtable TEXT,
    guest_championship TEXT, guest_group TEXT, guest_teamtable TEXT,
    match_format_name TEXT NOT NULL,
    match_format_min_players INTEGER NOT NULL,
    match_format_max_players INTEGER NOT NULL,
    organizer_captain_password_hash TEXT NOT NULL,
    opponent_captain_password_hash TEXT NOT NULL,
    home_player_password_hash TEXT NOT NULL,
    away_player_password_hash TEXT NOT NULL,
    opponent_captain_password TEXT NOT NULL,
    home_player_password TEXT NOT NULL,
    away_player_password TEXT NOT NULL,
    original_match_date_time TEXT,
    created_at TEXT NOT NULL,
    FOREIGN KEY (confirmed_proposed_date_id, id)
      REFERENCES proposed_date (id, postponement_id) DEFERRABLE INITIALLY DEFERRED
  )`,
  `CREATE TABLE player (
    id TEXT NOT NULL,
    postponement_id TEXT NOT NULL REFERENCES postponement (id) ON DELETE CASCADE,
    team_id TEXT NOT NULL CHECK (team_id IN (${sqlList(TEAMS)})),
    name TEXT NOT NULL,
    name_key TEXT NOT NULL,
    PRIMARY KEY (id, postponement_id),
    UNIQUE (postponement_id, team_id, name_key)
  )`,
  `CREATE TABLE venue (
    venue_number INTEGER NOT NULL,
    postponement_id TEXT NOT NULL REFERENCES postponement (id) ON DELETE CASCADE,
    name TEXT NOT NULL, short_name TEXT NOT NULL,
    address TEXT NOT NULL, postal_code TEXT NOT NULL, city TEXT NOT NULL,
    PRIMARY KEY (venue_number, postponement_id)
  )`,
  `CREATE INDEX venue_postponement ON venue (postponement_id)`,
  `CREATE TABLE proposed_date (
    id TEXT NOT NULL,
    postponement_id TEXT NOT NULL REFERENCES postponement (id) ON DELETE CASCADE,
    version INTEGER NOT NULL DEFAULT 0,
    starts_at TEXT NOT NULL,
    ends_at TEXT NOT NULL,
    proposer_id TEXT NOT NULL,
    venue_number INTEGER,
    venue_occupancy_limit INTEGER CHECK (venue_occupancy_limit IN (${sqlList(VENUE_OCCUPANCY_LIMITS)})),
    votable INTEGER NOT NULL CHECK (votable IN (0, 1)),
    opponent_votable INTEGER NOT NULL CHECK (opponent_votable IN (0, 1)),
    accepted INTEGER NOT NULL CHECK (accepted IN (0, 1)),
    clashes TEXT,           -- JSON, replaced whole by each schedule check
    venue_occupancy TEXT,   -- JSON, same
    PRIMARY KEY (id, postponement_id)
  )`,
  `CREATE INDEX proposed_date_postponement ON proposed_date (postponement_id)`,
  `CREATE TABLE vote (
    id TEXT NOT NULL,
    postponement_id TEXT NOT NULL REFERENCES postponement (id) ON DELETE CASCADE,
    version INTEGER NOT NULL DEFAULT 0,
    proposed_date_id TEXT NOT NULL,
    participant_id TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN (${sqlList(VOTE_TYPES)})),
    PRIMARY KEY (id, postponement_id),
    UNIQUE (postponement_id, proposed_date_id, participant_id),
    FOREIGN KEY (proposed_date_id, postponement_id)
      REFERENCES proposed_date (id, postponement_id) ON DELETE CASCADE,
    FOREIGN KEY (participant_id, postponement_id)
      REFERENCES player (id, postponement_id) ON DELETE CASCADE
  )`,
  `CREATE INDEX vote_participant ON vote (postponement_id, participant_id)`,
  `CREATE VIEW conflict_guard AS SELECT 0 AS expected, 0 AS actual`,
  `CREATE TRIGGER conflict_guard_check INSTEAD OF INSERT ON conflict_guard
    WHEN NEW.expected IS NOT NEW.actual
    BEGIN SELECT RAISE(ABORT, 'conflict'); END`,
];

/**
 * Schema changes, numbered from 1 and each applied once per database. An applied step never
 * runs again, so a schema change (a new member of a closed set in a `CHECK` too) is a new
 * step, never an edit of an old one.
 */
const SCHEMA_STEPS: readonly (readonly string[])[] = [SESSIONS_TABLE, POSTPONEMENT_TABLES];

async function applyMigrations(client: Client): Promise<void> {
  await client.execute('CREATE TABLE IF NOT EXISTS schema_migration (step INTEGER PRIMARY KEY)');
  const { rows } = await client.execute('SELECT step FROM schema_migration');
  const applied = new Set(rows.map((row) => row['step']));
  for (const [index, statements] of SCHEMA_STEPS.entries()) {
    const step = index + 1;
    if (applied.has(step)) {
      continue;
    }
    const repairs = step === 1 ? await missingVersionColumns(client) : [];
    await applyStep(client, step, [...statements, ...repairs]);
  }
}

/**
 * Applies a step and its marker in one batch. The marker comes first: when a rival cold start
 * applied the step meanwhile, the batch then fails on the marker's primary key, which means
 * "already applied", and not on a table that exists.
 */
async function applyStep(
  client: Client,
  step: number,
  statements: readonly string[],
): Promise<void> {
  try {
    await client.migrate([
      `INSERT INTO schema_migration (step) VALUES (${String(step)})`,
      ...statements,
    ]);
  } catch (error) {
    if (!isMarkerTaken(error)) {
      throw error;
    }
    logger.warn({ step, error: error.message }, 'Schema step already applied by a rival');
  }
}

/** `extendedCode` would name the primary key, but the HTTP client (Turso) does not set it. */
function isMarkerTaken(error: unknown): error is LibsqlBatchError {
  return (
    error instanceof LibsqlBatchError
    && error.statementIndex === 0
    && error.code.startsWith('SQLITE_CONSTRAINT')
  );
}

/**
 * Statements that add the version columns to a `sessions` table that predates them (SQLite has
 * no ADD COLUMN IF NOT EXISTS); none when the table is missing or complete. Existing rows get
 * schema_version 0 so the migrate-once read path picks them up (CURRENT would skip
 * `normalize()` on legacy blobs).
 */
async function missingVersionColumns(client: Client): Promise<string[]> {
  const { rows } = await client.execute('PRAGMA table_info(sessions)');
  if (rows.length === 0) {
    return [];
  }
  const existing = new Set(rows.map((row) => row['name']));
  return ['version', 'schema_version']
    .filter((column) => !existing.has(column))
    .map((column) => `ALTER TABLE sessions ADD COLUMN ${column} INTEGER NOT NULL DEFAULT 0`);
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
