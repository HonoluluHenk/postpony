import { defineConfig, devices } from '@playwright/test';
import { E2E_FIXED_NOW } from './e2e-tests/fixed-now';
import { E2E_COMMIT, E2E_VERSION } from './e2e-tests/fixed-version';

// Centralises env reads for this config file; keeps a single place to add
// defaults or validation if needed later.
function readEnv(name: string): string | undefined {
  // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-return
  return process.env[name];
}

// The e2e suite runs against its own dedicated server instance on a separate
// port so it never reuses (and is never polluted by) a developer's
// `npm run dev` server on the default port 3000. Playwright always starts this
// server itself with the APP_CLICK_TT_FIXTURES_DIR env set, which guarantees the
// server-side click-tt.ch scraping is served from the deterministic local HTML
// fixtures. This keeps every test independent and reproducible even when run
// one-by-one (e.g. via the IDE) while a dev server is running.
//
// The server port is configurable via the E2E_APP_PORT env var. It is read
// from .env (loaded below; set per worktree by scripts/setup-worktree.sh) so
// parallel agents get distinct ports on a bare `npm run e2e`. An exported
// shell value still wins because loadEnvFile does not override existing
// variables. It defaults to 3001.
try {
  // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-call
  process.loadEnvFile();
} catch {
  // No .env (fresh checkout) — fall back to defaults below.
}
const E2E_HOSTNAME = 'game-scheduler.localhost';
const E2E_PORT = readEnv('E2E_APP_PORT') ?? '3001';
const E2E_BASE_URL = `https://${E2E_HOSTNAME}:${E2E_PORT}`;
const E2E_IGNORE_HTTPS_ERRORS = readEnv('E2E_IGNORE_HTTPS_ERRORS') !== 'false';

//noinspection JSUnusedGlobalSymbols
export default defineConfig({
  testDir: './e2e-tests',
  testMatch: '**/*.e2e.ts',
  fullyParallel: true,
  forbidOnly: !!readEnv('CI'),
  reporter: [['html', { open: 'never' }]],
  timeout: 30 * 1000,
  // One retry absorbs per-test contention flakes (the ~140 fully-parallel
  // tests re-fetch the IBM Plex webfonts per fresh context while axe scans
  // run, so slow font fetches can flip text metrics and slow scans); the
  // `trace: 'on-first-retry'` above keeps diagnostics for the retry.
  retries: 1,
  // Per-test budget. The heaviest flows (create session → join → one full-page
  // reload per vote → several sort swaps → add date) run ~10-12s even on an
  // idle machine, so the former 10s budget flaked under `fullyParallel`
  // contention. The heaviest test (rank-dates: three join+vote rounds, sort
  // swaps, axe scan) already runs ~17s alone, so the later 20s budget no
  // longer held under load either; 30s gives ~2x headroom without hiding
  // genuine hangs.
  // No global timeout: the former 15s budget for the *entire* run was far too
  // small (the suite alone already runs ~10s headless) and only caused
  // false "Timed out waiting 15s for the entire test run" failures on slower
  // machines / under contention.
  use: {
    baseURL: E2E_BASE_URL,
    colorScheme: 'light',
    contextOptions: { reducedMotion: 'no-preference' },
    locale: 'en-US',
    timezoneId: 'UTC',
    // Explicit desktop default so the committed screenshot baselines have a
    // documented, stable width dependency. Keep in sync with `desktop` in
    // e2e-tests/viewports.ts.
    viewport: { width: 1280, height: 720 },
    trace: 'on-first-retry',
    ignoreHTTPSErrors: E2E_IGNORE_HTTPS_ERRORS,
  },
  expect: {
    toHaveScreenshot: {
      // 2 % tolerance for sub-pixel rendering jitter; tune in one place.
      maxDiffPixelRatio: 0.02,
    },
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    env: {
      APP_HOSTNAME: E2E_HOSTNAME,
      APP_PORT: E2E_PORT,
      // Serve downloaded HTML fixtures instead of hitting the live click-tt.ch
      // site so the scraping flow can be tested offline and deterministically.
      APP_CLICK_TT_FIXTURES_DIR: './src/lib/__fixtures__',
      // Pin the server clock: the fixture dates are fixed, so "today" must be too.
      APP_FIXED_NOW: E2E_FIXED_NOW,
      // Pin the shown version, so no release or commit changes a screenshot baseline.
      APP_VERSION: E2E_VERSION,
      APP_COMMIT: E2E_COMMIT,
      // Let a test move "today" for its own browser context (e2e-tests/test-clock.ts, ADR-0034).
      APP_TEST_CLOCK: 'true',
      // Cheap password hashes: at production's 100 000 PBKDF2 iterations, hashing is most of the server's CPU time.
      APP_PASSWORD_HASH_ITERATIONS: '1000',
    },
    ignoreHTTPSErrors: E2E_IGNORE_HTTPS_ERRORS,
    // The server's own log would bury the test results.
    command: 'npm run start > e2e-server.log',
    url: E2E_BASE_URL,
    reuseExistingServer: false,
    gracefulShutdown: { signal: 'SIGTERM', timeout: 5000 },
    stdout: 'pipe',
    stderr: 'pipe',
  },
});
