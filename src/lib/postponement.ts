import type { Temporal } from '@js-temporal/polyfill';
import thenby from 'thenby';
import { type AppLocale, getTranslation } from '../locales';
import { generateId } from './crypto-utils';
import { ConfirmedLockError, InternalError } from './errors';
import {
  type ClickTtTeamIdentity,
  DEFAULT_CLUB_ID,
  DEFAULT_MATCH_FORMAT,
  type Player,
  type Postponement,
  type ProposedDate,
  type Team,
  type Venue,
  type Vote,
  VOTE_TYPES,
  type VoteType,
} from './models';
import { formatIsoToLocaleTokens } from './temporal-utils';

// tsx resolves 'thenby' to its CJS build, whose named export (firstBy)
// the ESM loader doesn't detect; the real function always hangs off the default,
// so read it off there. Works under node-ESM, tsx, and vitest alike. The typings
// declare no `firstBy` on the default, hence the cast.
// eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- see above
const firstBy = (thenby as { firstBy?: typeof thenby }).firstBy ?? thenby;

export interface VoteTally {
  yes: number;
  no: number;
  ifNecessary: number;
}

/** The four cascading availability bands a date can rank into (ADR-0027). */
export type AvailabilityGroupKind =
  'fullStrength' | 'withIfNecessary' | 'reducedStrength' | 'notPlayable';

/** One availability group: its band kind plus its dates in ranked order (ADR-0027). */
export interface AvailabilityGroup {
  kind: AvailabilityGroupKind;
  dates: ProposedDate[];
}

/** Narrows an unvalidated value to one of the `VOTE_TYPES`. */
export function isVoteType(value: unknown): value is VoteType {
  return VOTE_TYPES.some((type) => type === value);
}

/** One submitted Vote intent: a Proposed Date id and its unvalidated value. */
export interface VoteSubmission {
  dateId: string;
  value: unknown;
}

/**
 * Derives a Postponement's display name from its typed match details:
 * "Home vs Guest – <original date/time>" in the given locale's words and input
 * tokens (e.g. `Thun gegen Ostermundigen – 29.08.2026 16:00`). Shared by the manual and
 * click-tt creation paths so both name the session identically.
 */
export function derivePostponementName(
  homeTeam: string,
  guestTeam: string,
  originalMatchDateTime: string | undefined,
  locale: AppLocale,
): string {
  const dateTime = originalMatchDateTime
    ? formatIsoToLocaleTokens(originalMatchDateTime, locale)
    : '';
  const base = getTranslation(locale, 'match_up', { homeTeam, guestTeam });
  return dateTime ? `${base} – ${dateTime}` : base;
}

/**
 * The stable order every on-screen Proposed Date list renders in: ascending by
 * start date/time, with the id as a deterministic tie-break for identical
 * starts (e.g. a re-proposed duplicate).
 */
export function sortedProposedDates(dates: readonly ProposedDate[]): ProposedDate[] {
  return [...dates].sort(
    firstBy((pd: ProposedDate) => pd.dateTimeRange.start).thenBy((pd: ProposedDate) => pd.id),
  );
}

/** The Opponent Captain's side: the one opposite the organizer's `organizerTeam`. */
export function opponentTeam(session: Pick<Postponement, 'organizerTeam'>): Team {
  return session.organizerTeam === 'home' ? 'away' : 'home';
}

/**
 * A side's join page: the link its Players get, with the side's Player Password
 * as `?token=` (ADR-0013). The one place that builds it, token encoded.
 */
export function joinPageUrl(
  baseUrl: string,
  session: Pick<Postponement, 'id' | 'homePlayerPassword' | 'awayPlayerPassword'>,
  team: Team,
): string {
  const playerPassword = team === 'home' ? session.homePlayerPassword : session.awayPlayerPassword;
  return `${baseUrl}/join/${session.id}/${team}?token=${encodeURIComponent(playerPassword)}`;
}

/** The confirmed date while Confirmed; undefined otherwise (a reopen keeps the id as history). */
export function confirmedDate(
  session: Pick<Postponement, 'status' | 'proposedDates' | 'confirmedProposedDateId'>,
): ProposedDate | undefined {
  return session.status === 'Confirmed'
    ? session.proposedDates.find((date) => date.id === session.confirmedProposedDateId)
    : undefined;
}

/** A side's stored club name; `undefined` for the '' a row stored before team names existed carries. */
export function storedTeamName(
  session: Pick<Postponement, 'homeTeam' | 'guestTeam'>,
  team: Team,
): string | undefined {
  const name = team === 'home' ? session.homeTeam : session.guestTeam;
  return name === '' ? undefined : name;
}

/** A side's club name, its role ("Home team" / "Guest team") as the fallback. */
export function teamName(
  session: Pick<Postponement, 'homeTeam' | 'guestTeam'>,
  team: Team,
  t: (key: 'home_team' | 'away_team') => string,
): string {
  return storedTeamName(session, team) ?? t(team === 'home' ? 'home_team' : 'away_team');
}

/**
 * The one definition of "same name" within a team: letter case and surrounding spaces do not count.
 * ponytail: no Unicode normalization; upgrade to NFKC plus locale-aware folding if a
 * look-alike duplicate ever shows up.
 */
export function playerNameKey(name: string): string {
  return name.trim().toLowerCase();
}

// One collator for all locales, so every viewer sees the same order (ADR-0033).
const ROSTER_COLLATOR = new Intl.Collator('de-CH', { numeric: true });

/** A team's Players by name: the one order every page and partial lists them in. */
export function teamRoster(session: Pick<Postponement, 'players'>, team: Team): Player[] {
  return session.players
    .filter((p) => p.teamId === team)
    .sort((a, b) => ROSTER_COLLATOR.compare(a.name, b.name));
}

/** Whether a Player of the team already carries the name (see `playerNameKey`). */
export function isPlayerNameTaken(
  session: Pick<Postponement, 'players'>,
  team: Team,
  name: string,
): boolean {
  const key = playerNameKey(name);
  return teamRoster(session, team).some((p) => playerNameKey(p.name) === key);
}

/**
 * Makes names unique per team without dropping a Player: the first one keeps the name, a
 * later one gets the next free "<name> (n)". All arriving names are reserved up front, so a
 * suffix never collides with a Player further down the list.
 */
export function withUniquePlayerNames(players: readonly Player[]): Player[] {
  const keyOf = (team: Team, name: string): string => `${team}:${playerNameKey(name)}`;
  const reserved = new Set(players.map((p) => keyOf(p.teamId, p.name)));
  const seen = new Set<string>();
  const unique: Player[] = [];
  for (const player of players) {
    const key = keyOf(player.teamId, player.name);
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(player);
      continue;
    }
    const suffixed = (n: number): string => `${player.name.trim()} (${n})`;
    let n = 2;
    while (reserved.has(keyOf(player.teamId, suffixed(n)))) {
      n++;
    }
    reserved.add(keyOf(player.teamId, suffixed(n)));
    unique.push({ ...player, name: suffixed(n) });
  }
  return unique;
}

/** Proposed Dates can be created only while a Postponement is Draft or Voting. */
export function canCreateProposedDates(status: Postponement['status']): boolean {
  return status === 'Draft' || status === 'Voting';
}

/**
 * A Confirmed Postponement is locked until a reopen: no player is added or removed,
 * no Proposed Date is hidden, shown or deleted, the Opponent Captain's Votable and
 * Accepted stay as they are.
 */
export function canChangeDatesAndPlayers(status: Postponement['status']): boolean {
  return status !== 'Confirmed';
}

/** The domain's Confirmed lock: throws `ConfirmedLockError` unless `canChangeDatesAndPlayers`. */
export function requireChangesOpen(session: Postponement): void {
  if (!canChangeDatesAndPlayers(session.status)) {
    throw new ConfirmedLockError();
  }
}

/**
 * The Postponement domain module: the rules for one postponement, as pure operations that
 * take a session and return a new session (handlers write it back to the store).
 *
 * Non-determinism sits behind two overridable methods — `newId` and `now` — with real
 * defaults in production; tests subclass and override them for deterministic assertions.
 * The class is the test surface, so tests never construct a Hono context.
 */
export interface CreatePostponementInput {
  homeTeam: string;
  guestTeam: string;
  originalMatchDateTime?: string | undefined;
  locale: AppLocale;
  clubId?: string | undefined;
  organizerTeam: Team;
  homeTeamIdentity?: ClickTtTeamIdentity | undefined;
  guestTeamIdentity?: ClickTtTeamIdentity | undefined;
  players: readonly Player[];
  venues: readonly Venue[];
  organizerCaptainPasswordHash: string;
  opponentCaptainPasswordHash: string;
  homePlayerPasswordHash: string;
  awayPlayerPasswordHash: string;
  opponentCaptainPassword: string;
  homePlayerPassword: string;
  awayPlayerPassword: string;
}

export class PostponementRules {
  newId(): string {
    return generateId();
  }

  /**
   * Creates a new Draft Postponement from scraped match details and already-computed
   * password hashes (hashing happens in the route, at the trust boundary). Owns the
   * Draft invariants — status, organizer team, empty Proposed Dates and Votes — derives
   * the display name, mints the id through `newId` and stamps `createdAt` with `now`, the
   * request clock's instant, so creation is deterministic under test.
   */
  create(input: CreatePostponementInput, now: Temporal.Instant): Postponement {
    return {
      id: this.newId(),
      clubId: input.clubId ?? DEFAULT_CLUB_ID,
      name: derivePostponementName(
        input.homeTeam,
        input.guestTeam,
        input.originalMatchDateTime,
        input.locale,
      ),
      matchFormat: DEFAULT_MATCH_FORMAT,
      homeTeam: input.homeTeam,
      guestTeam: input.guestTeam,
      organizerCaptainPasswordHash: input.organizerCaptainPasswordHash,
      opponentCaptainPasswordHash: input.opponentCaptainPasswordHash,
      homePlayerPasswordHash: input.homePlayerPasswordHash,
      awayPlayerPasswordHash: input.awayPlayerPasswordHash,
      opponentCaptainPassword: input.opponentCaptainPassword,
      homePlayerPassword: input.homePlayerPassword,
      awayPlayerPassword: input.awayPlayerPassword,
      status: 'Draft',
      organizerTeam: input.organizerTeam,
      ...(input.homeTeamIdentity === undefined ? {} : { homeTeamIdentity: input.homeTeamIdentity }),
      ...(input.guestTeamIdentity === undefined
        ? {}
        : { guestTeamIdentity: input.guestTeamIdentity }),
      reopenCount: 0,
      checkTimes: {},
      players: withUniquePlayerNames(input.players),
      venues: [...input.venues],
      proposedDates: [],
      votes: [],
      ...(input.originalMatchDateTime === undefined
        ? {}
        : { originalMatchDateTime: input.originalMatchDateTime }),
      createdAt: now.toString({ smallestUnit: 'millisecond' }),
    };
  }

  /**
   * Registers a participant on a team: matches an existing player by name (`playerNameKey`)
   * or by id, or creates a new one. Returns the (possibly unchanged) session and the resolved
   * player, or `undefined` when neither a name nor a valid selection was given.
   */
  registerParticipant(
    session: Postponement,
    team: Team,
    input: {
      name?: string | undefined;
      playerId?: string | undefined;
    },
  ): {
    session: Postponement;
    player: Player | undefined;
  } {
    const teamPlayers = teamRoster(session, team);

    const name = (input.name ?? '').trim();
    if (name) {
      const existing = teamPlayers.find((p) => playerNameKey(p.name) === playerNameKey(name));
      if (existing) {
        return { session, player: existing };
      }
      const player: Player = { id: this.newId(), name, teamId: team };
      return { session: { ...session, players: [...session.players, player] }, player };
    }

    const selectedId = input.playerId ?? '';
    if (selectedId) {
      return { session, player: teamPlayers.find((p) => p.id === selectedId) };
    }

    return { session, player: undefined };
  }

  /**
   * Adds a new player, to the home team by default. Handlers refuse a taken name first, so
   * reaching the throw is a bug.
   */
  addPlayer(
    session: Postponement,
    name: string,
    teamId: Team = 'home',
  ): {
    session: Postponement;
    player: Player;
  } {
    requireChangesOpen(session);
    if (isPlayerNameTaken(session, teamId, name)) {
      throw new InternalError(
        `Postponement ${session.id}: cannot add Player "${name}" to team ${teamId}, the name is already on that team`,
      );
    }
    const player: Player = { id: this.newId(), name, teamId };
    return { session: { ...session, players: [...session.players, player] }, player };
  }

  /**
   * Removes a roster player and cascade-deletes their votes so tallies stay consistent.
   * A no-op for an unknown player id.
   */
  removePlayer(session: Postponement, playerId: string): Postponement {
    requireChangesOpen(session);
    if (!session.players.some((p) => p.id === playerId)) {
      return session;
    }
    return {
      ...session,
      players: session.players.filter((p) => p.id !== playerId),
      votes: session.votes.filter((v) => v.participantId !== playerId),
    };
  }

  /**
   * Adds a Proposed Date. `start` must already be a normalized ISO datetime string.
   * The first date moves the session from `Draft` to `Voting`; later adds keep `Voting`.
   * New dates are votable by both teams immediately. `venueNumber` and
   * `venueOccupancyLimit` are stored only when given; the former defaults to venue 1.
   * Returns `undefined` when the Postponement is Confirmed.
   */
  proposeDate(
    session: Postponement,
    start: string,
    proposerId: string,
    venueNumber?: number,
    venueOccupancyLimit?: ProposedDate['venueOccupancyLimit'],
  ):
    | {
        session: Postponement;
        proposedDate: ProposedDate;
      }
    | undefined {
    if (!canCreateProposedDates(session.status)) {
      return undefined;
    }

    // Placeholder: the UI collects a single instant, not a duration, so start and end
    // match pending a real duration model.
    const proposedDate: ProposedDate = {
      id: this.newId(),
      sessionId: session.id,
      dateTimeRange: { start, end: start },
      proposerId,
      votable: true,
      opponentVotable: true,
      accepted: false,
      ...(venueNumber !== undefined ? { venueNumber } : {}),
      ...(venueOccupancyLimit !== undefined ? { venueOccupancyLimit } : {}),
    };
    return {
      session: {
        ...session,
        status: session.status === 'Draft' ? 'Voting' : session.status,
        proposedDates: [...session.proposedDates, proposedDate],
      },
      proposedDate,
    };
  }

  /**
   * Records or updates a participant's Vote on a Proposed Date. At most one Vote per
   * participant per Proposed Date; re-voting updates the existing Vote.
   */
  castVote(
    session: Postponement,
    proposedDateId: string,
    participantId: string,
    type: Vote['type'],
  ): Postponement {
    const existing = session.votes.find(
      (v) => v.proposedDateId === proposedDateId && v.participantId === participantId,
    );

    if (existing) {
      const votes = session.votes.map((v) => (v === existing ? { ...v, type } : v));
      return { ...session, votes };
    }

    const vote: Vote = { id: this.newId(), proposedDateId, participantId, type };
    return { ...session, votes: [...session.votes, vote] };
  }

  /**
   * Applies a batch of submitted Votes for one participant on `team`: casts only
   * submissions that target a date in that team's poll (`pollDates`) and carry a
   * whitelisted value, one `castVote` per surviving submission. `changed` reports
   * whether any submission was applied — the shared "was an update made" signal both
   * join vote handlers render (a re-cast of the same value still counts, matching the
   * GET path's one-click upsert).
   */
  applyVotes(
    session: Postponement,
    participantId: string,
    submitted: readonly VoteSubmission[],
    team: Team,
  ): {
    session: Postponement;
    changed: boolean;
  } {
    const votableIds = new Set(this.pollDates(session, team).map((pd) => pd.id));
    let updated = session;
    let changed = false;
    for (const { dateId, value } of submitted) {
      if (!votableIds.has(dateId) || !isVoteType(value)) {
        continue;
      }
      updated = this.castVote(updated, dateId, participantId, value);
      changed = true;
    }
    return { session: updated, changed };
  }

  /**
   * Counts a Proposed Date's Votes. When `team` is provided, only counts votes from
   * participants on that team.
   */
  tallyFor(session: Postponement, proposedDate: ProposedDate, team?: Team): VoteTally {
    const teamPlayerIds = team ? new Set(teamRoster(session, team).map((p) => p.id)) : null;
    const dateVotes = session.votes.filter(
      (v) =>
        v.proposedDateId === proposedDate.id
        && (!teamPlayerIds || teamPlayerIds.has(v.participantId)),
    );
    return {
      yes: dateVotes.filter((v) => v.type === 'Yes').length,
      no: dateVotes.filter((v) => v.type === 'No').length,
      ifNecessary: dateVotes.filter((v) => v.type === 'IfNecessary').length,
    };
  }

  /**
   * Ranks a team's votable Proposed Dates into the four cascading availability
   * groups (ADR-0027): full strength, with-necessary, reduced strength, then not
   * playable — each taking only what the earlier groups left, empty bands
   * omitted. Counts the viewing team's own votes only (`yes` for firm votes,
   * availability = `yes + ifNecessary`). The organizer team also sees non-votable
   * (closed) dates, forced into the last band whatever their tally; the opponent
   * page's votable-only surface never receives them.
   */
  availabilityRanking(session: Postponement, team: Team): AvailabilityGroup[] {
    const { minPlayers, maxPlayers } = session.matchFormat;

    const scoreOf = (pd: ProposedDate): VoteTally => this.tallyFor(session, pd, team);
    const availabilityOf = (counts: VoteTally): number => counts.yes + counts.ifNecessary;

    const byRank =
      (fullStrength: boolean) =>
      (a: ProposedDate, b: ProposedDate): number => {
        const aCounts = scoreOf(a);
        const bCounts = scoreOf(b);
        if (fullStrength) {
          if (aCounts.yes !== bCounts.yes) {
            return bCounts.yes - aCounts.yes;
          }
          if (aCounts.ifNecessary !== bCounts.ifNecessary) {
            return bCounts.ifNecessary - aCounts.ifNecessary;
          }
        } else {
          const aAvailability = availabilityOf(aCounts);
          const bAvailability = availabilityOf(bCounts);
          if (aAvailability !== bAvailability) {
            return bAvailability - aAvailability;
          }
        }
        if (a.dateTimeRange.start !== b.dateTimeRange.start) {
          return a.dateTimeRange.start < b.dateTimeRange.start ? -1 : 1;
        }
        return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
      };

    const fullStrength: ProposedDate[] = [];
    const withIfNecessary: ProposedDate[] = [];
    const reducedStrength: ProposedDate[] = [];
    const notPlayable: ProposedDate[] = [];

    for (const pd of this.votableDates(session)) {
      const counts = scoreOf(pd);
      const availability = availabilityOf(counts);
      if (counts.yes >= maxPlayers) {
        fullStrength.push(pd);
      } else if (availability >= maxPlayers) {
        withIfNecessary.push(pd);
      } else if (availability >= minPlayers) {
        reducedStrength.push(pd);
      } else {
        notPlayable.push(pd);
      }
    }

    if (team === session.organizerTeam) {
      for (const pd of session.proposedDates) {
        if (!pd.votable) {
          notPlayable.push(pd);
        }
      }
    }

    const groups: AvailabilityGroup[] = [
      { kind: 'fullStrength', dates: fullStrength.sort(byRank(true)) },
      { kind: 'withIfNecessary', dates: withIfNecessary.sort(byRank(false)) },
      { kind: 'reducedStrength', dates: reducedStrength.sort(byRank(false)) },
      { kind: 'notPlayable', dates: notPlayable.sort(byRank(false)) },
    ];
    return groups.filter((group) => group.dates.length > 0);
  }

  /**
   * Returns the Proposed Dates that are open for voting, in ascending date
   * order. The single source of truth for "which dates can be voted on": the vote poll
   * filter and the vote guard must both call this so they cannot drift apart.
   */
  votableDates(session: Postponement): ProposedDate[] {
    return sortedProposedDates(session.proposedDates.filter((pd) => pd.votable));
  }

  /**
   * Sets whether a Proposed Date is open for voting by either team.
   */
  setVotable(session: Postponement, proposedDateId: string, votable: boolean): Postponement {
    requireChangesOpen(session);
    const proposedDates = session.proposedDates.map((pd) =>
      pd.id === proposedDateId ? { ...pd, votable } : pd,
    );
    return { ...session, proposedDates };
  }

  /**
   * Sets whether the opponent team may vote on a Proposed Date. Only meaningful on a
   * votable date: turning a non-votable date's opponent votable off is a no-op
   * returning the session unchanged.
   */
  setOpponentVotable(
    session: Postponement,
    proposedDateId: string,
    opponentVotable: boolean,
  ): Postponement {
    requireChangesOpen(session);
    const date = session.proposedDates.find((pd) => pd.id === proposedDateId);
    if (!date?.votable) {
      return session;
    }
    const proposedDates = session.proposedDates.map((pd) =>
      pd.id === proposedDateId ? { ...pd, opponentVotable } : pd,
    );
    return { ...session, proposedDates };
  }

  /**
   * Sets whether the opponent captain accepts a Proposed Date. A symmetric toggle
   * mirroring `setVotable`.
   */
  setAccepted(session: Postponement, proposedDateId: string, accepted: boolean): Postponement {
    requireChangesOpen(session);
    const proposedDates = session.proposedDates.map((pd) =>
      pd.id === proposedDateId ? { ...pd, accepted } : pd,
    );
    return { ...session, proposedDates };
  }

  /**
   * The Proposed Dates a team's poll shows. The organizer's own team sees every votable
   * date; the opponent team (the side opposite `organizerTeam`) has dates whose
   * `opponentVotable` is off hidden from their poll only. `votableDates` stays symmetric
   * for the organizer view.
   */
  pollDates(session: Postponement, team: Team): ProposedDate[] {
    const votable = this.votableDates(session);
    if (team === session.organizerTeam) {
      return votable;
    }
    return votable.filter((pd) => pd.opponentVotable);
  }

  /**
   * Locks a date as final when it is votable, opponent-votable, accepted, and the
   * postponement is not already Confirmed. A no-op for an unknown or ineligible date.
   */
  confirmDate(session: Postponement, proposedDateId: string): Postponement {
    const date = session.proposedDates.find((pd) => pd.id === proposedDateId);
    if (
      session.status === 'Confirmed'
      || !date?.votable
      || !date.opponentVotable
      || !date.accepted
    ) {
      return session;
    }
    return { ...session, status: 'Confirmed', confirmedProposedDateId: proposedDateId };
  }

  /**
   * Reopens a Confirmed session back to `Voting`. The locked date stays as history in
   * `confirmedProposedDateId`; all votes and per-date votable flags are kept.
   */
  reopen(session: Postponement): Postponement {
    return {
      ...session,
      status: 'Voting',
      reopenCount: session.reopenCount + 1,
    };
  }

  /**
   * Deletes a Proposed Date and cascade-deletes its Votes. A no-op for an unknown
   * date id, so deleting twice or deleting a never-existing date leaves the session
   * unchanged. Deleting the last date of a Voting Postponement moves it back to
   * Draft (ADR-0030), mirroring `proposeDate`'s Draft→Voting; other statuses stay.
   * If the deleted date is the confirmed-history date (after a reopen), the dangling
   * `confirmedProposedDateId` is cleared with it.
   */
  deleteProposedDate(session: Postponement, proposedDateId: string): Postponement {
    requireChangesOpen(session);
    if (!session.proposedDates.some((pd) => pd.id === proposedDateId)) {
      return session;
    }
    const proposedDates = session.proposedDates.filter((pd) => pd.id !== proposedDateId);
    const { confirmedProposedDateId, ...rest } = session;
    return {
      ...rest,
      status: session.status === 'Voting' && proposedDates.length === 0 ? 'Draft' : session.status,
      proposedDates,
      votes: session.votes.filter((v) => v.proposedDateId !== proposedDateId),
      ...(confirmedProposedDateId === undefined || confirmedProposedDateId === proposedDateId
        ? {}
        : { confirmedProposedDateId }),
    };
  }

  /**
   * Own-team completion per Proposed Date, keyed by date id. "Voted" counts team players
   * with a Vote on that date (any type); `total` is all team players — roster plus any
   * added names, joined or not. `nonVoters` lists the team players without a Vote on that
   * date; `joined` marks whether the player ever cast a Vote anywhere in the session.
   */
  teamCompletion(session: Postponement, team: Team): Record<string, DateCompletion> {
    const teamPlayers = teamRoster(session, team);
    const playerIds = new Set(teamPlayers.map((p) => p.id));

    const joinedIds = joinedPlayerIds(session, playerIds);

    const result: Record<string, DateCompletion> = {};
    for (const pd of session.proposedDates) {
      const dateVoterIds = new Set(
        session.votes.filter((v) => v.proposedDateId === pd.id).map((v) => v.participantId),
      );
      const voted = teamPlayers.filter((p) => dateVoterIds.has(p.id)).length;
      const nonVoters = teamPlayers
        .filter((p) => !dateVoterIds.has(p.id))
        .map((player) => ({
          playerId: player.id,
          playerName: player.name,
          joined: joinedIds.has(player.id),
        }));
      result[pd.id] = { voted, total: teamPlayers.length, nonVoters };
    }
    return result;
  }

  /**
   * View data for the organizer's own-team completion table: per Proposed Date, the vote
   * type (or `null` for "no vote") and joined flag of every team player in roster order, plus the per-date
   * "N/M voted" count and the non-voter list with the never-joined marking. Reuses
   * `teamCompletion` for the count and the non-voter list.
   */
  ownTeamResults(session: Postponement, team: Team): OwnTeamDateResults[] {
    const teamPlayers = teamRoster(session, team);
    const teamPlayerIds = new Set(teamPlayers.map((p) => p.id));
    const joinedIds = joinedPlayerIds(session, teamPlayerIds);
    const completion = this.teamCompletion(session, team);

    return sortedProposedDates(session.proposedDates).map((pd) => {
      const voteByPlayerId = new Map(
        session.votes
          .filter((v) => v.proposedDateId === pd.id && teamPlayerIds.has(v.participantId))
          .map((v) => [v.participantId, v.type]),
      );
      const dateCompletion = completion[pd.id] ?? {
        voted: 0,
        total: teamPlayers.length,
        nonVoters: [],
      };
      return {
        dateId: pd.id,
        start: pd.dateTimeRange.start,
        votes: teamPlayers.map((p) => ({
          playerId: p.id,
          playerName: p.name,
          vote: voteByPlayerId.get(p.id) ?? null,
          joined: joinedIds.has(p.id),
        })),
        voted: dateCompletion.voted,
        total: dateCompletion.total,
        nonVoters: dateCompletion.nonVoters,
      };
    });
  }
}

/**
 * The given players who cast any Vote in the session.
 * ponytail: "joined" is inferred from having cast any vote; there is no explicit
 * joined flag yet, so a registered-but-never-voted player is indistinguishable from
 * a never-joined roster player. Upgrade path: persist a joined marker on Player.
 */
function joinedPlayerIds(session: Postponement, playerIds: ReadonlySet<string>): Set<string> {
  return new Set(
    session.votes.filter((v) => playerIds.has(v.participantId)).map((v) => v.participantId),
  );
}

export interface NonVoter {
  playerId: string;
  playerName: string;
  joined: boolean;
}

export interface DateCompletion {
  voted: number;
  total: number;
  nonVoters: NonVoter[];
}

export interface OwnTeamVoteCell {
  playerId: string;
  playerName: string;
  vote: Vote['type'] | null;
  /** Whether the player voted on any date (see `joinedPlayerIds`). */
  joined: boolean;
}

export interface OwnTeamDateResults {
  dateId: string;
  /** ISO start of the Proposed Date. */
  start: string;
  votes: OwnTeamVoteCell[];
  voted: number;
  total: number;
  nonVoters: NonVoter[];
}
