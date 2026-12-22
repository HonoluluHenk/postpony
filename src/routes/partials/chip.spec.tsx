import { describe, expect, it } from 'vitest';
import { Chip } from './chip';

function render(props: Partial<Parameters<typeof Chip>[0]> = {}): string {
  const node: { toString(): string } = (
    <Chip id="occupancy-pd-1" label="1 clash" {...props}>
      <p>7:00 PM vs Port</p>
    </Chip>
  );
  return node.toString();
}

describe('Chip', () => {
  it('is a button that never submits and targets the popup by its id', () => {
    const html = render();

    expect(html).toMatch(
      /^<button type="button" id="occupancy-pd-1" class="chip" popovertarget="occupancy-pd-1-details">/,
    );
    expect(html).toContain(
      '<div id="occupancy-pd-1-details" class="chip-details" popover="auto"><p>7:00 PM vs Port</p></div>',
    );
  });

  it('names a repeated chip with its row, for assistive tech only', () => {
    expect(render({ rowLabel: 'Tu, Sep 1' })).toContain(
      '<span>1 clash</span><span class="visually-hidden"> · Tu, Sep 1</span>',
    );
    expect(render()).not.toContain('visually-hidden');
  });

  it('hides the chevron from assistive tech', () => {
    expect(render()).toContain('<i aria-hidden="true">expand_more</i></button>');
  });

  it.each([
    [undefined, 'class="chip"'],
    ['neutral', 'class="chip"'],
    ['clean', 'class="chip chip--clean"'],
    ['error', 'class="chip chip--error"'],
  ] as const)('draws the tone %s as %s', (tone, expected) => {
    expect(render(tone === undefined ? {} : { tone })).toContain(expected);
  });

  it('puts the title above the details as text, not as a heading', () => {
    expect(render({ title: 'Other matches' })).toContain(
      'popover="auto"><p class="chip-details-title">Other matches</p><p>7:00 PM vs Port</p></div>',
    );
  });
});
