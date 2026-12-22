import { computeClashes, type ClashCheckResult, type OriginalMatchIdentity } from './clashes';
import { fetchClubMeetings, fetchMatches, seasonWindow, type Match } from './click-tt-scraper';
import { DEFAULT_CLUB_ID, type Postponement, type Team } from './models';
import { logScrapeFailure } from './scrape-errors';
import { computeVenueOccupancy, type VenueOccupancyByProposedDate } from './venue-occupancy';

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
): ReturnType<typeof seasonWindow> {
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

async function fetchHomeClubMeetings(
  session: Pick<Postponement, 'clubId' | 'homeTeamIdentity'>,
): Promise<Match[] | undefined> {
  const season = homeClubSeason(session);
  return season === undefined
    ? undefined
    : fetchClubMeetings(session.clubId, season.from, season.to);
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

/**
 * The result of a schedule check attempt: `ok` carries the fresh snapshot,
 * `failed` means a team schedule could not be fetched or read, and `not-checkable`
 * that the match has no team identities, so there is nothing to fetch. On both the
 * caller keeps its current state; it reports a failure in its own response and
 * stores no trace of it (ADR-0035).
 */
export type ClashCheckOutcome =
  | {
      state: 'ok';
      result: ClashCheckResult;
    }
  | {
      state: 'failed';
    }
  | {
      state: 'not-checkable';
    };

/**
 * Scrapes both teams' click-tt schedules once and computes the Clashes of every
 * Proposed Date in the session, plus the home club's Venue Occupancy in the same
 * parallel pass. Returns `not-checkable` when the session has no team identities
 * (hand-entered match) and `failed` on any error, logged here, so the caller can say
 * so and offer a retry. The occupancy scrape degrades on its own: a missing/failed
 * club scrape resolves to undefined and the dates keep the counts they had; clashes
 * and the save are unaffected. Shared by the add paths and the manual refresh
 * handler so one code path drives both.
 */
export async function computeClashesForSession(session: Postponement): Promise<ClashCheckOutcome> {
  const homeIdentity = session.homeTeamIdentity;
  const guestIdentity = session.guestTeamIdentity;
  if (!homeIdentity || !guestIdentity) {
    return { state: 'not-checkable' };
  }
  try {
    const [homeSchedule, awaySchedule, homeMeetings] = await Promise.all([
      fetchMatches(homeIdentity.championship, homeIdentity.group, homeIdentity.teamtable),
      fetchMatches(guestIdentity.championship, guestIdentity.group, guestIdentity.teamtable),
      // ponytail: a failed or inapplicable occupancy scrape must never block the
      // clash snapshot — it resolves to undefined and the dates keep their
      // counts. The result does not tell "failed" from "not applicable"; upgrade
      // path: a distinct state when a page needs to.
      fetchHomeClubMeetings(session).catch((err: unknown) => {
        logScrapeFailure(err, 'Venue occupancy scrape', {
          ...checkInputs(session),
          home: homeIdentity,
        });
        return undefined;
      }),
    ]);
    const originalMatch = originalMatchOf(session);
    return {
      state: 'ok',
      result: {
        clashes: computeClashes(session.proposedDates, homeSchedule, awaySchedule, originalMatch),
        venueOccupancy:
          homeMeetings === undefined
            ? undefined
            : computeVenueOccupancy(session.proposedDates, homeMeetings, originalMatch),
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

/** The fresh input for a single-side re-check: that side's schedule, plus the home club's Venue Occupancy when that side can compute it. */
export interface OwnSideCheckResult {
  schedule: Match[];
  venueOccupancy?: VenueOccupancyByProposedDate | undefined;
}

/**
 * Scrapes only the named side's click-tt schedule for an opponent-triggered
 * re-check; the caller merges it over the stored snapshot with
 * `mergeOwnSideClashes`, leaving the other side's lines untouched. Venue
 * Occupancy is re-fetched only for the home side (only it can compute hall
 * data); when that fetch fails while the team scrape succeeds, occupancy
 * resolves to undefined and the caller preserves the previous snapshot. The
 * away side never touches occupancy. Returns undefined when the side has no
 * team identity (hand-entered match) or its scrape fails — the caller then
 * keeps the previous snapshot and says that the check failed.
 */
export async function computeOwnSideCheck(
  session: Postponement,
  side: Team,
): Promise<OwnSideCheckResult | undefined> {
  const identity = side === 'home' ? session.homeTeamIdentity : session.guestTeamIdentity;
  if (!identity) {
    return undefined;
  }
  try {
    const schedule = await fetchMatches(identity.championship, identity.group, identity.teamtable);
    let venueOccupancy: VenueOccupancyByProposedDate | undefined;
    if (side === 'home') {
      // ponytail: occupancy degrades on its own like the full check above — a
      // failed club scrape resolves to undefined and the previous occupancy
      // snapshot is preserved instead of wiped.
      const homeMeetings = await fetchHomeClubMeetings(session).catch((err: unknown) => {
        logScrapeFailure(err, 'Venue occupancy scrape', {
          ...checkInputs(session),
          home: identity,
        });
        return undefined;
      });
      if (homeMeetings !== undefined) {
        venueOccupancy = computeVenueOccupancy(
          session.proposedDates,
          homeMeetings,
          originalMatchOf(session),
        );
      }
    }
    return { schedule, venueOccupancy };
  } catch (err) {
    logScrapeFailure(err, 'Own-side re-check', { ...checkInputs(session), side, identity });
    return undefined;
  }
}
