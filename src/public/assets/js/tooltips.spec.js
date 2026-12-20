import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import beerCss from '../vendor/css/beer.min.css?raw';
import tokensCss from '../css/design-tokens.css?raw';
import styleCss from '../css/style.css?raw';
import scheduleCss from '../css/schedule.css?raw';
import { initTooltipDismiss } from './ui.js';

// The real cascade (see target-size.spec.js), minus transitions: beer fades a
// tooltip out, and `visibility` only flips once the fade ends.
function injectAppStyles() {
  const style = document.createElement('style');
  style.textContent = [
    `@layer vendor {\n${beerCss}\n}`,
    '@layer design;',
    tokensCss,
    styleCss,
    scheduleCss,
    '* { transition: none !important; }',
  ].join('\n');
  document.head.append(style);
}

// Two vote options as src/routes/join/vote.tsx renders them, plus a plain field to move to.
function render() {
  document.body.innerHTML = `
    <fieldset class="field border radio-group vote-radio-group">
      <legend>Sat 6 Feb</legend>
      <div class="vote-option">
        <label class="radio"><input type="radio" name="vote-d1" value="Yes" aria-describedby="yes-tip"><span>Yes</span></label>
        <span class="tooltip" role="tooltip" id="yes-tip">I can play</span>
      </div>
      <div class="vote-option">
        <label class="radio"><input type="radio" name="vote-d1" value="No" aria-describedby="no-tip"><span>No</span></label>
        <span class="tooltip" role="tooltip" id="no-tip">I can't play</span>
      </div>
    </fieldset>
    <input id="elsewhere" aria-label="Elsewhere">`;
  return {
    yes: document.querySelector('input[value="Yes"]'),
    yesTip: document.getElementById('yes-tip'),
    noTip: document.getElementById('no-tip'),
    elsewhere: document.getElementById('elsewhere'),
  };
}

function isShown(tooltip) {
  return getComputedStyle(tooltip).visibility === 'visible';
}

describe('Escape dismisses a tooltip', () => {
  beforeAll(() => {
    injectAppStyles();
    // Delegated on document: one registration covers every test.
    initTooltipDismiss();
  });

  afterEach(async () => {
    await userEvent.unhover(document.body);
    document.body.innerHTML = '';
  });

  it("hides the focused option's tooltip and leaves focus on the option", async () => {
    const { yes, yesTip } = render();
    yes.focus();
    expect(isShown(yesTip)).toBe(true);

    await userEvent.keyboard('{Escape}');

    expect(isShown(yesTip)).toBe(false);
    expect(document.activeElement).toBe(yes);
  });

  it('shows the tooltip again once focus leaves the option and comes back', async () => {
    const { yes, yesTip, elsewhere } = render();
    yes.focus();
    await userEvent.keyboard('{Escape}');

    elsewhere.focus();
    yes.focus();

    expect(isShown(yesTip)).toBe(true);
  });

  it("hides the hovered option's tooltip until the pointer leaves and comes back", async () => {
    const { noTip, elsewhere } = render();
    const no = noTip.parentElement;
    await userEvent.hover(no);
    expect(isShown(noTip)).toBe(true);

    await userEvent.keyboard('{Escape}');
    expect(isShown(noTip)).toBe(false);

    await userEvent.hover(elsewhere);
    await userEvent.hover(no);
    expect(isShown(noTip)).toBe(true);
  });

  it("keeps a focused option's tooltip hidden when only the pointer leaves", async () => {
    const { yes, yesTip, elsewhere } = render();
    await userEvent.hover(yesTip.parentElement);
    yes.focus();

    await userEvent.keyboard('{Escape}');
    await userEvent.hover(elsewhere);

    expect(isShown(yesTip)).toBe(false);
  });

  it("keeps a hovered option's tooltip hidden when only focus leaves", async () => {
    const { yes, yesTip, elsewhere } = render();
    await userEvent.hover(yesTip.parentElement);
    yes.focus();

    await userEvent.keyboard('{Escape}');
    elsewhere.focus();

    expect(isShown(yesTip)).toBe(false);
  });

  it('ignores other keys', async () => {
    const { yes, yesTip } = render();
    yes.focus();

    await userEvent.keyboard('{Shift}');

    expect(isShown(yesTip)).toBe(true);
  });
});
