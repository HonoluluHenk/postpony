import type { DateClashes } from './clashes';
import type { VenueOccupancy } from './venue-occupancy';

// ponytail: single-club by design (multi-tenancy withdrawn, ADR-0001);
// club_id is retained as a forward-compatible column only.
export const DEFAULT_CLUB_ID = 'default-club';

/** How many players a side must field for a match: `maxPlayers` is full strength, `minPlayers` the smallest side that can still play (ADR-0027). */
export interface MatchFormat {
  name: string;
  minPlayers: number;
  maxPlayers: number;
}

/** The format every new Postponement gets (ADR-0027); the single declaration `create`, read-time normalization, and the test fixture read so they cannot drift. `name` is stored but read by no UI or logic yet. */
export const DEFAULT_MATCH_FORMAT: MatchFormat = {
  name: 'STT Mannschaft',
  minPlayers: 2,
  maxPlayers: 3,
};

// Closed sets: each array is the single source of its union and of the stored-row
// schema's picklist (`session-store.ts`), so a new member reaches both.
export const TEAMS = ['home', 'away'] as const;
export type Team = (typeof TEAMS)[number];

export const POSTPONEMENT_STATUSES = ['Draft', 'Voting', 'Confirmed'] as const;
export type PostponementStatus = (typeof POSTPONEMENT_STATUSES)[number];

export const VOTE_TYPES = ['Yes', 'No', 'IfNecessary'] as const;
export type VoteType = (typeof VOTE_TYPES)[number];

export const VENUE_OCCUPANCY_LIMITS = [1, 2, 3, 4] as const;
export type VenueOccupancyLimit = (typeof VENUE_OCCUPANCY_LIMITS)[number];

/** A source of a schedule check: a team's schedule, or the home club's schedule that feeds Venue Occupancy. */
export const CHECK_SOURCES = ['home', 'away', 'venueOccupancy'] as const;
export type CheckSource = (typeof CHECK_SOURCES)[number];

/** Check Time per source, an ISO instant like `createdAt`; a source that was never fetched has no entry (ADR-0035). */
export type CheckTimes = Readonly<Partial<Record<CheckSource, string>>>;

/** click-tt identity of a team; the scraper addresses teams by this triple (ADR-0022). */
export interface ClickTtTeamIdentity {
  championship: string;
  group: string;
  teamtable: string;
}

export interface Player {
  id: string;
  name: string;
  teamId: Team;
}

/** A hall a postponed Match could be played in, scraped from the click-tt club page and snapshotted onto the Postponement at creation. */
export interface Venue {
  venueNumber: number;
  name: string;
  /** Short display name for dropdowns, e.g. "Turnhalle orange". Computed from `name` at creation. */
  shortName: string;
  address: string;
  postalCode: string;
  city: string;
}

export interface Postponement {
  id: string;
  clubId: string;
  name: string;
  matchFormat: MatchFormat;
  /** Club name of the home side; '' only on rows stored before the field existed. */
  homeTeam: string;
  /** Club name of the guest side; '' only on rows stored before the field existed. */
  guestTeam: string;
  homeTeamIdentity?: ClickTtTeamIdentity;
  guestTeamIdentity?: ClickTtTeamIdentity;
  organizerCaptainPasswordHash: string;
  opponentCaptainPasswordHash: string;
  homePlayerPasswordHash: string;
  awayPlayerPasswordHash: string;
  opponentCaptainPassword: string;
  homePlayerPassword: string;
  awayPlayerPassword: string;
  status: PostponementStatus;
  organizerTeam: Team;
  reopenCount: number;
  confirmedProposedDateId?: string;
  /** True when the last schedule check failed transiently, so dates saved around then may lack fresh clash data. Cleared by the next successful check. */
  clashDataStale?: boolean;
  checkTimes: CheckTimes;
  players: Player[];
  venues: Venue[];
  proposedDates: ProposedDate[];
  votes: Vote[];
  originalMatchDateTime?: string; // format YYYY-MM-DDTHH:mm, ISO storage form; YYYY-MM-DD when click-tt has no time yet (it shows 00:00)
  createdAt: string;
}

export interface ProposedDate {
  id: string;
  sessionId: string;
  dateTimeRange: {
    start: string; // ISO string
    end: string; // ISO string
  };
  proposerId: string;
  /** venue number this date applies to; absent means venue 1 (legacy dates predate venues). */
  venueNumber?: number;
  /** Maximum other home Matches at this venue in the buffered window; absent means unlimited (legacy and manually added dates). */
  venueOccupancyLimit?: VenueOccupancyLimit;
  /** whether either team may vote on this date; closed dates are hidden from all polls and cannot be confirmed. */
  votable: boolean;
  /** whether the opponent team may vote on this date; only settable on votable dates. Off hides the date from the opponent team's poll and blocks confirmation. */
  opponentVotable: boolean;
  /** whether the opponent captain accepted this date; a date must be accepted to be confirmed. */
  accepted: boolean;
  /** per-team schedule Clashes from the last check that ran on this date; absent when never checked or the scrape failed. */
  clashes?: DateClashes;
  /** Venue Occupancy snapshot from the last check; absent when never checked, the occupancy scrape failed, or the session has no club id. */
  venueOccupancy?: VenueOccupancy;
}

export interface Vote {
  id: string;
  proposedDateId: string;
  participantId: string;
  type: VoteType;
}

export interface VoteTallyItem {
  id: string;
  display: string;
  yes: number;
  no: number;
  ifNecessary: number;
}
