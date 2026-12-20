import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';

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
          allowDirectConstAssertionInArrowFunctions: true
        }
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
      '@typescript-eslint/consistent-type-assertions': ['error', {assertionStyle: 'never'}],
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
      'no-else-return': ['error', {allowElseIf: false}],
      'no-lonely-if': 'error',
      // A rethrown error keeps its cause, so the log shows the root of the failure.
      'preserve-caught-error': 'error',
      // Clock, randomness and ids go through their seams (`PostponementRules.now()`/`newId()`,
      // `crypto-utils.ts`, `temporal-utils.ts`), so tests stay deterministic. The seam files
      // are exempt below.
      'no-restricted-properties': [
        'error',
        {object: 'Date', property: 'now', message: 'Read the clock through a seam (e.g. PostponementRules.now()).'},
        {object: 'Math', property: 'random', message: 'Use the random/id seam in crypto-utils.ts.'},
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: "NewExpression[callee.name='Date'][arguments.length=0]",
          message: 'Read the clock through a seam (e.g. PostponementRules.now()); pass a fixed date to new Date(...).',
        },
        {
          // `Date()` without `new` ignores its arguments and returns the current time.
          selector: "CallExpression[callee.name='Date']",
          message: 'Read the clock through a seam (e.g. PostponementRules.now()).',
        },
        {
          selector: "MemberExpression[object.name='Temporal'][property.name='Now']",
          message: 'Read the clock through a seam (e.g. nowPlainDateTimeIso() in temporal-utils.ts).',
        },
        {
          // Any receiver: `crypto.`, `globalThis.crypto.`, `webcrypto.`, a `node:crypto`
          // namespace import, a computed `['randomUUID']`, or a destructured binding.
          selector: [
            'MemberExpression[property.name=/^(randomUUID|getRandomValues)$/]',
            'MemberExpression[property.value=/^(randomUUID|getRandomValues)$/]',
            'ObjectPattern > Property[key.name=/^(randomUUID|getRandomValues)$/]',
          ].join(', '),
          message: 'Use the random/id seam in crypto-utils.ts (ids: PostponementRules.newId()).',
        },
      ],
      'no-restricted-imports': [
        'error',
        ...['crypto', 'node:crypto'].map((name) => ({
          name,
          importNames: ['randomUUID', 'getRandomValues', 'webcrypto'],
          message: 'Use the random/id seam in crypto-utils.ts (ids: PostponementRules.newId()).',
        })),
      ],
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
    },
  },
  {
    files: ['src/public/assets/**/*.js'],
    languageOptions: {
      globals: {
        ...globals.browser,
        htmx: 'readonly',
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
    // The seams for clock, randomness and ids (`CODING_STANDARDS.md`, *Seams for system
    // resources*): the only files that may read them directly.
    files: ['src/lib/postponement.ts', 'src/lib/crypto-utils.ts', 'src/lib/temporal-utils.ts'],
    rules: {
      'no-restricted-properties': 'off',
      'no-restricted-syntax': 'off',
      'no-restricted-imports': 'off',
    },
  },
);
