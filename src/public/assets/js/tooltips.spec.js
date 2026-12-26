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
    // The label: the empty space beside the last option does not react to the pointer.
    const no = noTip.previousElementSibling;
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

  // What htmx does when the refresh button's response arrives: it swaps the whole
  // section and focuses the new element with the same id, between the two events.
  function swapRefreshCheck() {
    document.body.dispatchEvent(new CustomEvent('htmx:before:swap', { bubbles: true }));
    const swapped = renderRefreshCheck();
    swapped.button.focus();
    document.body.dispatchEvent(new CustomEvent('htmx:after:swap', { bubbles: true }));
    return swapped;
  }

  it('keeps the tooltip hidden on the re-rendered control until focus leaves and comes back', async () => {
    renderRefreshCheck();
    await userEvent.keyboard('{Tab}{Escape}');

    const { button, tip, elsewhere } = swapRefreshCheck();
    expect(document.activeElement).toBe(button);
    expect(isShown(tip)).toBe(false);

    elsewhere.focus();
    button.focus();
    expect(isShown(tip)).toBe(true);
  });

  it('shows the tooltip of a re-rendered control when nobody dismissed it', async () => {
    renderRefreshCheck();
    await userEvent.keyboard('{Tab}');

    expect(isShown(swapRefreshCheck().tip)).toBe(true);
  });

  it('forgets the dismissal when the swap leaves focus elsewhere', async () => {
    renderRefreshCheck();
    await userEvent.keyboard('{Tab}{Escape}');

    document.body.dispatchEvent(new CustomEvent('htmx:before:swap', { bubbles: true }));
    const { button, tip } = renderRefreshCheck();
    document.body.dispatchEvent(new CustomEvent('htmx:after:swap', { bubbles: true }));

    button.focus();
    expect(isShown(tip)).toBe(true);
  });

  it('ignores other keys', async () => {
    const { yes, yesTip } = render();
    yes.focus();

    await userEvent.keyboard('{Shift}');

    expect(isShown(yesTip)).toBe(true);
  });
});

// The refresh button of the captain pages, with a control in front of it as on a phone.
function renderRefreshCheck() {
  document.body.innerHTML = `
    <div style="padding: 10rem 1rem">
      <div class="refresh-check-tooltip">
        <button type="button" class="button border" aria-describedby="refresh-tip">Refresh schedule check</button>
        <span class="tooltip" role="tooltip" id="refresh-tip">Re-check your team's schedule on click-tt.ch. Last checked: Tu December 22 2:05 PM 2026.</span>
      </div>
    </div>
    <input id="elsewhere" aria-label="Elsewhere">`;
  return {
    button: document.querySelector('button'),
    tip: document.getElementById('refresh-tip'),
    elsewhere: document.getElementById('elsewhere'),
  };
}

describe('The refresh button tooltip', () => {
  beforeAll(() => {
    injectAppStyles();
  });

  afterEach(async () => {
    await userEvent.unhover(document.body);
    document.body.innerHTML = '';
  });

  it('shows on keyboard focus', async () => {
    const { button, tip } = renderRefreshCheck();
    await userEvent.keyboard('{Tab}');

    expect(document.activeElement).toBe(button);
    expect(isShown(tip)).toBe(true);
  });

  it('does not stay open over its neighbours once a click has focused the button', async () => {
    const { button, tip, elsewhere } = renderRefreshCheck();
    await userEvent.click(button);
    await userEvent.hover(elsewhere);

    expect(document.activeElement).toBe(button);
    expect(isShown(tip)).toBe(false);
  });

  it.each(['hover', 'keyboard'])(
    'starts at the left edge of the button row and above the button on %s',
    async (way) => {
      const { button, tip } = renderRefreshCheck();
      await (way === 'hover' ? userEvent.hover(button) : userEvent.keyboard('{Tab}'));

      expect(isShown(tip)).toBe(true);
      const tipBox = tip.getBoundingClientRect();
      // Not left of its wrapper: `.container` clips what reaches past the gutter.
      expect(tipBox.left).toBeCloseTo(tip.parentElement.getBoundingClientRect().left, 0);
      expect(tipBox.bottom).toBeLessThanOrEqual(button.getBoundingClientRect().top);
    },
  );
});
