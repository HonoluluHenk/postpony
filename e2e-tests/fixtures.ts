import AxeBuilder from '@axe-core/playwright';
import {
  expect as baseExpect,
  type ExpectMatcherState,
  type MatcherReturnType,
  type Page,
  test as base,
} from '@playwright/test';

/** Matches every URL outside `origin`. A regex, unlike a predicate, leaves app requests uninterrupted. */
function outside(origin: string): RegExp {
  return new RegExp(`^(?!${origin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/)`);
}

export const test = base.extend({
  // Tests never fetch external resources (CODING_STANDARDS.md, Testing): a request to any
  // host but the app's is aborted and fails the test, even if the page shrugs it off.
  context: async ({context, baseURL}, use) => {
    const blocked: string[] = [];
    await context.route(outside(new URL(baseURL ?? '').origin), (route) => {
      blocked.push(route.request().url());
      return route.abort('blockedbyclient');
    });
    await use(context);
    baseExpect(blocked, 'external requests (tests never fetch external resources)').toEqual([]);
  },
});

export const expect = baseExpect.extend({
  toBeAccessible: async function (this: ExpectMatcherState, page: Page): Promise<MatcherReturnType> {
    const accessibilityScanResults = await new AxeBuilder({page})
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'])
      .analyze();
    const violations = accessibilityScanResults.violations.map(violation => ({
      id: violation.id,
      impact: violation.impact,
      description: violation.description,
      nodes: violation.nodes.map(node => ({
        target: node.target,
        html: node.html,
        xpath: node.xpath,
      })),
    }));

    return {
      pass: violations.length === 0,
      message: () => `Expected page ${this.isNot
                                      ? 'not '
                                      : ''}to be accessible. Accessibility violations found:\n${JSON.stringify(violations, null, 2)}`,
    };
  },
});
