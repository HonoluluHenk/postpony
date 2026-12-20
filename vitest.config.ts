import { resolve } from 'path';
import { defineConfig } from 'vitest/config';
import { playwright } from '@vitest/browser-playwright';

export default defineConfig({
  test: {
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
          typecheck: {enabled: true},
          globals: true,
          environment: 'node',
          include: ['src/**/*.{test,spec}.{ts,tsx}'],
          exclude: ['node_modules'],
        },
      },
      {
        test: {
          name: 'browser',
          globals: true,
          browser: {
            enabled: true,
            provider: playwright(),
            headless: true,
            instances: [{browser: 'chromium'}],
          },
          include: ['src/public/assets/js/*.spec.js'],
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
