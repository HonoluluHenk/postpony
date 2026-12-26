import { defineConfig, devices } from '@playwright/test';
import base from './playwright.config';
import { viewports } from './e2e-tests/viewports';

// `npm run e2e:browsers`: the e2e tests in all three engines, on the host and by hand.
// The gate and CI run Chromium only (docs/arc42/11-risks.md).
//noinspection JSUnusedGlobalSymbols
export default defineConfig(base, {
  // The baselines are the Chromium container's.
  ignoreSnapshots: true,
  // A test that is flaky in one engine is a finding here.
  retries: 0,
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: viewports.desktop } },
    { name: 'firefox', use: { ...devices['Desktop Firefox'], viewport: viewports.desktop } },
    { name: 'webkit', use: { ...devices['Desktop Safari'], viewport: viewports.desktop } },
  ],
});
