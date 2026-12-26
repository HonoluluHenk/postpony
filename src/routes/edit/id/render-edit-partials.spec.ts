import { describe, expect, test } from 'vitest';
import { Temporal } from '@js-temporal/polyfill';
import { aSession } from '../../../lib/__test-utils__/builders';
import { addFormDefaults } from './render-edit-partials';

test('addFormDefaults leaves the single date empty when the original match has no time yet, so the placeholder shows the format', () => {
  expect(
    addFormDefaults(
      aSession({ originalMatchDateTime: '2027-01-14' }),
      'de-CH',
      Temporal.PlainDate.from('2026-08-25'),
    ).proposedDateTime,
  ).toBe('');
});

describe('addFormDefaults generator range', () => {
  // From and To are the Planning Window's first and last day, both clamped to
  // the original match's half-year. Once the window has ended the generator
  // is not rendered, so its defaults do not matter.
  test.each([
    [
      'original match today: To clamped to the half-year end',
      '2026-12-20',
      '2026-12-20T19:00',
      '12/20/2026',
      '12/31/2026',
    ],
    [
      'original match in the next half-year: From at its start',
      '2026-12-20',
      '2027-01-10T19:00',
      '01/01/2027',
      '02/07/2027',
    ],
    [
      'original match late in its half-year: To at its end',
      '2027-06-10',
      '2027-06-20T19:00',
      '06/10/2027',
      '06/30/2027',
    ],
    ['no original match', '2026-12-20', undefined, '12/20/2026', '01/17/2027'],
  ])('%s', (_case, today, originalMatchDateTime, expectedFrom, expectedTo) => {
    const { fromDate, toDate } = addFormDefaults(
      aSession(originalMatchDateTime === undefined ? {} : { originalMatchDateTime }),
      'en-US',
      Temporal.PlainDate.from(today),
    );

    expect({ fromDate, toDate }).toEqual({ fromDate: expectedFrom, toDate: expectedTo });
  });
});
