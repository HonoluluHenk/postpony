import { Temporal } from '@js-temporal/polyfill';
import { describe, expect, test } from 'vitest';
import { leagueRulesFor, type LowerBound, type SeasonHalf, type UpperBound } from './league-rules';

/**
 * Spec through the `LeagueRules` interface only: the resolver hands out the
 * rules, the tests ask them questions. Days are ISO strings in, plain values out.
 */
const rules = leagueRulesFor('STT 26/27');

function day(iso: string): Temporal.PlainDate {
  return Temporal.PlainDate.from(iso);
}

interface BoundView<Kind> {
  kind: Kind;
  day: string;
  seasonHalf?: SeasonHalf;
}

interface WindowView {
  first: BoundView<LowerBound['kind']>;
  last: BoundView<UpperBound['kind']>;
  ended: boolean;
}

function boundView<Bound extends LowerBound | UpperBound>(bound: Bound): BoundView<Bound['kind']> {
  const view = { kind: bound.kind, day: bound.day.toString() };
  return 'seasonHalf' in bound ? { ...view, seasonHalf: bound.seasonHalf } : view;
}

function windowFor(originalMatchDateTime: string | undefined, today: string): WindowView {
  const window = rules.planningWindow.windowFor(originalMatchDateTime, day(today));
  return { first: boundView(window.first), last: boundView(window.last), ended: window.ended };
}

describe('leagueRulesFor', () => {
  test('returns working rules for any championship and for none', () => {
    const today = day('2026-12-20');

    for (const championship of ['STT 26/27', 'AGTT 25/26', '', undefined]) {
      const resolved = leagueRulesFor(championship);
      expect(resolved.selectionWindow.includes(today, today)).toBe(true);
      expect(resolved.planningWindow.windowFor('2027-01-14T19:00', today).last.day.toString()).toBe(
        '2027-02-11',
      );
    }
  });
});

describe('Selection Window', () => {
  const today = day('2026-12-20');

  test.each([
    ['a Match today is included (only the day counts)', '2026-12-20', true],
    ['a Match tomorrow is included', '2026-12-21', true],
    ['a Match yesterday is excluded', '2026-12-19', false],
    ['a Match next half-year is included', '2027-01-14', true],
    ['a Match long played is excluded', '2026-08-29', false],
  ])('%s', (_case, original, included) => {
    expect(rules.selectionWindow.includes(day(original), today)).toBe(included);
  });
});

describe('Planning Window', () => {
  describe('first day', () => {
    test('a Match from January to June starts at 1 January when today is before it', () => {
      expect(windowFor('2027-01-14T19:00', '2026-12-20').first).toEqual({
        kind: 'halfYearStart',
        day: '2027-01-01',
        seasonHalf: 'second',
      });
    });

    test('a Match from July to December starts at 1 July when today is before it', () => {
      expect(windowFor('2027-07-10T19:00', '2027-06-20').first).toEqual({
        kind: 'halfYearStart',
        day: '2027-07-01',
        seasonHalf: 'first',
      });
    });

    test('today wins once the half-year has started', () => {
      expect(windowFor('2027-03-10T19:00', '2027-02-15').first).toEqual({
        kind: 'today',
        day: '2027-02-15',
      });
    });

    test('today wins on the half-year start itself (1 July)', () => {
      expect(windowFor('2027-07-20T19:00', '2027-07-01').first).toEqual({
        kind: 'today',
        day: '2027-07-01',
      });
    });

    test('a Match on 30.06 belongs to January–June, the second half of the season', () => {
      expect(windowFor('2027-06-30T19:00', '2026-12-20').first).toEqual({
        kind: 'halfYearStart',
        day: '2027-01-01',
        seasonHalf: 'second',
      });
    });

    test('a Match on 01.07 belongs to July–December, the first half of the season', () => {
      expect(windowFor('2027-07-01T19:00', '2027-06-20').first).toEqual({
        kind: 'halfYearStart',
        day: '2027-07-01',
        seasonHalf: 'first',
      });
    });
  });

  describe('last day', () => {
    test('original + 4 weeks before the half-year end', () => {
      expect(windowFor('2027-01-14T19:00', '2026-12-20').last).toEqual({
        kind: 'fourWeeks',
        day: '2027-02-11',
      });
    });

    test('clamped to 31.12 for a Match on 20.12', () => {
      expect(windowFor('2027-12-20T19:00', '2027-12-01').last).toEqual({
        kind: 'halfYearEnd',
        day: '2027-12-31',
        seasonHalf: 'first',
      });
    });

    test('clamped to 30.06 for a Match on 20.06', () => {
      expect(windowFor('2027-06-20T19:00', '2027-06-10').last).toEqual({
        kind: 'halfYearEnd',
        day: '2027-06-30',
        seasonHalf: 'second',
      });
    });

    test('a Match on 30.06 ends its window that day', () => {
      expect(windowFor('2027-06-30T19:00', '2027-06-10').last).toEqual({
        kind: 'halfYearEnd',
        day: '2027-06-30',
        seasonHalf: 'second',
      });
    });

    test('a Match on 01.07 runs 4 weeks into the second half-year', () => {
      expect(windowFor('2027-07-01T19:00', '2027-06-20').last).toEqual({
        kind: 'fourWeeks',
        day: '2027-07-29',
      });
    });

    test('tie: original + 4 weeks on the half-year end reports the 4-week bound', () => {
      expect(windowFor('2027-12-03T19:00', '2027-11-20').last).toEqual({
        kind: 'fourWeeks',
        day: '2027-12-31',
      });
    });

    test('a date-only original Match works like one with a time', () => {
      expect(windowFor('2027-01-14', '2026-12-20').last).toEqual({
        kind: 'fourWeeks',
        day: '2027-02-11',
      });
    });
  });

  describe('without an original Match', () => {
    test('runs from today to today + 4 weeks, never clamped', () => {
      expect(windowFor(undefined, '2027-12-20')).toEqual({
        first: { kind: 'today', day: '2027-12-20' },
        last: { kind: 'fourWeeksNoAnchor', day: '2028-01-17' },
        ended: false,
      });
    });
  });

  describe('ended', () => {
    test.each([
      ['open: original match in the future', '2027-01-10T19:00', '2026-12-20', false],
      ['open: last valid day (window ends tomorrow)', '2026-11-23T19:00', '2026-12-20', false],
      ['ended: window ends today', '2026-11-22T19:00', '2026-12-20', true],
      ['ended: original match long past', '2026-08-29T19:00', '2026-12-20', true],
      ['ended: a Match on 31.12 seen on 31.12', '2027-12-31T19:00', '2027-12-31', true],
      ['open: a Match on 31.12 seen on 30.12', '2027-12-31T19:00', '2027-12-30', false],
      ['open: no original match', undefined, '2026-12-20', false],
    ])('%s', (_case, originalMatchDateTime, today, ended) => {
      expect(windowFor(originalMatchDateTime, today).ended).toBe(ended);
    });

    test('a Match on 31.12 seen on 31.12 ends at the half-year end', () => {
      expect(windowFor('2027-12-31T19:00', '2027-12-31').last).toEqual({
        kind: 'halfYearEnd',
        day: '2027-12-31',
        seasonHalf: 'first',
      });
    });
  });
});
