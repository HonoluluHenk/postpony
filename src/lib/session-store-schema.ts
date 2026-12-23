import { type Client, LibsqlBatchError } from '@libsql/client/web';
import { logger } from './logger';
import { POSTPONEMENT_STATUSES, TEAMS, VENUE_OCCUPANCY_LIMITS, VOTE_TYPES } from './models';
import { CURRENT_SCHEMA_VERSION } from './session-store-legacy';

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

export async function applyMigrations(client: Client): Promise<void> {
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
