import { type Page, test } from '@playwright/test';

/**
 * The cookie the e2e server's test clock reads (ADR-0033). Duplicated from
 * `TEST_CLOCK_COOKIE` in `src/test-clock.ts`: the e2e program cannot import
 * server code. `src/test-clock.spec.ts` checks the two stay equal.
 */
const TEST_CLOCK_COOKIE = 'postpony-test-now';

/**
 * Moves the server's "today" for this page's browser context only: every
 * later request reads a clock standing still at `isoInstant` (an ISO instant
 * with `Z` or an offset, e.g. `2027-02-11T08:00:00Z`). Other tests keep the
 * pinned `E2E_FIXED_NOW`, so this is safe under `fullyParallel`. Reload or
 * navigate afterwards: a page already shown keeps its old "today".
 */
export async function setToday(page: Page, isoInstant: string): Promise<void> {
  const baseURL = test.info().project.use.baseURL;
  if (baseURL === undefined) {
    throw new Error('setToday needs the baseURL from playwright.config.ts');
  }
  await page.context().addCookies([{ name: TEST_CLOCK_COOKIE, value: isoInstant, url: baseURL }]);
}
