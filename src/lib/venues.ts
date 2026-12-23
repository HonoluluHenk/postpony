import type { Venue } from './models';

/**
 * The Venue resolution module: the single home of the "an absent venue number
 * means venue 1" rule. Legacy Proposed Dates predate the venues feature and
 * carry no `venueNumber`, so every reader resolves them the same way instead of
 * re-encoding the default.
 */
export function defaultVenueNumber(venueNumber: number | undefined): number {
  return venueNumber ?? 1;
}

/** Looks a venue up by its number; an absent `venueNumber` resolves to venue 1. */
export function resolveVenue(
  venueNumber: number | undefined,
  venues: readonly Venue[],
): Venue | undefined {
  return venues.find((v) => v.venueNumber === defaultVenueNumber(venueNumber));
}

/** Keeps the first of several venues with one number: the one `resolveVenue` finds. */
export function withUniqueVenueNumbers(venues: readonly Venue[]): Venue[] {
  return venues.filter(
    (venue, index) => venues.findIndex((v) => v.venueNumber === venue.venueNumber) === index,
  );
}

/** A venue in one line (full name, address, postal code, city): the calendar export's LOCATION and the confirmed head's venue line. */
export function venueLine(venue: Venue): string {
  return `${venue.name}, ${venue.address}, ${venue.postalCode} ${venue.city}`;
}
