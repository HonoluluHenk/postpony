import * as v from 'valibot';
import { InternalError } from './errors';
import {
  type CheckSource,
  type CheckTimes,
  type Postponement,
  POSTPONEMENT_STATUSES,
  TEAMS,
  VENUE_OCCUPANCY_LIMITS,
  VOTE_TYPES,
} from './models';

export const TeamSchema = v.picklist(TEAMS);
export const StatusSchema = v.picklist(POSTPONEMENT_STATUSES);
export const VoteTypeSchema = v.picklist(VOTE_TYPES);
export const VenueOccupancyLimitSchema = v.picklist(VENUE_OCCUPANCY_LIMITS);
export const CheckTimeSchema = v.pipe(v.string(), v.isoTimestamp());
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
 * Stored data is untrusted (anti-corruption at the adapter): every read, from the tables or
 * from an old blob, parses it into a `Postponement`. Unknown keys (retired legacy fields) are dropped.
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

export function parseStoredPostponement(
  id: string,
  data: Readonly<Record<string, unknown>>,
): Postponement {
  const result = v.safeParse(PostponementSchema, data);
  if (!result.success) {
    // Paths only: the received values may hold secrets.
    const fields = result.issues.map((issue) => v.getDotPath(issue)).join(', ');
    throw new InternalError(
      `Session ${id}: stored data does not match the Postponement shape at ${fields}`,
    );
  }
  return result.output;
}
