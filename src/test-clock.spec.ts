import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { serverClock } from './lib/clock';
import { AppError } from './lib/errors';
import { TEST_CLOCK_COOKIE, testClockFor } from './test-clock';

function requestWithCookie(cookie?: string): Request {
  return new Request(
    'https://game-scheduler.localhost:3001/',
    cookie === undefined ? {} : { headers: { cookie } },
  );
}

describe('testClockFor', () => {
  test('without the cookie, the request reads the server clock', () => {
    expect(testClockFor(requestWithCookie())).toBe(serverClock);
    expect(testClockFor(requestWithCookie('lang=en-US'))).toBe(serverClock);
  });

  test("with the cookie, the request's today is the cookie's day in Zurich", () => {
    const clock = testClockFor(
      requestWithCookie(`lang=en-US; ${TEST_CLOCK_COOKIE}=2027-02-11T08:00:00Z`),
    );

    expect(clock.now().toString()).toBe('2027-02-11T08:00:00Z');
    expect(clock.today().toString()).toBe('2027-02-11');
  });

  test.each(['2027-02-11', '2027-02-11T08:00', 'tomorrow', ''])(
    'refuses a cookie that is no ISO instant: %j',
    (value) => {
      const refuse = (): unknown =>
        testClockFor(requestWithCookie(`${TEST_CLOCK_COOKIE}=${value}`));

      expect(refuse).toThrow(AppError);
      expect(refuse).toThrow(
        `Test clock cookie ${TEST_CLOCK_COOKIE}: "${value}" is not an ISO instant`,
      );
    },
  );
});

test("the e2e helper's copy of the cookie name matches the server's", () => {
  // e2e-tests/test-clock.ts cannot import server code, so it duplicates the name.
  const helper = readFileSync(join(__dirname, '../e2e-tests/test-clock.ts'), 'utf-8');

  expect(helper).toContain(`const TEST_CLOCK_COOKIE = '${TEST_CLOCK_COOKIE}';`);
});
