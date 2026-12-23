import { Temporal } from '@js-temporal/polyfill';
import type { Match } from './click-tt-scraper';
import {
  CHECK_SOURCES,
  type CheckSource,
  type CheckTimes,
  type Postponement,
  type ProposedDate,
  type Team,
  TEAMS,
} from './models';
import { canChangeDatesAndPlayers, PostponementRules } from './postponement';
import { isoHasTime, parseClickTtDateTime, parseIsoToPlainDateTime } from './temporal-utils';
import type { VenueOccupancyByProposedDate } from './venue-occupancy';

/**
 * The Clash domain module: pure decision logic for schedule clash checks on
 * proposed dates. No I/O — handlers scrape both teams' schedules and pass the
 * rows in.
 */
export const CLASH_BUFFER_HOURS = 2;

export interface Clash {
  opponent: string;
  start: string; // ISO-normalized via parseClickTtDateTime: the ISO date alone when click-tt has no time yet (a possible Clash all day)
}

export interface OriginalMatchIdentity {
  start?: string | undefined; // ISO datetime of the postponed match (date alone when click-tt has no time yet)
  homeTeam?: string | undefined;
  guestTeam?: string | undefined;
}

/** Each team's Clashes on one Proposed Date. An absent side: that team's schedule was never checked for the date. */
export interface DateClashes {
  home?: Clash[];
  away?: Clash[];
}

export type ClashesByProposedDate = Record<string, DateClashes>;

/** The full pure result of a clash check: every Proposed Date's Clashes plus the home club's Venue Occupancy when that scrape succeeded. */
export interface ClashCheckResult {
  clashes: ClashesByProposedDate;
  venueOccupancy?: VenueOccupancyByProposedDate | undefined;
}

export interface BufferedWindow {
  lower: Temporal.PlainDateTime;
  upper: Temporal.PlainDateTime;
}

/** A scraped Match near a Proposed Date: inside its buffered window, or untimed on its day. */
export interface WindowedMatch {
  match: Match;
  start: string;
}

/**
 * The `[proposedStart − CLASH_BUFFER_HOURS, proposedEnd + CLASH_BUFFER_HOURS]`
 * window around a Proposed Date's range, inclusive at the edges. Shared by the
 * clash and venue-occupancy checks so both signals use the same edges.
 */
export function bufferedWindow(dateTimeRange: ProposedDate['dateTimeRange']): BufferedWindow {
  return {
    lower: parseIsoToPlainDateTime(dateTimeRange.start).subtract({ hours: CLASH_BUFFER_HOURS }),
    upper: parseIsoToPlainDateTime(dateTimeRange.end).add({ hours: CLASH_BUFFER_HOURS }),
  };
}

/**
 * The shared scan behind the clash and venue-occupancy checks, so their rules
 * never drift: a timed match counts when its start falls inside
 * `[proposedStart − CLASH_BUFFER_HOURS, proposedEnd + CLASH_BUFFER_HOURS]`,
 * inclusive at the edges; a match click-tt has no time for yet counts on every
 * day the range touches, whatever the time of day, since the app can't know
 * when it starts and must not call the date clear. Each match is paired with its
 * ISO-normalized start (the date alone when untimed). A match with no parsable
 * date is skipped.
 */
export function matchesAroundProposedDate(
  dateTimeRange: ProposedDate['dateTimeRange'],
  matches: readonly Match[],
): WindowedMatch[] {
  const { lower, upper } = bufferedWindow(dateTimeRange);
  const firstDay = parseIsoToPlainDateTime(dateTimeRange.start).toPlainDate();
  const lastDay = parseIsoToPlainDateTime(dateTimeRange.end).toPlainDate();

  const windowed: WindowedMatch[] = [];
  for (const match of matches) {
    const start = parseClickTtDateTime(match.date, match.time);
    if (!start) {
      continue;
    }
    if (
      isoHasTime(start)
        ? !isWithinWindow(start, lower, upper)
        : !isWithinDays(start, firstDay, lastDay)
    ) {
      continue;
    }
    windowed.push({ match, start });
  }
  return windowed;
}

function isWithinWindow(
  isoDateTime: string,
  lower: Temporal.PlainDateTime,
  upper: Temporal.PlainDateTime,
): boolean {
  const start = parseIsoToPlainDateTime(isoDateTime);
  return (
    Temporal.PlainDateTime.compare(start, lower) >= 0
    && Temporal.PlainDateTime.compare(start, upper) <= 0
  );
}

function isWithinDays(
  isoDate: string,
  firstDay: Temporal.PlainDate,
  lastDay: Temporal.PlainDate,
): boolean {
  const day = Temporal.PlainDate.from(isoDate);
  return (
    Temporal.PlainDate.compare(day, firstDay) >= 0 && Temporal.PlainDate.compare(day, lastDay) <= 0
  );
}

/**
 * Computes the Clashes of every Proposed Date against both teams' scraped
 * schedules, keyed by Proposed Date id. A match clashes when its start falls
 * within `[proposedStart - CLASH_BUFFER_HOURS, proposedEnd + CLASH_BUFFER_HOURS]`,
 * inclusive at the edges; a match without a time clashes with every Proposed
 * Date on its day (`matchesAroundProposedDate`). The postponed match (same date
 * plus home/guest names) is excluded from both schedules before evaluation. A
 * match listed on both team pages appears on both sides; a hand-entered match
 * (no identity) excludes nothing.
 */
export function computeClashes(
  proposedDates: ProposedDate[],
  homeSchedule: Match[],
  awaySchedule: Match[],
  originalMatch: OriginalMatchIdentity = {},
): ClashesByProposedDate {
  const homeMatches = homeSchedule.filter((match) => !isOriginalMatch(match, originalMatch));
  const awayMatches = awaySchedule.filter((match) => !isOriginalMatch(match, originalMatch));

  const result: ClashesByProposedDate = {};
  for (const proposedDate of proposedDates) {
    result[proposedDate.id] = {
      home: clashesInRange(proposedDate.dateTimeRange, homeMatches, originalMatch.homeTeam),
      away: clashesInRange(proposedDate.dateTimeRange, awayMatches, originalMatch.guestTeam),
    };
  }
  return result;
}

function clashesInRange(
  dateTimeRange: ProposedDate['dateTimeRange'],
  matches: Match[],
  sideName: string | undefined,
): Clash[] {
  return matchesAroundProposedDate(dateTimeRange, matches).map(({ match, start }) => ({
    opponent: opponentOf(match, sideName),
    start,
  }));
}

/** Both teams' schedule result for one Proposed Date. */
export type ScheduleResult =
  { state: 'clash'; count: number } | { state: 'clear' } | { state: 'not-checked' };

/**
 * The single reading of a Proposed Date's clash data: any known Clash wins, the
 * date is clear only when both teams were checked. Clashes count per team, so a
 * Match on both teams' schedules counts twice.
 */
export function scheduleResult(clashes: DateClashes | undefined): ScheduleResult {
  const { home, away } = clashes ?? {};
  const count = (home?.length ?? 0) + (away?.length ?? 0);
  if (count > 0) {
    return { state: 'clash', count };
  }
  return { state: home && away ? 'clear' : 'not-checked' };
}

/** True when a Proposed Date carries at least one known Clash on either side. */
export function isDateClashing(clashes: DateClashes | undefined): boolean {
  return scheduleResult(clashes).state === 'clash';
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

/** The earliest Check Time; a source without one is skipped. */
export function oldestCheckTime(checkTimes: CheckTimes): string | undefined {
  return CHECK_SOURCES.flatMap((source) => checkTimes[source] ?? []).toSorted((a, b) =>
    Temporal.Instant.compare(a, b),
  )[0];
}

/**
 * The pure session rule applied after a clash check: attaches each Proposed
 * Date's clash and venue-occupancy snapshot, flips the ids named by
 * `autoDeselectIds` that clash to `votable: false`, and closes any limited date
 * whose freshly fetched occupancy reaches its limit. A date the result has no
 * occupancy for keeps the count it had, which closes nothing; below-limit
 * results never re-enable a manually closed date. A Confirmed
 * Postponement only gets the snapshot: its dates are locked, so nothing closes.
 * Both teams' Check Times become `checkedAt`, the home club's only when the result
 * carries occupancy.
 */
export function applyClashCheckResult(
  session: Postponement,
  result: ClashCheckResult,
  checkedAt: Temporal.Instant,
  autoDeselectIds: readonly string[] = [],
): Postponement {
  const autoDeselect = new Set(autoDeselectIds);
  const attached: Postponement = {
    ...session,
    checkTimes: withCheckTimes(
      session.checkTimes,
      result.venueOccupancy === undefined ? TEAMS : CHECK_SOURCES,
      checkedAt,
    ),
    proposedDates: session.proposedDates.map(({ clashes: _oldClashes, ...pd }) => {
      const clashes = result.clashes[pd.id];
      const venueOccupancy = result.venueOccupancy?.[pd.id];
      return {
        ...pd,
        ...(clashes === undefined ? {} : { clashes }),
        ...(venueOccupancy === undefined ? {} : { venueOccupancy }),
      };
    }),
  };

  if (!canChangeDatesAndPlayers(session.status)) {
    return attached;
  }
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

/**
 * True when `applyClashCheckResult` keeps a Venue Occupancy count from an earlier
 * check: the result has none and some Proposed Date has one.
 */
export function keepsVenueOccupancy(session: Postponement, result: ClashCheckResult): boolean {
  return (
    result.venueOccupancy === undefined
    && session.proposedDates.some((pd) => pd.venueOccupancy !== undefined)
  );
}

/**
 * The pure own-side merge rule for single-team re-checks: recomputes the named
 * side's Clashes from a fresh single-team schedule and replaces only those
 * on every Proposed Date, preserving the other side's stored Clashes and
 * the Venue Occupancy snapshot. An other side that was never checked stays
 * absent. Votable is never touched — a refresh must not
 * pull dates out of anyone's poll. Only that side's Check Time becomes `checkedAt`.
 */
export function mergeOwnSideClashes(
  session: Postponement,
  side: Team,
  freshSchedule: Match[],
  checkedAt: Temporal.Instant,
): Postponement {
  const originalMatch: OriginalMatchIdentity = {
    start: session.originalMatchDateTime,
    homeTeam: session.homeTeam,
    guestTeam: session.guestTeam,
  };
  const fresh = computeClashes(
    session.proposedDates,
    side === 'home' ? freshSchedule : [],
    side === 'away' ? freshSchedule : [],
    originalMatch,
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
 * Replaces each Proposed Date's Venue Occupancy snapshot with its fresh count; a
 * date the fresh count does not name keeps its previous snapshot. The home club's
 * Check Time becomes `checkedAt`.
 */
export function withVenueOccupancy(
  session: Postponement,
  occupancy: VenueOccupancyByProposedDate,
  checkedAt: Temporal.Instant,
): Postponement {
  return {
    ...session,
    checkTimes: withCheckTimes(session.checkTimes, ['venueOccupancy'], checkedAt),
    proposedDates: session.proposedDates.map((pd) => {
      const fresh = occupancy[pd.id];
      return fresh === undefined ? pd : { ...pd, venueOccupancy: fresh };
    }),
  };
}

/**
 * True when `match` is the postponed match itself (same date plus home and
 * guest names); a hand-entered match (no identity) matches nothing.
 */
export function isOriginalMatch(match: Match, originalMatch: OriginalMatchIdentity): boolean {
  if (
    originalMatch.start === undefined
    || originalMatch.homeTeam === undefined
    || originalMatch.guestTeam === undefined
  ) {
    return false;
  }
  const start = parseClickTtDateTime(match.date, match.time);
  return (
    start?.slice(0, 10) === originalMatch.start.slice(0, 10)
    && match.homeTeam === originalMatch.homeTeam
    && match.guestTeam === originalMatch.guestTeam
  );
}

function opponentOf(match: Match, sideName: string | undefined): string {
  // ponytail: click-tt lists the actual home team first, so a match can show the
  // affected team as guest ("Bern vs Thun" on Thun's page); the opponent is the
  // other side. Without the team name (hand-entered match) fall back to the
  // guest/home extraction from the ticket.
  return sideName !== undefined && match.homeTeam !== sideName ? match.homeTeam : match.guestTeam;
}
