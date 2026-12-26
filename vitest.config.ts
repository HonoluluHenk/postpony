import { resolve } from 'path';
import { defineConfig } from 'vitest/config';
import { playwright } from '@vitest/browser-playwright';

export default defineConfig({
  test: {
    // A test that needs another one to run first fails. The run prints its seed: repeat it
    // with `--sequence.seed=<seed>`.
    sequence: { shuffle: { files: true, tests: true } },
    coverage: {
      enabled: true,
      provider: 'v8',
      reporter: ['text', 'html', 'lcov'],
      reportsDirectory: './coverage',
      include: ['src/**/*.{ts,tsx}', 'src/public/assets/js/*.js'],
      exclude: [
        'src/**/*.{test,spec}.{ts,tsx}',
        'src/public/assets/js/*.spec.js',
        'src/public/assets/vendor/**',
        'src/public/assets/js/main.js',
        // ponytail: the process entry point boots a live HTTP/TLS server on
        // import, so it is not unit-testable; the e2e suite boots it end-to-end.
        'src/index.ts',
      ],
      // Every module must clear 95% in all four metrics; a regression fails
      // `npm run test` (and therefore `npm run verify`).
      thresholds: {
        statements: 95,
        branches: 95,
        functions: 95,
        lines: 95,
        perFile: true,
      },
    },
    projects: [
      {
        test: {
          name: 'unit',
          // Every spy is restored before the next test, so no spec needs a hook for it.
          restoreMocks: true,
          typecheck: { enabled: true },
          globals: true,
          environment: 'node',
          include: ['src/**/*.{test,spec}.{ts,tsx}'],
          exclude: ['node_modules'],
          // Tests never reach the network: blocks fetch and sockets to non-loopback hosts.
          setupFiles: ['src/lib/__test-utils__/no-network.ts'],
        },
      },
      {
        test: {
          name: 'browser',
          restoreMocks: true,
          globals: true,
          browser: {
            enabled: true,
            // Chromium resolves no host but localhost, so nothing on the page (img, script,
            // XHR) reaches the network. ponytail: IP literals skip DNS; the fetch guard
            // in the setup file covers those for fetch.
            provider: playwright({
              launchOptions: { args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost'] },
            }),
            headless: true,
            instances: [{ browser: 'chromium' }],
          },
          include: ['src/public/assets/js/*.spec.js'],
          setupFiles: ['src/lib/__test-utils__/no-network.ts'],
        },
      },
    ],
  },
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
});
