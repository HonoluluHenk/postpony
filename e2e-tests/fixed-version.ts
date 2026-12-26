/**
 * The build the e2e server names on every page (`APP_VERSION`, `APP_COMMIT`, set in
 * playwright.config.ts), so neither a release nor a commit changes a screenshot baseline.
 * The development form is the longer one, so it also tests the header's layout.
 */
export const E2E_VERSION = '1.2.3-dev';
export const E2E_COMMIT = '0123456789abcdef0123456789abcdef01234567';

/** What the pages show for that build. */
export const E2E_VERSION_LABEL = 'v1.2.3-dev (0123456)';
