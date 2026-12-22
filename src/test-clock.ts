import { Temporal } from '@js-temporal/polyfill';
import { parse } from 'hono/utils/cookie';
import { type AppClock, fixedClock, serverClock } from './lib/clock';
import { AppError } from './lib/errors';

/**
 * The e2e test clock (ADR-0034): a request carrying this cookie reads a clock
 * standing still at the cookie's instant, so one browser context can move
 * "today" without touching the others. Node-only: `src/index.ts` wires it
 * when `APP_TEST_CLOCK` is on; the Worker never imports this module (lint
 * and `npm run worker:smoke` check it).
 */
export const TEST_CLOCK_COOKIE = 'postpony-test-now';

/** Strict ISO instant (`Z` or an offset); anything else is no instant. */
function parseInstant(value: string): Temporal.Instant | undefined {
  try {
    return Temporal.Instant.from(value);
  } catch {
    return undefined;
  }
}

/**
 * The request's clock: the server clock without the cookie, a fixed clock at
 * the cookie's instant with it. A cookie that is no ISO instant is refused
 * (400) rather than ignored, so a typo in a test fails loudly.
 */
export function testClockFor(request: Request): AppClock {
  const cookieHeader = request.headers.get('cookie');
  const value =
    cookieHeader === null ? undefined : parse(cookieHeader, TEST_CLOCK_COOKIE)[TEST_CLOCK_COOKIE];
  if (value === undefined) {
    return serverClock;
  }
  const instant = parseInstant(value);
  if (instant === undefined) {
    throw new AppError(
      `Test clock cookie ${TEST_CLOCK_COOKIE}: ${JSON.stringify(value.slice(0, 64))} is not an ISO instant such as 2027-02-11T08:00:00Z`,
      400,
    );
  }
  return fixedClock(instant);
}
