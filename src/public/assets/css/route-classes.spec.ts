import {readdirSync, readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {describe, expect, it} from 'vitest';

// Every class a route component puts in `class=` must be defined by a stylesheet
// the page loads, be a deliberate unstyled hook, or be a recorded dead class.
// Caught too late once: `button outline` (BeerCSS has no `.outline`).

const srcDir = fileURLToPath(new URL('../../../', import.meta.url));

const stylesheets = [
  'public/assets/vendor/css/beer.min.css',
  'public/assets/vendor/css/air-datepicker.css',
  ...readdirSync(`${srcDir}public/assets/css`)
    .filter((name) => name.endsWith('.css'))
    .map((name) => `public/assets/css/${name}`),
];

/** Classes with no styling on purpose: JS or test hooks. */
const ALLOWED_HOOKS: Readonly<Record<string, string>> = {
  'action--accepted': 'e2e hook: OpponentPage.acceptedToggle',
  'action--opponent-votable': 'e2e hook: OpponentPage.opponentVotableToggle',
  'side-details': 'ui.js collapses these details on phones; e2e locators',
  'clash-row': 'test marker for a clashing date row; its styling went with the card grid',
};

/**
 * Markup that expects styling which does not exist. Recorded, not fixed, so the
 * test passes today; delete an entry once its markup or CSS is repaired.
 */
const KNOWN_DEAD_CLASSES: Readonly<Record<string, string>> = {
  'action--primary': 'schedule.css nests it as `&--primary`; native nesting never concatenates',
  'action--outline': 'schedule.css nests it as `&--outline`; native nesting never concatenates',
  'action--votable': 'schedule.css nests it as `&--votable`; native nesting never concatenates',
  'global-spinner__label': 'style.css nests it as `&__label`; native nesting never concatenates',
  'redesign-headline': 'its rule was dropped in the CSS rebuild (5fddb51)',
  'redesign-headline-sep': 'its rule was dropped in the CSS rebuild (5fddb51)',
  'gap': 'utility class that neither BeerCSS nor the app CSS defines',
  'items-center': 'utility class that neither BeerCSS nor the app CSS defines',
  'toast': 'BeerCSS 3 has `snackbar`, no `toast`',
  'success': 'BeerCSS 3 has no `success` colour class',
  'votes-details': 'never styled or targeted; the id carries the hook',
  'opponent-view': 'never styled or targeted; the id carries the hook',
};

/**
 * Nested `&--x` / `&__x` rules in the app stylesheets. Native CSS nesting does not
 * join names, so the browser drops them. This catches what the class scan cannot:
 * classes built in helper functions (the vote dots). Recorded, not fixed; delete
 * an entry once its rule is rewritten (`.block--x` or `&.block--x`).
 */
const KNOWN_DROPPED_RULES: readonly string[] = [
  'schedule.css &--ifnecessary',
  'schedule.css &--no',
  'schedule.css &--none',
  'schedule.css &--outline',
  'schedule.css &--primary',
  'schedule.css &--votable',
  'schedule.css &--yes',
  'schedule.css &__list',
  'schedule.css &__title',
  'style.css &__circle',
  'style.css &__label',
];

function read(relativePath: string): string {
  return readFileSync(`${srcDir}${relativePath}`, 'utf8');
}

interface Definitions {
  classes: Set<string>;
  attributeMatchers: ((name: string) => boolean)[];
}

function attributeMatcher(operator: string, value: string): (name: string) => boolean {
  if (operator === '*') {
    return (name) => name.includes(value);
  }
  if (operator === '^') {
    return (name) => name.startsWith(value);
  }
  if (operator === '$') {
    return (name) => name.endsWith(value);
  }
  return (name) => name === value;
}

/**
 * Selector preludes are the text before each `{` back to the previous `{`, `}`
 * or `;`. A nested `&--x` / `&__x` is deliberately NOT read as `.parent--x`:
 * native CSS nesting does not concatenate, Chromium drops such a rule. `&.x`
 * contains `.x` and counts. BeerCSS helpers like `[class*=padding]` count via
 * their attribute operator.
 */
function definitions(): Definitions {
  const result: Definitions = {classes: new Set(), attributeMatchers: []};
  for (const sheet of stylesheets) {
    const css = read(sheet).replace(/\/\*[\s\S]*?\*\//g, '');
    for (const [, prelude = ''] of css.matchAll(/([^{};]*)\{/g)) {
      for (const [, name = ''] of prelude.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)) {
        result.classes.add(name);
      }
      for (const [, operator = '', value = ''] of prelude.matchAll(/\[class([*^$~|]?)=["']?([^"'\]]+)["']?\]/g)) {
        result.attributeMatchers.push(attributeMatcher(operator, value));
      }
    }
  }
  return result;
}

function isDefined(name: string, defs: Definitions): boolean {
  return defs.classes.has(name) || defs.attributeMatchers.some((matches) => matches(name));
}

function routeComponents(dir = 'routes'): string[] {
  return readdirSync(`${srcDir}${dir}`, {withFileTypes: true}).flatMap((entry) => {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) {
      return routeComponents(path);
    }
    return path.endsWith('.tsx') && !path.endsWith('.spec.tsx') ? [path] : [];
  });
}

function stringLiterals(code: string): string {
  return [...code.matchAll(/'([^']*)'|"([^"]*)"/g)].map(([, single, double]) => single ?? double).join(' ');
}

/** The static text of a `class="…"`, ``class={`…`}`` or `class={expr}` attribute. */
function staticClassText([, quoted, template, expression]: RegExpExecArray): string {
  if (quoted !== undefined) {
    return quoted;
  }
  if (template !== undefined) {
    return template.replace(/\$\{([^}]*)\}/g, (_match, inner: string) => ` ${stringLiterals(inner)} `);
  }
  return stringLiterals(expression ?? '');
}

/** class name → `src/routes/…tsx:line` locations. */
function usedClasses(): Map<string, string[]> {
  const used = new Map<string, string[]>();
  for (const file of routeComponents()) {
    const source = read(file);
    for (const match of source.matchAll(/class=(?:"([^"]*)"|\{`([^`]*)`\}|\{([^`}][^}]*)\})/g)) {
      const line = source.slice(0, match.index).split('\n').length;
      for (const name of staticClassText(match).split(/\s+/).filter(Boolean)) {
        used.set(name, [...used.get(name) ?? [], `src/${file}:${line}`]);
      }
    }
  }
  return used;
}

/** `<file> &--x` for every nested rule the browser drops, in the app stylesheets. */
function droppedRules(): string[] {
  return stylesheets
    .filter((sheet) => !sheet.includes('/vendor/'))
    .flatMap((sheet) => {
      const css = read(sheet).replace(/\/\*[\s\S]*?\*\//g, '');
      const file = sheet.slice(sheet.lastIndexOf('/') + 1);
      return [...css.matchAll(/&(?:--|__)[\w-]+/g)].map(([rule]) => `${file} ${rule}`);
    })
    .sort();
}

describe('route component classes', () => {
  const defs = definitions();
  const used = usedClasses();

  it('uses only classes a stylesheet defines (or a listed hook / known dead class)', () => {
    const unknown = [...used]
      .filter(([name]) => !isDefined(name, defs) && !(name in ALLOWED_HOOKS) && !(name in KNOWN_DEAD_CLASSES))
      .map(([name, locations]) => `.${name} in ${locations.join(', ')}`);

    expect(unknown, 'no stylesheet defines these classes').toEqual([]);
  });

  it('keeps ALLOWED_HOOKS and KNOWN_DEAD_CLASSES current', () => {
    const stale = [...Object.keys(ALLOWED_HOOKS), ...Object.keys(KNOWN_DEAD_CLASSES)]
      .filter((name) => !used.has(name) || isDefined(name, defs))
      .map((name) => `${name}: ${used.has(name) ? 'now defined by a stylesheet' : 'no longer used'}, remove it`);

    expect(stale).toEqual([]);
  });

  it('has no nested `&--x` / `&__x` rules beyond the recorded ones', () => {
    expect(droppedRules(), 'the browser drops these; write `.block--x` or `&.block--x`').toEqual(KNOWN_DROPPED_RULES);
  });
});
