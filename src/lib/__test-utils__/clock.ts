import { Temporal } from '@js-temporal/polyfill';
import { type AppClock, fixedClock } from '../clock';

/**
 * A clock standing still at a Zurich wall-clock time (`2026-08-25T08:00`), the
 * way specs think about "today". Pass it as `createApp({ clock })`.
 */
export function zurichClockAt(wallClockIso: string): AppClock {
  return fixedClock(
    Temporal.PlainDateTime.from(wallClockIso).toZonedDateTime('Europe/Zurich').toInstant(),
  );
}
