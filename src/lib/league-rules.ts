import { Temporal } from '@js-temporal/polyfill';
import type { Postponement } from './models';

/**
 * The league's date rules, behind interfaces: callers ask `leagueRulesFor` for
 * the rules of a Match's championship and never do date arithmetic or read
 * offsets of their own. Every window compares days, not times.
 */

/** Which Matches may be postponed (GLOSSARY: Selection Window). */
export interface SelectionWindow {
  includes(originalMatchDate: Temporal.PlainDate, today: Temporal.PlainDate): boolean;
}

/** Where a postponed Match's new date may fall (GLOSSARY: Planning Window). */
export interface PlanningWindowRule {
  windowFor(originalMatchDateTime: string | undefined, today: Temporal.PlainDate): PlanningWindow;
}

export interface LeagueRules {
  readonly selectionWindow: SelectionWindow;
  readonly planningWindow: PlanningWindowRule;
}

/** Which half of the season a half-year is: `first` = July–December (Vorrunde), `second` = January–June (Rückrunde). */
export type SeasonHalf = 'first' | 'second';

/** The first day of a Planning Window and the rule that decided it. */
export type LowerBound =
  | { readonly kind: 'today'; readonly day: Temporal.PlainDate }
  | {
      readonly kind: 'halfYearStart';
      readonly day: Temporal.PlainDate;
      readonly seasonHalf: SeasonHalf;
    };

/** The last day of a Planning Window and the rule that decided it. */
export type UpperBound =
  | { readonly kind: 'fourWeeks'; readonly day: Temporal.PlainDate }
  | { readonly kind: 'fourWeeksNoAnchor'; readonly day: Temporal.PlainDate }
  | {
      readonly kind: 'halfYearEnd';
      readonly day: Temporal.PlainDate;
      readonly seasonHalf: SeasonHalf;
    };

export interface PlanningWindow {
  readonly first: LowerBound;
  readonly last: UpperBound;
  /** The last day is today or earlier: From >= first day, To > From and
   *  To <= last day leave no range any more. */
  readonly ended: boolean;
}

/** Weeks the Planning Window runs past the original Match (or past today without one). */
const MAX_FORWARD_WEEKS_FROM_ORIGINAL = 4;

/** A Match must stay in its half-year: January–June or July–December. */
const HALF_YEAR_START_MONTHS = [1, 7] as const;

interface HalfYear {
  readonly start: Temporal.PlainDate;
  readonly end: Temporal.PlainDate;
  readonly seasonHalf: SeasonHalf;
}

/** The season starts in July: July–December is its first half, January–June its second. */
function halfYearOf(date: Temporal.PlainDate): HalfYear {
  const [januaryStart, julyStart] = HALF_YEAR_START_MONTHS;
  const inJulyHalf = date.month >= julyStart;
  const start = Temporal.PlainDate.from({
    year: date.year,
    month: inJulyHalf ? julyStart : januaryStart,
    day: 1,
  });
  return {
    start,
    end: start.add({ months: 6 }).subtract({ days: 1 }),
    seasonHalf: inJulyHalf ? 'first' : 'second',
  };
}

function isBefore(a: Temporal.PlainDate, b: Temporal.PlainDate): boolean {
  return Temporal.PlainDate.compare(a, b) < 0;
}

function firstDay(halfYear: HalfYear, today: Temporal.PlainDate): LowerBound {
  if (isBefore(today, halfYear.start)) {
    return { kind: 'halfYearStart', day: halfYear.start, seasonHalf: halfYear.seasonHalf };
  }
  return { kind: 'today', day: today };
}

/** A tie (original + 4 weeks on the half-year end) reports `fourWeeks`, so the familiar sentence wins. */
function lastDay(original: Temporal.PlainDate, halfYear: HalfYear): UpperBound {
  const fourWeeks = original.add({ weeks: MAX_FORWARD_WEEKS_FROM_ORIGINAL });
  if (isBefore(halfYear.end, fourWeeks)) {
    return { kind: 'halfYearEnd', day: halfYear.end, seasonHalf: halfYear.seasonHalf };
  }
  return { kind: 'fourWeeks', day: fourWeeks };
}

function windowOf(first: LowerBound, last: UpperBound, today: Temporal.PlainDate): PlanningWindow {
  return { first, last, ended: !isBefore(today, last.day) };
}

// ponytail: no "6 months before the original Match" bound: the half-year start
// always falls on or after it (design D2), so it could never decide anything;
// bring it back only if the half-year rule goes.
const halfYearLeagueRules: LeagueRules = {
  selectionWindow: {
    includes(originalMatchDate, today) {
      return !isBefore(originalMatchDate, today);
    },
  },
  planningWindow: {
    windowFor(originalMatchDateTime, today) {
      if (originalMatchDateTime === undefined) {
        const last: UpperBound = {
          kind: 'fourWeeksNoAnchor',
          day: today.add({ weeks: MAX_FORWARD_WEEKS_FROM_ORIGINAL }),
        };
        return windowOf({ kind: 'today', day: today }, last, today);
      }
      const original = Temporal.PlainDate.from(originalMatchDateTime);
      const halfYear = halfYearOf(original);
      return windowOf(firstDay(halfYear, today), lastDay(original, halfYear), today);
    },
  },
};

/**
 * The date rules of a championship's league.
 * ponytail: one league, so every championship gets the same rules; upgrade to a
 * championship → LeagueRules map when a second league's rules arrive.
 */
export function leagueRulesFor(_championship: string | undefined): LeagueRules {
  return halfYearLeagueRules;
}

/** A Postponement's Planning Window. Both teams play in one group, so the home
 *  team's championship picks the league rules. */
export function planningWindowOf(
  session: Pick<Postponement, 'homeTeamIdentity' | 'originalMatchDateTime'>,
  today: Temporal.PlainDate,
): PlanningWindow {
  return leagueRulesFor(session.homeTeamIdentity?.championship).planningWindow.windowFor(
    session.originalMatchDateTime,
    today,
  );
}
