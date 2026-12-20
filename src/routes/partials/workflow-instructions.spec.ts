import { describe, expect, test } from 'vitest';
import { renderToString } from 'hono/jsx/dom/server';
import { getTranslation, type TranslationKeys } from '../../locales';
import { WorkflowInstructions } from './workflow-instructions';

const t = (key: TranslationKeys, params?: Record<string, string>): string => getTranslation('en-US', key, params);

const base = {
  id: 'organizer-workflow',
  storageKey: 'test-key',
  open: true,
  heading: t('workflow_heading'),
  steps: [t('workflow_organizer_step1')],
  confirmedNote: t('workflow_opponent_confirmed'),
};

describe('WorkflowInstructions', () => {
  test('renders the step list and the strong tip while voting is open', () => {
    const html = renderToString(WorkflowInstructions({
      ...base,
      tip: t('workflow_sort_tip', {playerRange: '2 players'}),
      confirmed: false,
    }));

    expect(html)
      .toContain('<li>');
    expect(html)
      .toContain('<strong>Tip:</strong>');
    expect(html)
      .not
      .toContain(t('workflow_opponent_confirmed'));
  });

  test('omits an absent tip and swaps in-band without isOob', () => {
    const html = renderToString(WorkflowInstructions({
      ...base,
      confirmed: false,
    }));

    expect(html)
      .not
      .toContain('<strong>');
    expect(html)
      .not
      .toContain('hx-swap-oob');
  });

  test('condenses to the confirmed note and ships hx-swap-oob when OOB', () => {
    const html = renderToString(WorkflowInstructions({
      ...base,
      confirmed: true,
      isOob: true,
    }));

    expect(html)
      .not
      .toContain('<li>');
    expect(html)
      .toContain('Voting and the roster are closed.');
    expect(html)
      .toContain('hx-swap-oob="true"');
  });

  test('keeps the steps when confirmed without a note, and renders the closed default', () => {
    const html = renderToString(WorkflowInstructions({
      ...base,
      confirmedNote: undefined,
      confirmed: true,
      open: false,
    }));

    expect(html)
      .toContain('<li>');
    expect(html)
      .toMatch(/<details id="organizer-workflow" class="side-block workflow-instructions" data-persist-details="test-key">/);
  });
});
