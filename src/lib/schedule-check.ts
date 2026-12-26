import type { Temporal } from '@js-temporal/polyfill';
import {
  type ClashesByProposedDate,
  computeClashes,
  isDateClashing,
  type OriginalMatchIdentity,
} from './clashes';
import { type ClickTT, seasonWindow, type Match } from './click-tt-scraper';
import type { AppClock } from './clock';
import { InternalError } from './errors';
import {
  type CheckSource,
  type CheckTimes,
  type ClickTtTeamIdentity,
  DEFAULT_CLUB_ID,
  type Postponement,
  type Team,
  TEAMS,
} from './models';
import { opponentTeam, PostponementRules, requireChangesOpen } from './postponement';
import { logScrapeFailure } from './scrape-errors';
import { computeVenueOccupancy, type VenueOccupancyByProposedDate } from './venue-occupancy';

/** Why a Schedule Check runs. */
export type ScheduleCheckReason =
  | {
      /** The Organizer proposed these dates; the ones that clash become non-votable (ADR-0023). */
      readonly kind: 'dates-proposed';
      readonly proposedDateIds: readonly string[];
    }
  | { readonly kind: 'organizer-recheck' }
  /** The Opponent Captain's re-check covers the own side only (ADR-0026). */
  | { readonly kind: 'opponent-recheck' };

type OrganizerReason = Exclude<ScheduleCheckReason, { readonly kind: 'opponent-recheck' }>;

/** The notices of a check that fetched nothing. */
type FailureNotice = 'check-failed' | 'refresh-failed';

/**
 * What a captain page says once, in the response to the request whose Schedule Check
 * failed, or kept the Venue Occupancy counts of an earlier one. Nothing is stored for
 * it, so a reload shows no notice (ADR-0035).
 */
export type CheckNotice = FailureNotice | 'occupancy-kept';

/** Whether a Schedule Check fetched something, and the notice to show for it. */
export type ScheduleCheckReport =
  | {
      readonly fetched: true;
      readonly notice: 'occupancy-kept' | undefined;
    }
  | {
      readonly fetched: false;
      /** Absent when dates are proposed for a hand-entered Match: there was nothing to check. */
      readonly notice: FailureNotice | undefined;
    };

export interface ScheduleCheck {
  /** The very Postponement that was passed in when nothing was fetched. */
  readonly session: Postponement;
  readonly report: ScheduleCheckReport;
}

type Season = NonNullable<ReturnType<typeof seasonWindow>>;

/** Where a Schedule Check gets its Matches from; each request may fail. */
export interface ScheduleSource {
  teamSchedule(team: ClickTtTeamIdentity): Promise<readonly Match[]>;
  /** The home Matches of a club in one season. */
  homeClubMatches(clubId: string, season: Season): Promise<readonly Match[]>;
}

/** The Schedule Check's view of click-tt: the two calls it needs. */
export function clickTtSchedules(
  clickTT: Pick<ClickTT, 'fetchMatches' | 'fetchClubMeetings'>,
): ScheduleSource {
  return {
    teamSchedule: ({ championship, group, teamtable }) =>
      clickTT.fetchMatches(championship, group, teamtable),
    homeClubMatches: (clubId, { from, to }) => clickTT.fetchClubMeetings(clubId, from, to),
  };
}

/**
 * Runs a Schedule Check: fetches the schedules the reason calls for and attaches Clashes,
 * Venue Occupancy and Check Times. A team schedule that cannot be fetched leaves the
 * Postponement as it is; a missing home club's schedule only keeps the earlier counts.
 * A failed fetch is logged and reported, never thrown.
 * Throws `ConfirmedLockError` for a Confirmed Postponement before it fetches anything.
 */
export async function runScheduleCheck(
  session: Postponement,
  reason: ScheduleCheckReason,
  clock: AppClock,
  source: ScheduleSource,
): Promise<ScheduleCheck> {
  requireChangesOpen(session);
  switch (reason.kind) {
    case 'dates-proposed':
    case 'organizer-recheck':
      return checkAllSources(session, reason, clock, source);
    case 'opponent-recheck':
      return checkOwnSide(session, clock, source);
  }
}

/** The Organizer's check: both teams' schedules and the home club's, at the same time. */
async function checkAllSources(
  session: Postponement,
  reason: OrganizerReason,
  clock: AppClock,
  source: ScheduleSource,
): Promise<ScheduleCheck> {
  const outcome = await computeClashesForSession(session, source);
  if (outcome.state !== 'ok') {
    return {
      session,
      report: { fetched: false, notice: nothingFetchedNotice(session, reason, outcome.state) },
    };
  }
  const { result } = outcome;
  return {
    // The clock is read after the fetches, so a Check Time never dates the data too early.
    session: applyClashCheckResult(
      session,
      result,
      clock.now(),
      reason.kind === 'dates-proposed' ? reason.proposedDateIds : [],
    ),
    report: {
      fetched: true,
      notice: keepsVenueOccupancy(session, result) ? 'occupancy-kept' : undefined,
    },
  };
}

/**
 * The Opponent Captain's check: the own team's schedule and, on the home side, the home
 * club's. It never touches the other team's Clashes or a `votable` switch, not even at a
 * Venue Occupancy Limit: those are the Organizer's (ADR-0026).
 */
async function checkOwnSide(
  session: Postponement,
  clock: AppClock,
  source: ScheduleSource,
): Promise<ScheduleCheck> {
  const side = opponentTeam(session);
  const result = await computeOwnSideCheck(session, side, source);
  if (result === undefined) {
    return { session, report: { fetched: false, notice: failedRecheckNotice(session) } };
  }
  const { schedule, venueOccupancy } = result;
  const checkedAt = clock.now();
  const merged = mergeOwnSideClashes(session, side, schedule, checkedAt);
  return {
    session: withVenueOccupancy(merged, venueOccupancy, checkedAt),
    // Kept counts go unmentioned: the Opponent Captain's page never shows Venue Occupancy.
    report: { fetched: true, notice: undefined },
  };
}

function nothingFetchedNotice(
  session: Postponement,
  reason: OrganizerReason,
  state: 'failed' | 'not-checkable',
): FailureNotice | undefined {
  switch (reason.kind) {
    case 'dates-proposed':
      return state === 'failed' ? 'check-failed' : undefined;
    case 'organizer-recheck':
      return failedRecheckNotice(session);
  }
}

/** The notice of a failed re-check: "showing the previous results" only when there are some. */
function failedRecheckNotice(session: Postponement): FailureNotice {
  return session.proposedDates.some((pd) => pd.clashes !== undefined)
    ? 'refresh-failed'
    : 'check-failed';
}

function originalMatchOf(
  session: Pick<Postponement, 'originalMatchDateTime' | 'homeTeam' | 'guestTeam'>,
): OriginalMatchIdentity {
  return {
    start: session.originalMatchDateTime,
    homeTeam: session.homeTeam,
    guestTeam: session.guestTeam,
  };
}

/** The season to fetch the home club's schedule for; undefined when a check cannot deliver Venue Occupancy: home club or season unknown. */
function homeClubSeason(
  session: Pick<Postponement, 'clubId' | 'homeTeamIdentity'>,
): Season | undefined {
  return session.clubId === DEFAULT_CLUB_ID || session.homeTeamIdentity === undefined
    ? undefined
    : seasonWindow(session.homeTeamIdentity.championship);
}

/** Whether a schedule check of the home side can deliver Venue Occupancy at all. */
export function canCheckVenueOccupancy(
  session: Pick<Postponement, 'clubId' | 'homeTeamIdentity'>,
): boolean {
  return homeClubSeason(session) !== undefined;
}

/**
 * The home club's home Matches; undefined when the fetch fails (logged) or cannot run.
 */
// ponytail: a failed or inapplicable occupancy scrape must never block the
// clash snapshot — it resolves to undefined and the dates keep their
// counts. The result does not tell "failed" from "not applicable"; upgrade
// path: a distinct state when a page needs to.
async function fetchHomeClubMatches(
  session: Postponement,
  source: ScheduleSource,
): Promise<readonly Match[] | undefined> {
  try {
    const season = homeClubSeason(session);
    return season === undefined ? undefined : await source.homeClubMatches(session.clubId, season);
  } catch (err) {
    logScrapeFailure(err, 'Venue occupancy scrape', {
      ...checkInputs(session),
      home: session.homeTeamIdentity,
    });
    return undefined;
  }
}

/** Inputs of a schedule check worth logging when it fails; the session itself holds secrets. */
function checkInputs(
  session: Pick<Postponement, 'id' | 'clubId' | 'proposedDates'>,
): Record<string, unknown> {
  return {
    sessionId: session.id,
    clubId: session.clubId,
    proposedDates: session.proposedDates.map((d) => d.dateTimeRange.start),
  };
}

/** Every Proposed Date's Clashes, plus the Venue Occupancy when the home club's schedule was fetched. */
interface ClashCheckResult {
  readonly clashes: ClashesByProposedDate;
  readonly venueOccupancy: VenueOccupancyByProposedDate | undefined;
}

/**
 * `failed`: a team schedule could not be fetched or read. `not-checkable`: a team has no
 * click-tt Team Identity (hand-entered Match), so there is nothing to fetch.
 */
type ClashCheckOutcome =
  | { readonly state: 'ok'; readonly result: ClashCheckResult }
  | { readonly state: 'failed' }
  | { readonly state: 'not-checkable' };

async function computeClashesForSession(
  session: Postponement,
  source: ScheduleSource,
): Promise<ClashCheckOutcome> {
  const homeIdentity = session.homeTeamIdentity;
  const guestIdentity = session.guestTeamIdentity;
  if (!homeIdentity || !guestIdentity) {
    return { state: 'not-checkable' };
  }
  try {
    const [homeSchedule, awaySchedule, homeClubMatches] = await Promise.all([
      source.teamSchedule(homeIdentity),
      source.teamSchedule(guestIdentity),
      fetchHomeClubMatches(session, source),
    ]);
    const originalMatch = originalMatchOf(session);
    return {
      state: 'ok',
      result: {
        clashes: computeClashes(session.proposedDates, homeSchedule, awaySchedule, originalMatch),
        venueOccupancy:
          homeClubMatches === undefined
            ? undefined
            : computeVenueOccupancy(session.proposedDates, homeClubMatches, originalMatch),
      },
    };
  } catch (err) {
    logScrapeFailure(err, 'Clash check', {
      ...checkInputs(session),
      home: homeIdentity,
      guest: guestIdentity,
    });
    return { state: 'failed' };
  }
}

/**
 * Attaches a check's result to the Postponement and closes dates: the ids named by
 * `autoDeselectIds` that clash (ADR-0023), and any limited date whose freshly fetched
 * occupancy reaches its limit (ADR-0029). A date the result has no occupancy for keeps
 * the count it had, which closes nothing; below-limit results never re-enable a
 * manually closed date. Both teams' Check Times become `checkedAt`, the home club's
 * only when the result carries occupancy.
 */
function applyClashCheckResult(
  session: Postponement,
  result: ClashCheckResult,
  checkedAt: Temporal.Instant,
  autoDeselectIds: readonly string[],
): Postponement {
  const autoDeselect = new Set(autoDeselectIds);
  const withClashes: Postponement = {
    ...session,
    checkTimes: withCheckTimes(session.checkTimes, TEAMS, checkedAt),
    proposedDates: session.proposedDates.map((pd) => ({
      ...pd,
      clashes: resultFor('Clashes', result.clashes, session, pd.id),
    })),
  };
  const attached = withVenueOccupancy(withClashes, result.venueOccupancy, checkedAt);

  const rules = new PostponementRules();
  let updated = attached;
  for (const pd of attached.proposedDates) {
    // Only a count this check fetched: a kept one must not undo the Organizer's choice (ADR-0035).
    const fresh = result.venueOccupancy?.[pd.id];
    const occupancyLimitReached =
      pd.venueOccupancyLimit !== undefined
      && fresh !== undefined
      && fresh.count >= pd.venueOccupancyLimit;
    if (occupancyLimitReached || (autoDeselect.has(pd.id) && isDateClashing(pd.clashes))) {
      updated = rules.setVotable(updated, pd.id, false);
    }
  }
  return updated;
}

/** True when the check fetched no Venue Occupancy and some Proposed Date keeps an earlier count. */
function keepsVenueOccupancy(session: Postponement, result: ClashCheckResult): boolean {
  return (
    result.venueOccupancy === undefined
    && session.proposedDates.some((pd) => pd.venueOccupancy !== undefined)
  );
}

/** One side's fresh schedule, plus the Venue Occupancy when the home club's schedule was fetched. */
interface OwnSideCheckResult {
  readonly schedule: readonly Match[];
  readonly venueOccupancy: VenueOccupancyByProposedDate | undefined;
}

/**
 * Fetches the side's schedule and then, for the home side only (the away side cannot
 * compute hall data), the home club's: a failed team fetch sends no second request.
 * Undefined when the side has no Team Identity (hand-entered Match) or its fetch fails.
 */
async function computeOwnSideCheck(
  session: Postponement,
  side: Team,
  source: ScheduleSource,
): Promise<OwnSideCheckResult | undefined> {
  const identity = side === 'home' ? session.homeTeamIdentity : session.guestTeamIdentity;
  if (!identity) {
    return undefined;
  }
  try {
    const schedule = await source.teamSchedule(identity);
    const homeClubMatches =
      side === 'home' ? await fetchHomeClubMatches(session, source) : undefined;
    return {
      schedule,
      venueOccupancy:
        homeClubMatches === undefined
          ? undefined
          : computeVenueOccupancy(session.proposedDates, homeClubMatches, originalMatchOf(session)),
    };
  } catch (err) {
    logScrapeFailure(err, 'Own-side re-check', { ...checkInputs(session), side, identity });
    return undefined;
  }
}

/**
 * Replaces the side's Clashes on every Proposed Date and sets its Check Time. The other
 * side keeps its Clashes; one that was never checked stays absent, so it never looks clear.
 */
function mergeOwnSideClashes(
  session: Postponement,
  side: Team,
  freshSchedule: readonly Match[],
  checkedAt: Temporal.Instant,
): Postponement {
  const fresh = computeClashes(
    session.proposedDates,
    side === 'home' ? freshSchedule : [],
    side === 'away' ? freshSchedule : [],
    originalMatchOf(session),
  );
  return {
    ...session,
    checkTimes: withCheckTimes(session.checkTimes, [side], checkedAt),
    proposedDates: session.proposedDates.map((pd) => ({
      ...pd,
      clashes: { ...pd.clashes, [side]: fresh[pd.id]?.[side] ?? [] },
    })),
  };
}

/**
 * Replaces each Proposed Date's Venue Occupancy and sets the home club's Check Time.
 * Without a fetched occupancy the counts and that Check Time stay as they are.
 */
function withVenueOccupancy(
  session: Postponement,
  occupancy: VenueOccupancyByProposedDate | undefined,
  checkedAt: Temporal.Instant,
): Postponement {
  if (occupancy === undefined) {
    return session;
  }
  return {
    ...session,
    checkTimes: withCheckTimes(session.checkTimes, ['venueOccupancy'], checkedAt),
    proposedDates: session.proposedDates.map((pd) => ({
      ...pd,
      venueOccupancy: resultFor('Venue Occupancy', occupancy, session, pd.id),
    })),
  };
}

/**
 * A check's result for one Proposed Date. A check computes one for every date of the
 * Postponement it runs on, so a missing one is a bug in the check.
 */
function resultFor<T>(
  kind: 'Clashes' | 'Venue Occupancy',
  byProposedDate: Readonly<Record<string, T>>,
  session: Postponement,
  proposedDateId: string,
): T {
  const result = byProposedDate[proposedDateId];
  if (result === undefined) {
    throw new InternalError(
      `Postponement ${session.id}: Schedule Check has no ${kind} for Proposed Date ${proposedDateId}: it computes them for every date`,
    );
  }
  return result;
}

/** The Postponement's Check Times with the named sources set to `checkedAt`, stored like `createdAt`. */
function withCheckTimes(
  checkTimes: CheckTimes,
  sources: readonly CheckSource[],
  checkedAt: Temporal.Instant,
): CheckTimes {
  const time = checkedAt.toString({ smallestUnit: 'millisecond' });
  return sources.reduce((times, source) => ({ ...times, [source]: time }), checkTimes);
}
