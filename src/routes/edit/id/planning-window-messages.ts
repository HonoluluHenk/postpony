import type { ViewContext } from '../../../app';
import { assertNever } from '../../../lib/assert-never';
import type { LowerBound, SeasonHalf, UpperBound } from '../../../lib/league-rules';
import { formatIsoToDateOnlyLocaleTokens } from '../../../lib/temporal-utils';

/**
 * The add forms' refusals of a date outside the Planning Window. Each names the
 * rule that set the bound it crossed, read from the bound's `kind`.
 */

type MessageContext = Pick<ViewContext, 't' | 'locale'>;

/** A bound the half-year decided: it knows which half of the season it closes. */
type HalfYearBound = Extract<LowerBound | UpperBound, { readonly seasonHalf: SeasonHalf }>;

/** The round's name, e.g. `Rückrunde` or `second half of the season`. */
export function seasonHalfName(view: Pick<MessageContext, 't'>, seasonHalf: SeasonHalf): string {
  switch (seasonHalf) {
    case 'first':
      return view.t('season_half_first');
    case 'second':
      return view.t('season_half_second');
    default:
      return assertNever(seasonHalf);
  }
}

/** A half-year bound's round and day in the Locale's date format, e.g. `01.01.2027` or `01/01/2027`. */
function halfYearParams(
  view: MessageContext,
  bound: HalfYearBound,
): { round: string; date: string } {
  return {
    round: seasonHalfName(view, bound.seasonHalf),
    date: formatIsoToDateOnlyLocaleTokens(bound.day.toString(), view.locale),
  };
}

/** A single date or a From before the Planning Window's first day. */
export function beforeFirstDayMessage(view: MessageContext, first: LowerBound): string {
  switch (first.kind) {
    case 'today':
      return view.t('proposed_dates_generate_from_invalid');
    case 'halfYearStart':
      return view.t('proposed_date_before_half_year', halfYearParams(view, first));
    default:
      return assertNever(first);
  }
}

/** A single date after the Planning Window's last day. */
export function afterLastDayMessage(view: MessageContext, last: UpperBound): string {
  switch (last.kind) {
    case 'fourWeeks':
      return view.t('proposed_date_after_planning_window');
    case 'fourWeeksNoAnchor':
      return view.t('proposed_date_after_planning_window_no_anchor');
    case 'halfYearEnd':
      return view.t('proposed_date_after_half_year', halfYearParams(view, last));
    default:
      return assertNever(last);
  }
}

/** A generator To after the Planning Window's last day, or not after From: every variant asks for both. */
export function toAfterLastDayMessage(view: MessageContext, last: UpperBound): string {
  switch (last.kind) {
    case 'fourWeeks':
      return view.t('proposed_dates_generate_to_invalid');
    case 'fourWeeksNoAnchor':
      return view.t('proposed_dates_generate_to_invalid_no_anchor');
    case 'halfYearEnd':
      return view.t('proposed_dates_generate_to_after_half_year', halfYearParams(view, last));
    default:
      return assertNever(last);
  }
}
