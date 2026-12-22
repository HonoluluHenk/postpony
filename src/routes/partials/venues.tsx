import type { JSX } from 'hono/jsx/jsx-runtime';
import type { Venue } from '../../lib/models';
import type { VenueOccupancy } from '../../lib/venue-occupancy';
import { defaultVenueNumber, resolveVenue } from '../../lib/venues';
import type { AppLocale, TranslateFn } from '../../locales';
import { Chip } from './chip';
import { venueMatchLine } from './match-line';

/**
 * Short display name; prefers `shortName`, falls back to `name` (venues scraped
 * before `shortName` existed carry only `name`). Undefined when no venue resolves.
 */
function venueDisplayName(venue: Venue | undefined): string | undefined {
  return venue ? venue.shortName || venue.name : undefined;
}

/** Full name for the plain form's visually-hidden text: "1 – Turnhalle orange, UG, Schule Dennigkofen". */
function venueFullName(venue: Venue): string {
  return `${venue.venueNumber} – ${venue.name}`;
}

/** The known parts of a venue's full name and address, one per line. */
function addressLines(venue: Venue): string[] {
  const place = [venue.postalCode, venue.city].filter((part) => part !== '').join(' ');
  return [venue.name, venue.address, place].filter((line) => line !== '');
}

/** The number of other home Matches, appended to the venue's name; absent on no/empty data. */
function occupancyClause(
  occupancy: VenueOccupancy | undefined,
  t: TranslateFn,
): string | undefined {
  if (occupancy === undefined || occupancy.count === 0) {
    return undefined;
  }
  return occupancy.count === 1
    ? t('venue_legend_occupancy_one')
    : t('venue_legend_occupancy', { count: String(occupancy.count) });
}

interface VenueProps {
  /** Absent resolves to venue 1. */
  venueNumber: number | undefined;
  venues: readonly Venue[];
  t: TranslateFn;
}

/** Plain text (the Organizer's date rows), with the full name for assistive tech. */
interface PlainVenueProps extends VenueProps {
  plain: true;
}

/** A chip that opens the address and the date's other home Matches (the vote page). */
interface VenueChipProps extends VenueProps {
  plain?: false;
  /** The chip's id, see `Chip`. */
  id: string;
  /** The date or week the chip belongs to. */
  rowLabel: string;
  occupancy?: VenueOccupancy | undefined;
  locale: AppLocale;
}

/**
 * The venue label shared by the edit list and the vote polls: "(1) Turnhalle
 * orange", or "Venue 1" when the Postponement does not know the venue. The
 * polls append the number of other home Matches and open the details; a venue
 * with nothing to open is plain text there too.
 */
export function VenueChip(props: PlainVenueProps | VenueChipProps): JSX.Element {
  const { t } = props;
  const number = String(defaultVenueNumber(props.venueNumber));
  const venue = resolveVenue(props.venueNumber, props.venues);
  const name = venueDisplayName(venue);
  const base = name ? `(${number}) ${name}` : t('venue_unknown', { number });
  if (props.plain === true) {
    return (
      <span>
        {base}
        {venue && name ? <span class="visually-hidden">{venueFullName(venue)}</span> : null}
      </span>
    );
  }

  const address = venue ? addressLines(venue) : [];
  const matches = props.occupancy?.matches ?? [];
  if (address.length === 0 && matches.length === 0) {
    return <span class="chip-text">{base}</span>;
  }
  const clause = occupancyClause(props.occupancy, t);
  return (
    <Chip id={props.id} label={clause ? `${base}, ${clause}` : base} rowLabel={props.rowLabel}>
      {address.length === 0 ? null : (
        <p>
          {address.map((line, index) => (
            <>
              {index === 0 ? null : <br />}
              {line}
            </>
          ))}
        </p>
      )}
      {matches.length === 0 ? null : (
        <>
          <p class="chip-details-title">{t('venue_occupancy_matches_title')}</p>
          {/* `role`: WebKit drops the list semantics of a list without markers. */}
          <ul class="chip-details-list" role="list">
            {matches.map((match) => (
              <li>{venueMatchLine(match, props.locale, t)}</li>
            ))}
          </ul>
        </>
      )}
    </Chip>
  );
}
