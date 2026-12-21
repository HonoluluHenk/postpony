import { Temporal } from '@js-temporal/polyfill';
import { leagueRulesFor } from '../../../lib/league-rules';
import { parseClickTtDateTime } from '../../../lib/temporal-utils';

/** The parts of a scraped Match the Selection Window looks at. */
export interface SelectableMatch {
  readonly championship: string;
  /** click-tt's `dd.mm.yyyy`. */
  readonly date: string;
}

function originalMatchDate(date: string): Temporal.PlainDate | undefined {
  const iso = parseClickTtDateTime(date, undefined);
  if (iso === undefined) {
    return undefined;
  }
  try {
    return Temporal.PlainDate.from(iso);
  } catch {
    // An impossible day such as 31.02. passes the shape check; the failure is the answer.
    return undefined;
  }
}

/**
 * Whether a scraped Match may be postponed: its original date is in its
 * league's Selection Window. A date that does not parse counts as outside; the
 * scraper guarantees `dd.mm.yyyy`, so only a hand-made request gets here.
 */
export function isInSelectionWindow(match: SelectableMatch, today: Temporal.PlainDate): boolean {
  const date = originalMatchDate(match.date);
  return (
    date !== undefined && leagueRulesFor(match.championship).selectionWindow.includes(date, today)
  );
}
