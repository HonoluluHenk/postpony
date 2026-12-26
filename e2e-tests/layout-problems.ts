import type { Page } from '@playwright/test';

/**
 * Everything on the page that is cut off or sticks out, one line each, with the
 * element and the pixels. Two questions:
 *
 * 1. Does an element or a text reach outside the page column, outside its card
 *    (any box with a border on both sides), or past an edge that hides it?
 *    Closed tooltips count: they are laid out, only invisible.
 * 2. Does a control's focus ring reach past an ancestor that clips it or past an
 *    edge of the screen? Every control gets the focus once, "Skip to main
 *    content" included.
 *
 * Not looked at, because no user can see it in this state: what is not rendered
 * (closed disclosures and popups), closed dialogs (BeerCSS lays them out, shifted),
 * text that only a screen reader gets (clipped to nothing), and "Skip to main content" while it has no focus.
 * Allowed: content wider than its own scroll area, and text that ends in an ellipsis.
 * Blind spot: a pseudo-element's own size (only the ring of a radio is estimated).
 */
export async function layoutProblems(page: Page): Promise<readonly string[]> {
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  // Focus from a script shows the ring only while the keyboard was used last.
  await page.keyboard.press('Tab');
  return page.evaluate(() => {
    interface Edges {
      readonly left: number;
      readonly right: number;
      readonly top: number;
      readonly bottom: number;
    }
    interface Limit {
      readonly edges: Edges;
      readonly name: string;
      readonly sides: readonly (keyof Edges)[];
    }

    /** Sub-pixel layout is not a defect. */
    const TOLERANCE = 0.5;
    const HORIZONTAL = ['left', 'right'] as const;
    const VERTICAL = ['top', 'bottom'] as const;
    const problems: string[] = [];

    /** Ends running transitions, so every box is where it stays. The spinner never ends. */
    function settle(): void {
      for (const animation of document.getAnimations()) {
        if (animation.effect?.getComputedTiming().endTime !== Infinity) {
          animation.finish();
        }
      }
    }

    function nameOf(element: Element): string {
      const id = element.id === '' ? '' : `#${element.id}`;
      const classes = Array.from(element.classList, (name) => `.${name}`).join('');
      const text = (element.textContent || (element.getAttribute('aria-label') ?? ''))
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 40);
      return `${element.localName}${id}${classes} "${text}"`;
    }

    function px(value: string): number {
      return Number.parseFloat(value) || 0;
    }

    function paddingBox(element: Element): Edges {
      const box = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return {
        left: box.left + px(style.borderLeftWidth),
        right: box.right - px(style.borderRightWidth),
        top: box.top + px(style.borderTopWidth),
        bottom: box.bottom - px(style.borderBottomWidth),
      };
    }

    function contentColumn(container: Element): Edges {
      const box = paddingBox(container);
      const style = getComputedStyle(container);
      return {
        ...box,
        left: box.left + px(style.paddingLeft),
        right: box.right - px(style.paddingRight),
      };
    }

    const screen: Limit = {
      name: 'the screen',
      sides: HORIZONTAL,
      edges: { left: 0, right: document.documentElement.clientWidth, top: 0, bottom: 0 },
    };

    function scrolls(overflow: string): boolean {
      return overflow === 'auto' || overflow === 'scroll';
    }

    /** The sides on which `element` hides what its content reaches past. */
    function clippedSides(element: Element): readonly (keyof Edges)[] {
      const { overflowX, overflowY } = getComputedStyle(element);
      return [
        ...(overflowX === 'visible' ? [] : HORIZONTAL),
        ...(overflowY === 'visible' ? [] : VERTICAL),
      ];
    }

    function isCard(element: Element): boolean {
      const style = getComputedStyle(element);
      return px(style.borderLeftWidth) > 0 && px(style.borderRightWidth) > 0;
    }

    /** What the content of `parent` has to stay inside, from the nearest box to the page. */
    function contentLimits(parent: Element | null): readonly Limit[] {
      const limits: Limit[] = [];
      for (let box = parent; box !== null && box !== document.body; box = box.parentElement) {
        const style = getComputedStyle(box);
        if (box.matches('.container')) {
          limits.push({ name: 'the page column', sides: HORIZONTAL, edges: contentColumn(box) });
          return limits;
        }
        // A scroll area may hold more than it shows; so may a line that ends in "…".
        if (scrolls(style.overflowX) || style.textOverflow === 'ellipsis') {
          return limits;
        }
        const sides = isCard(box) ? HORIZONTAL : clippedSides(box);
        if (sides.length > 0) {
          limits.push({ name: nameOf(box), sides, edges: paddingBox(box) });
        }
        // Placed by the screen (an open popup, the message bar), not by the page.
        if (style.position === 'fixed') {
          break;
        }
      }
      return [...limits, screen];
    }

    /** By how much `box` reaches past `limit`, per side. */
    function excess(box: Edges, limit: Limit): readonly (readonly [keyof Edges, number])[] {
      return limit.sides
        .map((side) => {
          const outwards = side === 'left' || side === 'top' ? -1 : 1;
          return [side, outwards * (box[side] - limit.edges[side])] as const;
        })
        .filter(([, pixels]) => pixels > TOLERANCE);
    }

    /** The box an element takes when shown: a closed tooltip is drawn a bit smaller. */
    function shownBox(element: Element): Edges {
      const box = element.getBoundingClientRect();
      const { a, b } = new DOMMatrix(getComputedStyle(element).transform);
      const scale = Math.hypot(a, b);
      if (scale === 0 || Math.abs(scale - 1) < 0.001) {
        return box;
      }
      const grow = (box.width / scale - box.width) / 2;
      return { left: box.left - grow, right: box.right + grow, top: box.top, bottom: box.bottom };
    }

    function textBoxes(element: Element): readonly Edges[] {
      return Array.from(element.childNodes)
        .filter((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim() !== '')
        .map((node) => {
          const range = document.createRange();
          range.selectNodeContents(node);
          return range.getBoundingClientRect();
        });
    }

    /** Clipped to nothing, as `.visually-hidden` and the head of a stacked table are. */
    function isForScreenReadersOnly(element: Element): boolean {
      for (let box: Element | null = element; box !== null; box = box.parentElement) {
        // `getPropertyValue`: the deprecated property is what the stylesheets hide text with.
        if (getComputedStyle(box).getPropertyValue('clip') === 'rect(0px, 0px, 0px, 0px)') {
          return true;
        }
      }
      return false;
    }

    function isShown(element: Element): boolean {
      return (
        element.checkVisibility()
        && element.getClientRects().length > 0
        && element.closest('dialog:not([open]), .skip-link, option') === null
        && !isForScreenReadersOnly(element)
      );
    }

    /**
     * How much wider the shown placeholder of an empty field is than its room. The browser
     * does not count a placeholder as content, so it is measured on a canvas.
     */
    function hiddenPlaceholder(field: Element): number {
      const context = document.createElement('canvas').getContext('2d');
      if (!(field instanceof HTMLInputElement) || field.value !== '' || context === null) {
        return 0;
      }
      // Behind the label of a floating-label field the placeholder is transparent.
      if (getComputedStyle(field, '::placeholder').color === 'rgba(0, 0, 0, 0)') {
        return 0;
      }
      const style = getComputedStyle(field);
      // `style.font` is empty as soon as one font feature is set.
      context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      context.letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing;
      const room = field.clientWidth - px(style.paddingLeft) - px(style.paddingRight);
      return Math.ceil(context.measureText(field.placeholder).width - room);
    }

    /** A field paints its own text, which has no box: ask whether the field would scroll. */
    function checkFieldText(field: Element): void {
      const hidden = {
        width: Math.max(field.scrollWidth - field.clientWidth, hiddenPlaceholder(field)),
        height: field.scrollHeight - field.clientHeight,
      };
      if (getComputedStyle(field).textOverflow === 'ellipsis') {
        return;
      }
      for (const [direction, pixels] of Object.entries(hidden)) {
        if (pixels > 1) {
          problems.push(
            `the text of ${nameOf(field)} is cut by ${String(pixels)} px of its ${direction}`,
          );
        }
      }
    }

    function checkContent(): void {
      /** What is reported already, so that a wide table is one line and not one per cell. */
      const reported = new Map<string, readonly { element: Element; pixels: number }[]>();
      function report(element: Element, box: Edges, limits: readonly Limit[]): void {
        for (const limit of limits) {
          for (const [side, pixels] of excess(box, limit)) {
            const key = `${side} edge of ${limit.name}`;
            const earlier = reported.get(key) ?? [];
            if (earlier.some((e) => e.element.contains(element) && e.pixels >= pixels - 1)) {
              continue;
            }
            reported.set(key, [...earlier, { element, pixels }]);
            problems.push(`${nameOf(element)} reaches ${pixels.toFixed(1)} px past the ${key}`);
          }
        }
      }

      for (const element of document.body.querySelectorAll('*')) {
        if (!isShown(element)) {
          continue;
        }
        report(element, shownBox(element), contentLimits(element.parentElement));
        if (element.matches('.field > :is(select, input)')) {
          checkFieldText(element);
        }
        const texts = textBoxes(element);
        if (texts.length > 0) {
          // A line's box is taller than its letters: only its width says what is cut off.
          const limits = contentLimits(element).map((limit) => ({ ...limit, sides: HORIZONTAL }));
          texts.forEach((box) => {
            report(element, box, limits);
          });
        }
      }
    }

    interface Ring {
      readonly box: Edges;
      readonly width: number;
    }

    /** The width an outline takes outside its box; undefined without an outline. */
    function outlineReach(style: CSSStyleDeclaration): number | undefined {
      return style.outlineStyle === 'none'
        ? undefined
        : px(style.outlineWidth) + px(style.outlineOffset);
    }

    /** The focus ring of the focused `control`: its outline, or the one its look-alike draws. */
    function ringOf(control: Element): Ring | undefined {
      const own = outlineReach(getComputedStyle(control));
      const lookAlike = control.nextElementSibling;
      // BeerCSS hides the native radio and checkbox; the circle is `span::before`.
      if (control.matches(':is(.radio, .checkbox) > input') && lookAlike !== null) {
        const style = getComputedStyle(lookAlike, '::before');
        const reach = outlineReach(style);
        const span = lookAlike.getBoundingClientRect();
        return reach === undefined
          ? undefined
          : { width: reach, box: { ...edgesOf(span), right: span.left + px(style.width) } };
      }
      // A field's ring is its own border.
      const width = own ?? (control.matches('.field > *') ? 0 : undefined);
      return width === undefined ? undefined : { width, box: control.getBoundingClientRect() };
    }

    function edgesOf({ left, right, top, bottom }: DOMRect): Edges {
      return { left, right, top, bottom };
    }

    function ringLimits(control: Element): readonly Limit[] {
      const page = document.documentElement;
      const limits: Limit[] = [
        {
          name: 'the screen',
          sides: [...HORIZONTAL, ...VERTICAL],
          edges: {
            left: 0,
            right: page.clientWidth,
            top: -window.scrollY,
            bottom: page.scrollHeight - window.scrollY,
          },
        },
      ];
      for (
        let box = control.parentElement;
        box !== null && box !== document.body;
        box = box.parentElement
      ) {
        const sides = clippedSides(box);
        if (sides.length > 0) {
          limits.push({ name: nameOf(box), sides, edges: paddingBox(box) });
        }
      }
      return limits;
    }

    function checkFocusRings(): void {
      const controls = document.querySelectorAll<HTMLElement>(
        ':is(a[href], button, input, select, textarea, summary, [tabindex="0"]):not(:disabled, [type="hidden"])',
      );
      for (const control of controls) {
        if (!control.checkVisibility() || control.closest('dialog:not([open])') !== null) {
          continue;
        }
        control.focus({ preventScroll: true });
        settle();
        const ring = control.matches(':focus-visible') ? ringOf(control) : undefined;
        if (ring === undefined) {
          problems.push(`${nameOf(control)} shows no focus ring`);
          continue;
        }
        const { box, width } = ring;
        const painted = {
          left: box.left - width,
          right: box.right + width,
          top: box.top - width,
          bottom: box.bottom + width,
        };
        for (const limit of ringLimits(control)) {
          for (const [side, pixels] of excess(painted, limit)) {
            problems.push(
              `the focus ring of ${nameOf(control)} is cut by ${pixels.toFixed(1)} px at the ${side} edge of ${limit.name}`,
            );
          }
        }
      }
      if (document.activeElement instanceof HTMLElement) {
        document.activeElement.blur();
      }
      settle();
    }

    settle();
    checkContent();
    checkFocusRings();
    return problems;
  });
}
