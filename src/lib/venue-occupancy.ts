import { isOriginalMatch, matchesAroundProposedDate } from './clashes';
import type { Clash, OriginalMatchIdentity } from './clashes';
import type { Match } from './click-tt-scraper';
import type { ProposedDate } from './models';
import { defaultVenueNumber } from './venues';

/**
 * The Venue Occupancy domain module: pure counting logic for hall-occupancy
 * checks on proposed dates. No I/O — handlers scrape the home club's home
 * meetings and pass the rows in. A home Match occupies the date's venue when
 * its `venueNumber` matches the date's venue (default 1) and its start falls
 * within `[proposedStart − CLASH_BUFFER_HOURS, proposedEnd + CLASH_BUFFER_HOURS]`,
 * the same window as clash checks; a home Match without a time occupies the
 * venue for every Proposed Date on its day, like a Clash. The postponed Match
 * is excluded and venue-less Matches are skipped (never guessed as venue 1).
 */
export interface VenueOccupancy {
  count: number;
  matches: VenueMatch[];
}

/** A home Match occupying the venue; `homeTeam` names which club team plays it (absent in snapshots stored before it was recorded). */
export interface VenueMatch extends Clash {
  homeTeam?: string;
}

export type VenueOccupancyByProposedDate = Record<string, VenueOccupancy>;

export function computeVenueOccupancy(
  proposedDates: ProposedDate[],
  homeMatches: readonly Match[],
  originalMatch: OriginalMatchIdentity = {},
): VenueOccupancyByProposedDate {
  const otherMatches = homeMatches.filter((match) => !isOriginalMatch(match, originalMatch));

  const result: VenueOccupancyByProposedDate = {};
  for (const proposedDate of proposedDates) {
    const venue = defaultVenueNumber(proposedDate.venueNumber);

    const matches: VenueMatch[] = matchesAroundProposedDate(
      proposedDate.dateTimeRange,
      otherMatches,
    )
      .filter(({ match }) => match.venueNumber === venue)
      .map(({ match, start }) => ({ homeTeam: match.homeTeam, opponent: match.guestTeam, start }));
    result[proposedDate.id] = { count: matches.length, matches };
  }
  return result;
}
