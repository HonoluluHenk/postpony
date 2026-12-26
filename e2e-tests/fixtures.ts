import AxeBuilder from '@axe-core/playwright';
import {
  type BrowserContext,
  type BrowserContextOptions,
  expect as baseExpect,
  type ExpectMatcherState,
  type MatcherReturnType,
  type Page,
  test as base,
} from '@playwright/test';
import { layoutProblems } from './layout-problems';

/** Matches every URL outside `origin`. A regex, unlike a predicate, leaves app requests uninterrupted. */
function outside(origin: string): RegExp {
  return new RegExp(`^(?!${origin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/)`);
}

/** Aborts every request from `context` off `origin`; returns the live list of blocked URLs. */
async function blockExternalRequests(
  context: BrowserContext,
  origin: string,
): Promise<readonly string[]> {
  const blocked: string[] = [];
  await context.route(outside(origin), (route) => {
    blocked.push(route.request().url());
    return route.abort('blockedbyclient');
  });
  return blocked;
}

interface Fixtures {
  /** Opens an extra browser context under the same external-request guard as `context`. */
  readonly newContext: (options?: BrowserContextOptions) => Promise<BrowserContext>;
}

export const test = base.extend<Fixtures>({
  // Tests never fetch external resources (CODING_STANDARDS.md, Testing): a request to any
  // host but the app's is aborted and fails the test, even if the page shrugs it off.
  context: async ({ context, baseURL }, use) => {
    const blocked = await blockExternalRequests(context, new URL(baseURL ?? '').origin);
    await use(context);
    baseExpect(blocked, 'external requests (tests never fetch external resources)').toEqual([]);
  },
  // `browser.newContext()` would skip the guard above; open extra contexts through this instead.
  newContext: async ({ browser, baseURL }, use) => {
    const opened: { readonly context: BrowserContext; readonly blocked: readonly string[] }[] = [];
    await use(async (options) => {
      // eslint-disable-next-line no-restricted-syntax -- the one place that opens contexts, guarded below
      const context = await browser.newContext(options);
      opened.push({
        context,
        blocked: await blockExternalRequests(context, new URL(baseURL ?? '').origin),
      });
      return context;
    });
    await Promise.all(opened.map(({ context }) => context.close()));
    baseExpect(
      opened.flatMap(({ blocked }) => blocked),
      'external requests (tests never fetch external resources)',
    ).toEqual([]);
  },
});

export const expect = baseExpect.extend({
  /** Nothing is cut off and nothing sticks out, focus rings and closed tooltips included. */
  toFitTheLayout: async function (
    this: ExpectMatcherState,
    page: Page,
  ): Promise<MatcherReturnType> {
    const problems = await layoutProblems(page);
    return {
      pass: problems.length === 0,
      message: () =>
        `Expected the page ${
          this.isNot ? 'not ' : ''
        }to fit its layout at ${String(page.viewportSize()?.width)} px. Problems found:\n${problems.join('\n')}`,
    };
  },
  toBeAccessible: async function (
    this: ExpectMatcherState,
    page: Page,
  ): Promise<MatcherReturnType> {
    // axe measures contrast through opacity and target size through position, so a scan
    // during a fade or slide (a picker or tooltip opening) reports violations the settled
    // page does not have. Endless animations (the spinner) never finish and are skipped.
    await page.evaluate(async () => {
      const finite = document
        .getAnimations()
        .filter((animation) => animation.effect?.getComputedTiming().endTime !== Infinity);
      await Promise.allSettled(finite.map(async (animation) => animation.finished));
    });
    const accessibilityScanResults = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'])
      .analyze();
    const violations = accessibilityScanResults.violations.map((violation) => ({
      id: violation.id,
      impact: violation.impact,
      description: violation.description,
      nodes: violation.nodes.map((node) => ({
        target: node.target,
        html: node.html,
        xpath: node.xpath,
      })),
    }));

    return {
      pass: violations.length === 0,
      message: () =>
        `Expected page ${
          this.isNot ? 'not ' : ''
        }to be accessible. Accessibility violations found:\n${JSON.stringify(violations, null, 2)}`,
    };
  },
});
