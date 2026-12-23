import type { Client } from '@libsql/client/web';
import * as v from 'valibot';
import {
  type CheckTimes,
  DEFAULT_MATCH_FORMAT,
  type Postponement,
  type Team,
  type Vote,
  type VoteType,
} from './models';
import { withUniquePlayerNames } from './postponement';
import {
  CheckTimeSchema,
  parseStoredPostponement,
  StatusSchema,
  TeamSchema,
  VenueOccupancyLimitSchema,
  VoteTypeSchema,
} from './session-store-parse';
import { withUniqueVenueNumbers } from './venues';

/**
 * The last version of the JSON blob schema (`sessions.schema_version`). Nothing writes blobs
 * any more, so it stays; a blob with an older one goes through `normalize()` when it is read.
 */
export const CURRENT_SCHEMA_VERSION = 3;
// History: v0 → v1 introduced migrate-once (`normalize()`); v1 → v2 re-runs the
// extended `normalize()`, because v1 rows can still hold values it once let
// through (`Maybe` votes, free-string teams, missing fields); v2 → v3 adds `checkTimes`.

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
 * to `CURRENT_SCHEMA_VERSION`: applied once, when a stale blob is copied into the tables.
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
 * The Postponement in a stored blob: one with an older `schema_version` passes through
 * `normalize()`, and every blob parses through `PostponementSchema`. A row without a usable
 * id/clubId is treated as absent rather than a 500.
 */
function migrateStoredData(
  id: string,
  data: unknown,
  storedSchema: number,
): Postponement | undefined {
  if (!isRecord(data) || !data['id'] || !data['clubId']) {
    return undefined;
  }
  return storedSchema >= CURRENT_SCHEMA_VERSION
    ? parseStoredPostponement(id, data)
    : normalize(id, data);
}

/** Reads a Postponement an older release stored as a blob; `undefined` when there is none. */
export async function readBlob(client: Client, id: string): Promise<Postponement | undefined> {
  const { rows } = await client.execute({
    sql: 'SELECT data, schema_version FROM sessions WHERE id = ?',
    args: [id],
  });
  const [row] = rows;
  if (!row) {
    return undefined;
  }
  const blob = row['data'];
  const data: unknown = typeof blob === 'string' ? JSON.parse(blob) : undefined;
  return migrateStoredData(id, data, Number(row['schema_version']));
}

/** One change made to a stored Postponement so that the tables accept it. */
export interface ImportRepair {
  readonly repair:
    | 'player-renamed'
    | 'orphan-vote-dropped'
    | 'duplicate-vote-dropped'
    | 'confirmed-date-dropped'
    | 'duplicate-venue-dropped';
  /** The id of the Player, Vote or Proposed Date, or the number of the Venue. */
  readonly partId: string | number;
}

export interface RepairedPostponement {
  readonly session: Postponement;
  readonly repairs: readonly ImportRepair[];
}

/**
 * Repairs what a blob could hold but the constraints of the tables refuse: a second Player of
 * one name gets a suffix, a Vote without its Player or Proposed Date goes, of several Votes by
 * one Participant on one date the last stays, a confirmed date without its Proposed Date goes
 * (every page read it as none), of several Venues with one number the first stays.
 */
export function repairForTables(session: Postponement): RepairedPostponement {
  const { confirmedProposedDateId: confirmedId, ...rest } = session;
  const players = withUniquePlayerNames(session.players);
  const venues = withUniqueVenueNumbers(session.venues);
  const playerIds = new Set(players.map((player) => player.id));
  const dateIds = new Set(session.proposedDates.map((date) => date.id));
  const cast = session.votes.filter(
    (vote) => playerIds.has(vote.participantId) && dateIds.has(vote.proposedDateId),
  );
  const slotOf = (vote: Vote): string => JSON.stringify([vote.proposedDateId, vote.participantId]);
  const lastVotes = new Set(new Map(cast.map((vote) => [slotOf(vote), vote])).values());
  const confirmedExists = confirmedId !== undefined && dateIds.has(confirmedId);
  return {
    session: {
      ...rest,
      ...(confirmedExists ? { confirmedProposedDateId: confirmedId } : {}),
      players,
      venues,
      votes: cast.filter((vote) => lastVotes.has(vote)),
    },
    repairs: [
      ...missingFrom(players, session.players).map(({ id }): ImportRepair => ({
        repair: 'player-renamed',
        partId: id,
      })),
      ...missingFrom(cast, session.votes).map(({ id }): ImportRepair => ({
        repair: 'orphan-vote-dropped',
        partId: id,
      })),
      ...cast
        .filter((vote) => !lastVotes.has(vote))
        .map(({ id }): ImportRepair => ({ repair: 'duplicate-vote-dropped', partId: id })),
      ...(confirmedId === undefined || confirmedExists
        ? []
        : [{ repair: 'confirmed-date-dropped', partId: confirmedId } satisfies ImportRepair]),
      ...missingFrom(venues, session.venues).map(({ venueNumber }): ImportRepair => ({
        repair: 'duplicate-venue-dropped',
        partId: venueNumber,
      })),
    ],
  };
}

/** The entries of `before` that a repair took out or replaced. */
function missingFrom<T>(after: readonly T[], before: readonly T[]): T[] {
  const kept = new Set(after);
  return before.filter((entry) => !kept.has(entry));
}
