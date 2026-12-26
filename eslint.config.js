import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';

const CLOCK_MESSAGE =
  'Read the clock through its seam: app.clock() in handlers, nowInstant() in temporal-utils.ts underneath.';
const RANDOM_MESSAGE =
  'Use the random/id seam in crypto-utils.ts (ids: PostponementRules.newId()).';
const FETCH_MESSAGE =
  'Fetch through fetchText() in src/lib/http-client.ts: it sends the click-tt.ch headers and owns the error contract.';
const clockProperties = [{ object: 'Date', property: 'now', message: CLOCK_MESSAGE }];
const randomProperties = [{ object: 'Math', property: 'random', message: RANDOM_MESSAGE }];
// The bare `fetch` is banned through `no-restricted-globals` in the production block below.
const fetchProperties = ['globalThis', 'global', 'window', 'self'].map((object) => ({
  object,
  property: 'fetch',
  message: FETCH_MESSAGE,
}));
// Each global is banned bare (`Date`) and through a receiver (`globalThis.Date`, `window.Date`).
const clockSyntax = [
  {
    selector: [
      "NewExpression[callee.name='Date'][arguments.length=0]",
      "NewExpression[callee.property.name='Date'][arguments.length=0]",
    ].join(', '),
    message: `${CLOCK_MESSAGE} Pass a fixed date to new Date(...).`,
  },
  // `Date()` without `new` ignores its arguments and returns the current time.
  {
    selector: "CallExpression[callee.name='Date'], CallExpression[callee.property.name='Date']",
    message: CLOCK_MESSAGE,
  },
  // The bare `Date.now` is in `clockProperties`.
  {
    selector: "MemberExpression[object.property.name='Date'][property.name='now']",
    message: CLOCK_MESSAGE,
  },
  {
    selector: [
      "MemberExpression[object.name='Temporal'][property.name='Now']",
      "MemberExpression[object.property.name='Temporal'][property.name='Now']",
    ].join(', '),
    message: CLOCK_MESSAGE,
  },
];
const randomSyntax = [
  // The bare `Math.random` is in `randomProperties`.
  {
    selector: "MemberExpression[object.property.name='Math'][property.name='random']",
    message: RANDOM_MESSAGE,
  },
  {
    // Any receiver: `crypto.`, `globalThis.crypto.`, `webcrypto.`, a `node:crypto`
    // namespace import, a computed `['randomUUID']`, or a destructured binding.
    selector: [
      'MemberExpression[property.name=/^(randomUUID|getRandomValues)$/]',
      'MemberExpression[property.value=/^(randomUUID|getRandomValues)$/]',
      'ObjectPattern > Property[key.name=/^(randomUUID|getRandomValues)$/]',
    ].join(', '),
    message: RANDOM_MESSAGE,
  },
];
// `browser.newContext()` skips the external-request guard; e2e tests take the `newContext` fixture.
const newContextSyntax = [
  {
    selector: "CallExpression[callee.type='MemberExpression'][callee.property.name='newContext']",
    message:
      'Open extra contexts with the newContext fixture from e2e-tests/fixtures.ts: it keeps the external-request guard.',
  },
];
// Every test width has a purpose (docs/ux-guidelines.md, *Screen widths*), so sizes come from one file.
// Not caught: a size that reaches Playwright through a variable (`viewport: size`).
const viewportSyntax = [
  {
    selector: "MemberExpression[property.name='setViewportSize']",
    message: 'Resize with setViewport(page, name) from e2e-tests/viewports.ts.',
  },
  {
    selector: "Property[key.name='viewport'] > ObjectExpression",
    message: 'Take the size from viewports.<name> in e2e-tests/viewports.ts.',
  },
];
// A raw reading can fall between two layouts: styles and fonts that load late move the element.
const boundingBoxSyntax = [
  {
    selector: "MemberExpression[property.name='boundingBox']",
    message:
      'Measure with boxOf(locator) from e2e-tests/box-of.ts: it waits until the box stands still.',
  },
];
// Not in `playwright.config.ts`: the project there overrides the preset's viewport.
const deviceSyntax = [
  {
    selector: "MemberExpression[object.name='devices']",
    message:
      'A device preset brings its own width: set viewports.<name>, isMobile and hasTouch instead.',
  },
];
const randomImports = ['crypto', 'node:crypto'].map((name) => ({
  name,
  importNames: ['randomUUID', 'getRandomValues', 'webcrypto'],
  message: RANDOM_MESSAGE,
}));
const testClockImport = {
  group: ['**/test-clock', '**/test-clock.*'],
  message:
    'The e2e test clock is Node-only: only src/index.ts may import src/test-clock.ts (ADR-0034).',
};
const fixtureSourceImport = {
  group: ['**/click-tt-fixture-source', '**/click-tt-fixture-source.*'],
  message:
    'The fixture source is Node-only: only src/index.ts and specs may import src/lib/click-tt-fixture-source.ts (ADR-0036).',
};

export default tseslint.config(
  {
    ignores: [
      'dist/**',
      '.cloudflare/**',
      'coverage/**',
      'playwright-report/**',
      'test-results/**',
      'node_modules/**',
      // Agent skills (third-party scripts, e.g. unslop) aren't app code.
      '.agents/**',
      '.claude/**',
      // Scratch scripts the Playwright MCP browser writes (git-ignored).
      '.playwright-mcp/**',
      // Git worktree checkouts contain their own config-file copies that would
      // blow past the allowDefaultProject file cap below.
      'worktrees/**',
      'src/public/assets/vendor/**',
    ],
  },
  eslint.configs.recommended,
  {
    name: 'app/typescript',
    files: ['**/*.ts', '**/*.tsx'],
    // Type-aware TypeScript rules must only apply to `.ts` files. Applying them
    // to `.js` files would surface TypeScript errors on plain JavaScript.
    extends: [
      // use tslint equivalents for eslint-recommended:
      tseslint.configs.eslintRecommended,
      ...tseslint.configs.strictTypeChecked,
      ...tseslint.configs.stylisticTypeChecked,
    ],
    languageOptions: {
      globals: {
        ...globals.node,
      },
      parserOptions: {
        projectService: {
          allowDefaultProject: ['*.config.ts', '*.config.js', 'scripts/run-migration.ts'],
        },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/explicit-function-return-type': [
        'error',
        {
          allowIIFEs: true,
          allowDirectConstAssertionInArrowFunctions: true,
        },
      ],
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
        },
      ],
      '@typescript-eslint/no-explicit-any': 'error',
      // `no-non-null-assertion` (from strictTypeChecked) and this stylistic rule
      // are mutually exclusive: one forbids `x!`, the other demands it over
      // `x as T`. Keep the safety rule and allow the explicit `as` cast.
      '@typescript-eslint/non-nullable-type-assertion-style': 'off',
      // Change-proof types: a cast silences the compiler. Parse at the boundary,
      // narrow with a type guard, or use `satisfies` instead. `as const` stays allowed.
      '@typescript-eslint/consistent-type-assertions': ['error', { assertionStyle: 'never' }],
      '@typescript-eslint/restrict-template-expressions': [
        'error',
        {
          allowNumber: true,
        },
      ],
      // Change-proof types: a new union member breaks every switch that must handle it.
      '@typescript-eslint/switch-exhaustiveness-check': [
        'error',
        {
          considerDefaultExhaustiveForUnions: false,
          requireDefaultForNonUnion: true,
        },
      ],
      // Flat control flow: guard clauses and early returns instead of nesting.
      'max-depth': ['error', 3],
      'no-else-return': ['error', { allowElseIf: false }],
      'no-lonely-if': 'error',
      // A rethrown error keeps its cause, so the log shows the root of the failure.
      'preserve-caught-error': 'error',
      // Clock, randomness and ids go through their seams (`app.clock()` over `nowInstant()` in `temporal-utils.ts`,
      // `PostponementRules.newId()`, `crypto-utils.ts`), so tests stay deterministic. Each seam
      // file is exempt below from its own ban only.
      'no-restricted-properties': ['error', ...clockProperties, ...randomProperties],
      'no-restricted-syntax': ['error', ...clockSyntax, ...randomSyntax],
      'no-restricted-imports': ['error', ...randomImports],
    },
  },
  {
    // Spec files rely on deliberately loosely-typed mocks (`any`), so the
    // strict type-aware "unsafe *" rules would only add noise here.
    files: ['**/*.spec.ts', '**/*.spec.tsx'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unsafe-assignment': 'off',
      '@typescript-eslint/no-unsafe-member-access': 'off',
      '@typescript-eslint/no-unsafe-call': 'off',
      '@typescript-eslint/no-unsafe-argument': 'off',
      '@typescript-eslint/no-unsafe-return': 'off',
      // Partial fixtures and mocks are cast on purpose in tests.
      '@typescript-eslint/consistent-type-assertions': 'off',
    },
  },
  {
    // Flat callbacks in production code. Test suites nest describe/it by design,
    // so specs and e2e tests are exempt.
    name: 'app/max-nested-callbacks',
    ignores: ['**/*.spec.ts', '**/*.spec.tsx', '**/*.spec.js', 'e2e-tests/**'],
    rules: {
      'max-nested-callbacks': ['error', 3],
    },
  },
  {
    files: ['e2e-tests/**/*.ts'],
    languageOptions: {
      globals: {
        ...globals.browser,
      },
    },
    rules: {
      // Partial fixtures and DOM lookups are cast on purpose in tests.
      '@typescript-eslint/consistent-type-assertions': 'off',
      // Repeats the base list: a later rule entry replaces it, it does not merge.
      'no-restricted-syntax': [
        'error',
        ...clockSyntax,
        ...randomSyntax,
        ...newContextSyntax,
        ...viewportSyntax,
        ...deviceSyntax,
        ...boundingBoxSyntax,
      ],
    },
  },
  {
    // The one file with sizes. Repeats the e2e list without the viewport bans.
    files: ['e2e-tests/viewports.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...clockSyntax,
        ...randomSyntax,
        ...newContextSyntax,
        ...boundingBoxSyntax,
      ],
    },
  },
  {
    // The one file that measures. Repeats the e2e list without the bounding box ban.
    files: ['e2e-tests/box-of.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...clockSyntax,
        ...randomSyntax,
        ...newContextSyntax,
        ...viewportSyntax,
        ...deviceSyntax,
      ],
    },
  },
  {
    files: ['playwright*.config.ts'],
    rules: {
      'no-restricted-syntax': ['error', ...clockSyntax, ...randomSyntax, ...viewportSyntax],
    },
  },
  {
    files: ['src/public/assets/**/*.js'],
    languageOptions: {
      globals: {
        ...globals.browser,
        ui: 'readonly',
        AirDatepicker: 'readonly',
        AirDatepickerLocale: 'readonly',
      },
    },
  },
  {
    files: ['**/*.js', '**/*.mjs', '**/*.cjs'],
    ...tseslint.configs.disableTypeChecked,
  },
  {
    // Build/tooling scripts live outside the app tsconfig and are not part of
    // the type-checked program; treat them like plain JavaScript.
    files: ['scripts/**/*.ts'],
    ...tseslint.configs.disableTypeChecked,
  },
  {
    // Standalone Node tooling scripts (e.g. `scripts/release.mjs`) run under
    // plain Node, not the browser or the type-checked program.
    files: ['scripts/**/*.mjs'],
    languageOptions: {
      globals: {
        ...globals.node,
      },
    },
  },
  {
    // Production fence for the two Node-only test switches: the e2e test clock (ADR-0034) and
    // the fixture source of Fixture Mode (ADR-0036). Only the Node entry may wire them, so the
    // Worker bundle (worker.ts and everything it imports) can never contain them. Repeats the
    // random imports: a later rule entry replaces the base list, it does not merge.
    files: ['src/**/*.ts', 'src/**/*.tsx', 'worker.ts'],
    ignores: ['src/index.ts', '**/*.spec.ts', '**/*.spec.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        { paths: randomImports, patterns: [testClockImport, fixtureSourceImport] },
      ],
    },
  },
  {
    // Specs may pass the fixture source to the built app or to the port. The test clock stays
    // fenced: only its own spec imports it.
    files: ['src/**/*.spec.ts', 'src/**/*.spec.tsx'],
    ignores: ['src/test-clock.spec.ts'],
    rules: {
      'no-restricted-imports': ['error', { paths: randomImports, patterns: [testClockImport] }],
    },
  },
  {
    // The network seam: production code fetches only through `fetchText` (src/lib/http-client.ts).
    // Specs and test utils stub and probe the global on purpose. The seam files below repeat
    // `fetchProperties`: a later rule entry replaces this list, it does not merge.
    files: ['src/**/*.ts', 'src/**/*.tsx', 'worker.ts'],
    ignores: [
      'src/lib/http-client.ts',
      'src/lib/__test-utils__/**',
      '**/*.spec.ts',
      '**/*.spec.tsx',
    ],
    rules: {
      'no-restricted-globals': ['error', { name: 'fetch', message: FETCH_MESSAGE }],
      'no-restricted-properties': [
        'error',
        ...clockProperties,
        ...randomProperties,
        ...fetchProperties,
      ],
    },
  },
  {
    // The clock seam (`CODING_STANDARDS.md`, *Seams for system resources*): `nowInstant()`
    // is the only reader of the clock, so the `APP_FIXED_NOW` pin reaches every caller.
    files: ['src/lib/temporal-utils.ts'],
    rules: {
      'no-restricted-properties': ['error', ...randomProperties, ...fetchProperties],
      'no-restricted-syntax': ['error', ...randomSyntax],
    },
  },
  {
    // The random/id seam: the only file that may read randomness directly.
    files: ['src/lib/crypto-utils.ts'],
    rules: {
      'no-restricted-properties': ['error', ...clockProperties, ...fetchProperties],
      'no-restricted-syntax': ['error', ...clockSyntax],
      'no-restricted-imports': 'off',
    },
  },
);
