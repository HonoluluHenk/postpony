import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { page } from 'vitest/browser';
import beerCss from '../vendor/css/beer.min.css?raw';
import tokensCss from '../css/design-tokens.css?raw';
import styleCss from '../css/style.css?raw';
import scheduleCss from '../css/schedule.css?raw';

// WCAG 2.5.8 Target Size (Minimum): the click target is the whole wrapped
// label, so every radio/checkbox label must be at least 24x24 CSS px.
const MIN_TARGET_SIZE = 24;

// Mirror the real cascade (src/routes/layouts/main.tsx): BeerCSS is imported
// into `layer(vendor)`, then the design layer is declared and filled with the
// two project stylesheets. Replaying the layer order matters — an unlayered
// beer import would win over the design layer and shadow the computed rules
// this spec exists to check.
function injectAppStyles() {
  const style = document.createElement('style');
  style.textContent = [
    `@layer vendor {\n${beerCss}\n}`,
    '@layer design;',
    tokensCss,
    styleCss,
    scheduleCss,
  ].join('\n');
  document.head.append(style);
}

function render(markup) {
  document.body.innerHTML = markup;
}

function rects(selector) {
  return Array.from(document.querySelectorAll(selector), (el) => el.getBoundingClientRect());
}

// `.num` and the count labels share the tabular-numerals + end-alignment
// convention. `end` is a logical keyword; Chromium reports it as `right` in an
// LTR document, so accept either physical or logical spelling.
function expectTabularEnd(selector) {
  const cells = document.querySelectorAll(selector);
  expect(cells.length).toBeGreaterThan(0);
  for (const cell of cells) {
    const style = getComputedStyle(cell);
    expect(style.fontVariantNumeric).toContain('tabular-nums');
    expect(['right', 'end']).toContain(style.textAlign);
  }
}

// Vote page choices (src/routes/join/vote.tsx): `.vote-option > label.radio`.
const VOTE_RADIO_GROUP = `
  <fieldset class="field border radio-group vote-radio-group">
    <div class="vote-option"><label class="radio"><input type="radio" name="vote-vote-date-1" value="Yes" checked><span>Yes</span></label></div>
    <div class="vote-option"><label class="radio"><input type="radio" name="vote-vote-date-1" value="IfNecessary"><span>If necessary</span></label></div>
    <div class="vote-option"><label class="radio"><input type="radio" name="vote-vote-date-1" value="No"><span>No</span></label></div>
  </fieldset>`;

// Edit rail sort radios (src/routes/partials/sort-control.tsx), wrapped by their labels.
const SORT_CONTROL = `
  <div class="sort-control" role="radiogroup" aria-label="Sort by">
    <span class="sort-label">Sort by</span>
    <label class="sort-option"><input type="radio" name="sort" value="date" checked><span>Date</span></label>
    <label class="sort-option"><input type="radio" name="sort" value="availability"><span>Availability</span></label>
  </div>`;

// Opponent page toggles (src/routes/opponent/opponent.tsx `DateActions`).
const OPPONENT_TOGGLES = `
  <div class="date-actions">
    <label class="action action--votable action--opponent-votable"><input type="checkbox" checked>Votable</label>
    <label class="action action--votable action--accepted"><input type="checkbox">Accepted</label>
  </div>`;

// A chip and its popup (src/routes/partials/chip.tsx) at a place in the row.
function chip(id, justify) {
  return `
    <div style="display: flex; justify-content: ${justify}">
      <button type="button" id="${id}" class="chip chip--error" popovertarget="${id}-details"><span>1 clash</span><i aria-hidden="true">expand_more</i></button>
      <div id="${id}-details" class="chip-details" popover="auto">
        <p class="chip-details-title">Other home matches here around this time</p>
        <ul class="chip-details-list" role="list"><li>8:15 PM Ostermundigen vs Port</li></ul>
      </div>
    </div>`;
}

// Vote summary table (src/routes/partials/vote-tally.tsx) plus the dates-list
// tallies and voted count.
const TALLIES = `
  <table>
    <thead><tr><th scope="col">Proposed date &amp; time</th><th scope="col" class="num">Yes</th></tr></thead>
    <tbody><tr><td>Fr, 5. Sept. 20:00</td><td class="num">3</td></tr></tbody>
  </table>
  <div class="team-tallies"><span class="team-tally">Thun: 3 (2/1/0)</span></div>
  <span class="vote-dot-count">2/3 voted</span>`;

beforeAll(injectAppStyles);

describe('target size (WCAG 2.5.8)', () => {
  it('gives every vote radio label at least a 24x24 click target', () => {
    render(VOTE_RADIO_GROUP);

    const boxes = rects('.vote-radio-group label');
    expect(boxes).toHaveLength(3);
    for (const box of boxes) {
      expect(box.width).toBeGreaterThanOrEqual(MIN_TARGET_SIZE);
      expect(box.height).toBeGreaterThanOrEqual(MIN_TARGET_SIZE);
    }
  });

  it('gives the dates-list sort radios at least a 24x24 click target', () => {
    render(SORT_CONTROL);

    const boxes = rects('.sort-option');
    expect(boxes.length).toBeGreaterThan(0);
    for (const box of boxes) {
      expect(box.width).toBeGreaterThanOrEqual(MIN_TARGET_SIZE);
      expect(box.height).toBeGreaterThanOrEqual(MIN_TARGET_SIZE);
    }
  });

  it('gives the Opponent page toggles at least a 24x24 click target, checkbox and text side by side', () => {
    render(OPPONENT_TOGGLES);

    const labels = document.querySelectorAll('.action--votable');
    expect(labels).toHaveLength(2);
    for (const label of labels) {
      const box = label.getBoundingClientRect();
      expect(box.width).toBeGreaterThanOrEqual(MIN_TARGET_SIZE);
      expect(box.height).toBeGreaterThanOrEqual(MIN_TARGET_SIZE);

      const checkbox = label.querySelector('input').getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(label.lastChild);
      const text = range.getBoundingClientRect();
      expect(text.left - checkbox.right, 'gap between checkbox and text').toBeGreaterThan(0);
      expect(checkbox.top + checkbox.height / 2).toBeCloseTo(text.top + text.height / 2, 0);
    }
  });
});

describe('chip', () => {
  const { innerWidth, innerHeight } = window;
  afterEach(() => page.viewport(innerWidth, innerHeight));

  it('gives a chip at least a 24x24 click target', () => {
    render(chip('left', 'start'));

    const [box] = rects('button.chip');
    expect(box.width).toBeGreaterThanOrEqual(MIN_TARGET_SIZE);
    expect(box.height).toBeGreaterThanOrEqual(MIN_TARGET_SIZE);
  });

  it.each(['start', 'center', 'end'])(
    'opens the popup of a chip at the %s of the row under it, inside a 360 px viewport',
    async (justify) => {
      await page.viewport(360, 640);
      render(chip('edge', justify));
      const details = document.getElementById('edge-details');
      expect(getComputedStyle(details).display).toBe('none');

      document.getElementById('edge').click();

      const button = document.getElementById('edge').getBoundingClientRect();
      const popup = details.getBoundingClientRect();
      expect(popup.width).toBeGreaterThan(200);
      expect(popup.left).toBeGreaterThanOrEqual(0);
      expect(popup.right).toBeLessThanOrEqual(360);
      expect(popup.top).toBeGreaterThanOrEqual(button.bottom);
      expect(popup.top - button.bottom).toBeLessThan(16);
    },
  );

  it.each(['start', 'center', 'end'])(
    'opens the popup above a chip at the %s of the bottom row',
    async (justify) => {
      await page.viewport(360, 640);
      render(`<div style="block-size: 590px"></div>${chip('low', justify)}`);

      document.getElementById('low').click();

      const popup = document.getElementById('low-details').getBoundingClientRect();
      expect(popup.top).toBeGreaterThanOrEqual(0);
      expect(popup.bottom).toBeLessThanOrEqual(
        document.getElementById('low').getBoundingClientRect().top,
      );
      expect(popup.left).toBeGreaterThanOrEqual(0);
      expect(popup.right).toBeLessThanOrEqual(360);
    },
  );
});

describe('chip popup without room beside the chip', () => {
  const { innerWidth, innerHeight } = window;
  afterEach(() => page.viewport(innerWidth, innerHeight));

  it.each([
    ['a phone on its side', 844, 390, 170, 8],
    ['a list longer than the screen', 360, 640, 300, 60],
  ])('stays on screen: %s', async (_case, width, height, above, lines) => {
    await page.viewport(width, height);
    // A scrolled page: an unscrolled one shifts an overflowing popup back on screen.
    render(
      `<div style="block-size: ${1000 + above}px"></div>${chip('mid', 'start')}<div style="block-size: 2000px"></div>`,
    );
    window.scrollTo(0, 1000);
    const details = document.getElementById('mid-details');
    details.querySelector('ul').innerHTML = '<li>8:15 PM Ostermundigen vs Port</li>'.repeat(lines);

    document.getElementById('mid').click();

    const popup = details.getBoundingClientRect();
    expect(popup.top).toBeGreaterThanOrEqual(0);
    expect(popup.bottom).toBeLessThanOrEqual(height);
    expect(popup.left).toBeGreaterThanOrEqual(0);
    expect(popup.right).toBeLessThanOrEqual(width);
  });
});

describe('week heading with a venue', () => {
  it('ends the week range at the right edge and puts the venue on its own line', () => {
    render(`
      <div style="inline-size: 700px">
        <div class="week-head" id="week">
          <h3><span class="week-head-label"><span>Week 2</span></span><span class="week-range">Jan 11 – Jan 17</span></h3>
          <button type="button" class="chip"><span>(1) Halle</span><i aria-hidden="true">expand_more</i></button>
        </div>
      </div>`);

    const [week] = rects('#week');
    const [range] = rects('.week-range');
    const [venue] = rects('#week .chip');
    expect(range.right).toBeCloseTo(week.right, 0);
    expect(venue.left).toBeCloseTo(week.left, 0);
    expect(venue.top).toBeGreaterThanOrEqual(range.bottom);
  });
});

describe('numeric alignment', () => {
  it('sets vote tally cells to tabular, end-aligned numerals', () => {
    render(TALLIES);

    expectTabularEnd('.num');
  });

  it('sets the voted count to tabular, end-aligned numerals', () => {
    render(TALLIES);

    expectTabularEnd('.vote-dot-count');
  });

  it('sets team tallies to tabular numerals from the start edge, where a wrapped line begins', () => {
    render(TALLIES);

    const { fontVariantNumeric, textAlign } = getComputedStyle(
      document.querySelector('.team-tally'),
    );
    expect(fontVariantNumeric).toBe('tabular-nums');
    expect(textAlign).toBe('start');
  });
});
