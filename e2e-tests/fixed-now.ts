/**
 * The instant the e2e server clock is pinned to (`APP_FIXED_NOW`, set in
 * playwright.config.ts), so the suite gives the same result on any day. The
 * click-tt fixture matches carry fixed dates; this day lies before every date
 * the tests add (from 11.01.2027) and before the default match's Planning
 * Window (14.01.2027: from its half-year start 01.01.2027 to 11.02.2027), so
 * the generator's From defaults to 01.01.2027. 09:00 in Zurich.
 *
 * It is the default "today" only: a test that needs another day sets it for
 * its own browser context with `setToday` (`test-clock.ts`, ADR-0034).
 *
 * The browser clock stays real: date pickers take today, min and max from the
 * server, and no assertion reads the browser's date. Freezing it with
 * Playwright's `clock.setFixedTime` made seven HTMX tests flaky.
 */
export const E2E_FIXED_NOW = '2026-12-20T08:00:00Z';
