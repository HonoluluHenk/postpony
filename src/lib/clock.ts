import { Temporal } from '@js-temporal/polyfill';
import { nowInstant } from './temporal-utils';

/** The club's time zone: every "today" and wall-clock time is a Swiss one. */
const SERVER_TIME_ZONE = 'Europe/Zurich';

/**
 * The clock a request reads: handlers get it from `app.clock()`, never from
 * the platform. The server clock serves every request in production; the e2e
 * server can swap in a fixed clock per request (`src/test-clock.ts`, ADR-0034).
 */
export interface AppClock {
  /** The current instant (`createdAt`, iCal `DTSTAMP`). */
  now(): Temporal.Instant;
  /** The current wall-clock time in Europe/Zurich (the generator's lower bound). */
  wallClock(): Temporal.PlainDateTime;
  /** Today's calendar day in Europe/Zurich (Selection and Planning Windows, footer year). */
  today(): Temporal.PlainDate;
}

/** Derives the zoned views from one source of instants, so they never disagree. */
function clockFrom(now: () => Temporal.Instant): AppClock {
  function wallClock(): Temporal.PlainDateTime {
    return now().toZonedDateTimeISO(SERVER_TIME_ZONE).toPlainDateTime();
  }
  return {
    now,
    wallClock,
    today: (): Temporal.PlainDate => wallClock().toPlainDate(),
  };
}

/** The server's clock: the real time, or `APP_FIXED_NOW` when it is pinned. */
export const serverClock: AppClock = clockFrom(nowInstant);

/** A clock standing still at `at`: tests, and the e2e test clock. */
export function fixedClock(at: Temporal.Instant): AppClock {
  return clockFrom(() => at);
}

/** A stored ISO instant as the Swiss wall-clock time the pages format (`YYYY-MM-DDTHH:mm`). */
export function swissWallClockIso(isoInstant: string): string {
  return Temporal.Instant.from(isoInstant)
    .toZonedDateTimeISO(SERVER_TIME_ZONE)
    .toPlainDateTime()
    .toString({ smallestUnit: 'minute' });
}
