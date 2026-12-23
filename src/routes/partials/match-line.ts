import type { Clash } from '../../lib/clashes';
import {
  formatLocalizedDateTime,
  isoHasTime,
  parseIsoToPlainDateTime,
} from '../../lib/temporal-utils';
import type { VenueMatch } from '../../lib/venue-occupancy';
import type { AppLocale, TranslateFn } from '../../locales';

/** A scraped match's Clash line, e.g. "8:00 PM vs Port"; a match click-tt has no time for yet (an ISO date alone) ends with "time not set" instead of a made-up midnight. */
export function matchLine(match: Clash, locale: AppLocale, t: TranslateFn): string {
  return isoHasTime(match.start)
    ? t('match_line', { time: shortTime(match.start, locale), opponent: match.opponent })
    : t('match_line_untimed', { opponent: match.opponent });
}

/** A Venue Occupancy match line, naming the club team that plays it when the snapshot recorded it. */
export function venueMatchLine(match: VenueMatch, locale: AppLocale, t: TranslateFn): string {
  if (match.homeTeam === undefined) {
    // Snapshot stored before the home team was recorded.
    return matchLine(match, locale, t);
  }
  return isoHasTime(match.start)
    ? t('venue_occupancy_match_teams', {
        time: shortTime(match.start, locale),
        homeTeam: match.homeTeam,
        opponent: match.opponent,
      })
    : t('venue_occupancy_match_teams_untimed', {
        homeTeam: match.homeTeam,
        opponent: match.opponent,
      });
}

function shortTime(isoDateTime: string, locale: AppLocale): string {
  return formatLocalizedDateTime(parseIsoToPlainDateTime(isoDateTime), locale, {
    timeStyle: 'short',
  });
}
