import type { Client, InStatement, InValue, Row, Value } from '@libsql/client/web';
import type {
  CheckSource,
  CheckTimes,
  ClickTtTeamIdentity,
  Player,
  Postponement,
  ProposedDate,
  Venue,
  Vote,
} from './models';
import { playerNameKey } from './postponement';
import { parseStoredPostponement } from './session-store-parse';

/** The version counters of the rows a Postponement was read from. */
export interface RowVersions {
  /** Moves when the `postponement` row changes in more than a Check Time. */
  readonly version: number;
  /** Moves on every save. */
  readonly revision: number;
  /** By Proposed Date id. */
  readonly proposedDates: ReadonlyMap<Value, number>;
  /** By Vote id. */
  readonly votes: ReadonlyMap<Value, number>;
}

/** A Postponement as its rows held it when it was read. */
export interface LoadedPostponement {
  readonly session: Postponement;
  readonly versions: RowVersions;
}

/** One row to write, by column name. The counters are not in it: only the statements move them. */
type Columns = Readonly<Record<string, string | number | null>>;

function flag(value: boolean): number {
  return value ? 1 : 0;
}

function json(value: unknown): string | null {
  return value === undefined ? null : JSON.stringify(value);
}

function checkTimeColumns(checkTimes: CheckTimes): Columns {
  return {
    home_checked_at: checkTimes.home ?? null,
    away_checked_at: checkTimes.away ?? null,
    venue_occupancy_checked_at: checkTimes.venueOccupancy ?? null,
  };
}

function postponementColumns(session: Postponement): Columns {
  const { homeTeamIdentity: home, guestTeamIdentity: guest, checkTimes, matchFormat } = session;
  return {
    id: session.id,
    club_id: session.clubId,
    name: session.name,
    status: session.status,
    organizer_team: session.organizerTeam,
    reopen_count: session.reopenCount,
    confirmed_proposed_date_id: session.confirmedProposedDateId ?? null,
    ...checkTimeColumns(checkTimes),
    home_team: session.homeTeam,
    guest_team: session.guestTeam,
    home_championship: home?.championship ?? null,
    home_group: home?.group ?? null,
    home_teamtable: home?.teamtable ?? null,
    guest_championship: guest?.championship ?? null,
    guest_group: guest?.group ?? null,
    guest_teamtable: guest?.teamtable ?? null,
    match_format_name: matchFormat.name,
    match_format_min_players: matchFormat.minPlayers,
    match_format_max_players: matchFormat.maxPlayers,
    organizer_captain_password_hash: session.organizerCaptainPasswordHash,
    opponent_captain_password_hash: session.opponentCaptainPasswordHash,
    home_player_password_hash: session.homePlayerPasswordHash,
    away_player_password_hash: session.awayPlayerPasswordHash,
    opponent_captain_password: session.opponentCaptainPassword,
    home_player_password: session.homePlayerPassword,
    away_player_password: session.awayPlayerPassword,
    original_match_date_time: session.originalMatchDateTime ?? null,
    created_at: session.createdAt,
  };
}

function playerColumns(player: Player): Columns {
  return {
    id: player.id,
    team_id: player.teamId,
    name: player.name,
    name_key: playerNameKey(player.name),
  };
}

function venueColumns(venue: Venue): Columns {
  return {
    venue_number: venue.venueNumber,
    name: venue.name,
    short_name: venue.shortName,
    address: venue.address,
    postal_code: venue.postalCode,
    city: venue.city,
  };
}

function proposedDateColumns(date: ProposedDate): Columns {
  return {
    id: date.id,
    starts_at: date.dateTimeRange.start,
    ends_at: date.dateTimeRange.end,
    proposer_id: date.proposerId,
    venue_number: date.venueNumber ?? null,
    venue_occupancy_limit: date.venueOccupancyLimit ?? null,
    votable: flag(date.votable),
    opponent_votable: flag(date.opponentVotable),
    accepted: flag(date.accepted),
    clashes: json(date.clashes),
    venue_occupancy: json(date.venueOccupancy),
  };
}

function voteColumns(vote: Vote): Columns {
  return {
    id: vote.id,
    proposed_date_id: vote.proposedDateId,
    participant_id: vote.participantId,
    type: vote.type,
  };
}

/** The optional fields a row holds: a `NULL` column leaves its field out. */
function present(fields: Readonly<Record<string, unknown>>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== null));
}

function parsedJson(value: Value | undefined): unknown {
  return typeof value === 'string' ? JSON.parse(value) : null;
}

/** A team's identity columns are written all or none, so one of them tells. */
function identityOf(
  championship: Value | undefined,
  group: Value | undefined,
  teamtable: Value | undefined,
): Record<keyof ClickTtTeamIdentity, unknown> | null {
  return championship === null ? null : { championship, group, teamtable };
}

function postponementFields(row: Row): Record<string, unknown> {
  return {
    id: row['id'],
    clubId: row['club_id'],
    name: row['name'],
    status: row['status'],
    organizerTeam: row['organizer_team'],
    reopenCount: row['reopen_count'],
    homeTeam: row['home_team'],
    guestTeam: row['guest_team'],
    matchFormat: {
      name: row['match_format_name'],
      minPlayers: row['match_format_min_players'],
      maxPlayers: row['match_format_max_players'],
    },
    organizerCaptainPasswordHash: row['organizer_captain_password_hash'],
    opponentCaptainPasswordHash: row['opponent_captain_password_hash'],
    homePlayerPasswordHash: row['home_player_password_hash'],
    awayPlayerPasswordHash: row['away_player_password_hash'],
    opponentCaptainPassword: row['opponent_captain_password'],
    homePlayerPassword: row['home_player_password'],
    awayPlayerPassword: row['away_player_password'],
    createdAt: row['created_at'],
    checkTimes: present({
      home: row['home_checked_at'],
      away: row['away_checked_at'],
      venueOccupancy: row['venue_occupancy_checked_at'],
    } satisfies Record<CheckSource, unknown>),
    ...present({
      confirmedProposedDateId: row['confirmed_proposed_date_id'],
      originalMatchDateTime: row['original_match_date_time'],
      homeTeamIdentity: identityOf(
        row['home_championship'],
        row['home_group'],
        row['home_teamtable'],
      ),
      guestTeamIdentity: identityOf(
        row['guest_championship'],
        row['guest_group'],
        row['guest_teamtable'],
      ),
    }),
  };
}

function playerFields(row: Row): Record<keyof Player, unknown> {
  return { id: row['id'], name: row['name'], teamId: row['team_id'] };
}

function venueFields(row: Row): Record<keyof Venue, unknown> {
  return {
    venueNumber: row['venue_number'],
    name: row['name'],
    shortName: row['short_name'],
    address: row['address'],
    postalCode: row['postal_code'],
    city: row['city'],
  };
}

function proposedDateFields(row: Row): Record<string, unknown> {
  return {
    id: row['id'],
    sessionId: row['postponement_id'],
    dateTimeRange: { start: row['starts_at'], end: row['ends_at'] },
    proposerId: row['proposer_id'],
    votable: row['votable'] === 1,
    opponentVotable: row['opponent_votable'] === 1,
    accepted: row['accepted'] === 1,
    ...present({
      venueNumber: row['venue_number'],
      venueOccupancyLimit: row['venue_occupancy_limit'],
      clashes: parsedJson(row['clashes']),
      venueOccupancy: parsedJson(row['venue_occupancy']),
    }),
  };
}

function voteFields(row: Row): Record<keyof Vote, unknown> {
  return {
    id: row['id'],
    proposedDateId: row['proposed_date_id'],
    participantId: row['participant_id'],
    type: row['type'],
  };
}

function versionsById(rows: readonly Row[]): ReadonlyMap<Value, number> {
  return new Map(rows.map((row) => [row['id'] ?? null, Number(row['version'])]));
}

/** Reads a Postponement from the tables in one round trip; `undefined` when they do not hold it. */
export async function readPostponement(
  client: Client,
  id: string,
): Promise<LoadedPostponement | undefined> {
  // In insertion order, as the lists were built: the venue choice shows its options in list
  // order and starts on the first one.
  const [roots, players, venues, proposedDates, votes] = (
    await client.batch(
      [
        { sql: 'SELECT * FROM postponement WHERE id = ?', args: [id] },
        ...['player', 'venue', 'proposed_date', 'vote'].map((table) => ({
          sql: `SELECT * FROM ${table} WHERE postponement_id = ? ORDER BY rowid`,
          args: [id],
        })),
      ],
      'read',
    )
  ).map((result) => result.rows);
  const root = roots?.[0];
  if (!root || !players || !venues || !proposedDates || !votes) {
    return undefined;
  }
  return {
    session: parseStoredPostponement(id, {
      ...postponementFields(root),
      players: players.map(playerFields),
      venues: venues.map(venueFields),
      proposedDates: proposedDates.map(proposedDateFields),
      votes: votes.map(voteFields),
    }),
    versions: {
      version: Number(root['version']),
      revision: Number(root['revision']),
      proposedDates: versionsById(proposedDates),
      votes: versionsById(votes),
    },
  };
}

interface ChildRow {
  /** Tells the rows of one Postponement in one table apart: the value of the table's `key`. */
  readonly key: string | number;
  readonly columns: Columns;
}

interface ChildTable {
  readonly name: 'player' | 'venue' | 'proposed_date' | 'vote';
  readonly key: 'id' | 'venue_number';
  /** The loaded `version` of each row, for a table whose rows carry one. */
  readonly versionsOf?: (versions: RowVersions) => ReadonlyMap<Value, number>;
  readonly rowsOf: (session: Postponement) => ChildRow[];
}

/** In insert order: a table comes after those it references. Deletes run in reverse. */
const CHILD_TABLES: readonly ChildTable[] = [
  {
    name: 'player',
    key: 'id',
    rowsOf: (session) =>
      session.players.map((player) => ({ key: player.id, columns: playerColumns(player) })),
  },
  {
    name: 'venue',
    key: 'venue_number',
    rowsOf: (session) =>
      session.venues.map((venue) => ({ key: venue.venueNumber, columns: venueColumns(venue) })),
  },
  {
    name: 'proposed_date',
    key: 'id',
    versionsOf: (versions) => versions.proposedDates,
    rowsOf: (session) =>
      session.proposedDates.map((date) => ({ key: date.id, columns: proposedDateColumns(date) })),
  },
  {
    name: 'vote',
    key: 'id',
    versionsOf: (versions) => versions.votes,
    rowsOf: (session) =>
      session.votes.map((vote) => ({ key: vote.id, columns: voteColumns(vote) })),
  },
];

function insertRow(table: string, row: Columns): InStatement {
  const columns = Object.keys(row);
  return {
    sql: `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`,
    args: Object.values(row),
  };
}

function insertChild(table: ChildTable, postponementId: string, row: ChildRow): InStatement {
  return insertRow(table.name, { postponement_id: postponementId, ...row.columns });
}

/** `column = ?` for every column of the row. */
function assignments(row: Columns): string[] {
  return Object.keys(row).map((column) => `${column} = ?`);
}

function sameRow(a: Columns, b: Columns): boolean {
  return Object.entries(a).every(([column, value]) => b[column] === value);
}

/** The statements that store a new Postponement with all its parts. */
export function insertStatements(session: Postponement): InStatement[] {
  return [
    insertRow('postponement', postponementColumns(session)),
    ...CHILD_TABLES.flatMap((table) =>
      table.rowsOf(session).map((row) => insertChild(table, session.id, row)),
    ),
  ];
}

interface ChildChanges {
  readonly guards: InStatement[];
  readonly deletes: InStatement[];
  readonly inserts: InStatement[];
  readonly updates: InStatement[];
}

/**
 * Aborts the batch unless the counter that `current` selects still has its loaded value; a
 * row that is gone reads as `NULL` and aborts too.
 */
function guard(loaded: number, current: { sql: string; args: InValue[] }): InStatement {
  return {
    sql: `INSERT INTO conflict_guard (expected, actual) VALUES (?, (${current.sql}))`,
    args: [loaded, ...current.args],
  };
}

function childChanges(
  table: ChildTable,
  loaded: LoadedPostponement,
  after: Postponement,
): ChildChanges {
  const id = after.id;
  const oldRows = new Map(table.rowsOf(loaded.session).map((row) => [row.key, row.columns]));
  const newRows = table.rowsOf(after);
  const kept = new Set(newRows.map((row) => row.key));
  const own = `postponement_id = ? AND ${table.key} = ?`;
  const updated = newRows.filter((row) => {
    const old = oldRows.get(row.key);
    return old !== undefined && !sameRow(old, row.columns);
  });
  const updatedKeys = new Set<Value>(updated.map((row) => row.key));
  return {
    guards: [...(table.versionsOf?.(loaded.versions) ?? [])]
      .filter(([key]) => updatedKeys.has(key))
      .map(([key, version]) =>
        guard(version, { sql: `SELECT version FROM ${table.name} WHERE ${own}`, args: [id, key] }),
      ),
    // No guard on the row: a deleted Proposed Date takes the strict root guard, and two removals
    // of one Player agree.
    deletes: [...oldRows.keys()]
      .filter((key) => !kept.has(key))
      .map((key) => ({ sql: `DELETE FROM ${table.name} WHERE ${own}`, args: [id, key] })),
    inserts: newRows
      .filter((row) => !oldRows.has(row.key))
      .map((row) => insertChild(table, id, row)),
    updates: updated.map((row) => ({
      sql: `UPDATE ${table.name} SET ${[
        ...assignments(row.columns),
        ...(table.versionsOf ? ['version = version + 1'] : []),
      ].join(', ')} WHERE ${own}`,
      args: [...Object.values(row.columns), id, row.key],
    })),
  };
}

/**
 * A change that depends on the whole Postponement tolerates no other save since the load, so
 * it checks `revision`; any other tolerates every save that left the Postponement itself alone.
 */
function rootGuard(id: string, versions: RowVersions, strict: boolean): InStatement {
  const counter = strict ? 'revision' : 'version';
  return guard(versions[counter], {
    sql: `SELECT ${counter} FROM postponement WHERE id = ?`,
    args: [id],
  });
}

function deletesProposedDate(before: Postponement, after: Postponement): boolean {
  const kept = new Set(after.proposedDates.map((date) => date.id));
  return before.proposedDates.some((date) => !kept.has(date.id));
}

/** The columns of `after` that differ from `before`. */
function changedColumns(before: Columns, after: Columns): Columns {
  return Object.fromEntries(
    Object.entries(after).filter(([column, value]) => before[column] !== value),
  );
}

/**
 * Moves the counters and writes the changed columns only: a rival schedule check may have saved
 * another source's Check Time since the load.
 */
function rootUpdate(id: string, changed: Columns, movesVersion: boolean): InStatement {
  const sets = [
    ...assignments(changed),
    ...(movesVersion ? ['version = version + 1'] : []),
    'revision = revision + 1',
  ];
  return {
    sql: `UPDATE postponement SET ${sets.join(', ')} WHERE id = ?`,
    args: [...Object.values(changed), id],
  };
}

/**
 * The batch that turns the loaded rows into `session`, writing only what differs and guarded
 * against a rival save of the same parts (ADR-0033); empty when nothing differs. Deletes come
 * before inserts, so a removed Player's name is free again for a new one.
 */
export function changeStatements(loaded: LoadedPostponement, session: Postponement): InStatement[] {
  const children = CHILD_TABLES.map((table) => childChanges(table, loaded, session));
  const rows = [
    ...children.toReversed().flatMap((changes) => changes.deletes),
    ...children.flatMap((changes) => changes.inserts),
    ...children.flatMap((changes) => changes.updates),
  ];
  const changed = changedColumns(postponementColumns(loaded.session), postponementColumns(session));
  if (rows.length === 0 && Object.keys(changed).length === 0) {
    return [];
  }
  const checkTimes = checkTimeColumns(session.checkTimes);
  // A Check Time alone is no change of the Postponement itself: a Vote may land during a check.
  const changesItself = Object.keys(changed).some((column) => !(column in checkTimes));
  // Whether the Postponement returns to Draft depends on every other date.
  const strict = changesItself || deletesProposedDate(loaded.session, session);
  return [
    rootGuard(session.id, loaded.versions, strict),
    ...children.flatMap((changes) => changes.guards),
    ...rows,
    rootUpdate(session.id, changed, changesItself),
  ];
}
