import { Temporal } from '@js-temporal/polyfill';
import { afterEach, describe, expect, test } from 'vitest';
import config from '../config';
import { fixedClock, serverClock, swissWallClockIso } from './clock';

describe('fixedClock', () => {
  test('derives the Zurich wall clock and day from its instant', () => {
    // 22:30 UTC is 23:30 in Zurich (CET, UTC+1): still the 4th.
    const clock = fixedClock(Temporal.Instant.from('2027-01-04T22:30:00Z'));

    expect(clock.now().toString()).toBe('2027-01-04T22:30:00Z');
    expect(clock.wallClock().toString()).toBe('2027-01-04T23:30:00');
    expect(clock.today().toString()).toBe('2027-01-04');
  });

  test('a UTC evening can already be tomorrow in Zurich', () => {
    // 23:30 UTC on 31.12. is 00:30 on 1.1. in Zurich.
    const clock = fixedClock(Temporal.Instant.from('2026-12-31T23:30:00Z'));

    expect(clock.today().toString()).toBe('2027-01-01');
  });
});

describe('serverClock', () => {
  afterEach(() => {
    config.set('fixed-now', '');
  });

  test('reads the pinned server instant (APP_FIXED_NOW)', () => {
    config.set('fixed-now', '2027-01-04T22:30:00Z');

    expect(serverClock.now().toString()).toBe('2027-01-04T22:30:00Z');
    expect(serverClock.wallClock().toString()).toBe('2027-01-04T23:30:00');
    expect(serverClock.today().toString()).toBe('2027-01-04');
  });
});

describe('swissWallClockIso', () => {
  test.each([
    ['winter', '2026-12-22T13:05:42.123Z', '2026-12-22T14:05'],
    ['summer', '2026-08-25T06:00:00.000Z', '2026-08-25T08:00'],
    ['a UTC evening that is the next Swiss day', '2026-12-31T23:30:00.000Z', '2027-01-01T00:30'],
  ])('converts a stored instant to Swiss time to the minute: %s', (_name, instant, expected) => {
    expect(swissWallClockIso(instant)).toBe(expected);
  });
});
