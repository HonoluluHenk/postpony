import type { ViewContext } from '../../../app';
import { assertNever } from '../../../lib/assert-never';
import type { LowerBound, UpperBound } from '../../../lib/league-rules';
import { formatIsoToDateOnlyLocaleTokens } from '../../../lib/temporal-utils';

/**
 * The add forms' refusals of a date outside the Planning Window. Each names the
 * rule that set the bound it crossed, read from the bound's `kind`.
 */

type MessageContext = Pick<ViewContext, 't' | 'locale'>;

/** A half-year bound's day in the Locale's date format, e.g. `01.01.2027` or `01/01/2027`. */
function halfYearDateParams(
  view: MessageContext,
  bound: LowerBound | UpperBound,
): { date: string } {
  return { date: formatIsoToDateOnlyLocaleTokens(bound.day.toString(), view.locale) };
}

/** A single date or a From before the Planning Window's first day. */
export function beforeFirstDayMessage(view: MessageContext, first: LowerBound): string {
  switch (first.kind) {
    case 'today':
      return view.t('proposed_dates_generate_from_invalid');
    case 'halfYearStart':
      return view.t('proposed_date_before_half_year', halfYearDateParams(view, first));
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
      return view.t('proposed_date_after_half_year', halfYearDateParams(view, last));
    default:
      return assertNever(last);
  }
}

/** A generator To after the Planning Window's last day. */
export function toAfterLastDayMessage(view: MessageContext, last: UpperBound): string {
  switch (last.kind) {
    case 'fourWeeks':
      return view.t('proposed_dates_generate_to_invalid');
    case 'fourWeeksNoAnchor':
      return view.t('proposed_dates_generate_to_invalid_no_anchor');
    case 'halfYearEnd':
      return view.t('proposed_dates_generate_to_after_half_year', halfYearDateParams(view, last));
    default:
      return assertNever(last);
  }
}
