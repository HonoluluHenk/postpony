import AxeBuilder from '@axe-core/playwright';
import {
  expect as baseExpect,
  type ExpectMatcherState,
  type MatcherReturnType,
  type Page,
  test as base,
} from '@playwright/test';

export const test = base;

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
