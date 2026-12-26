import type { Page } from '@playwright/test';

/**
 * The only screen sizes the tests, the default viewport and `scripts/screenshot.mjs` use
 * (lint rejects others). Why these four: *Screen widths* in docs/ux-guidelines.md. A new
 * width needs a purpose there.
 */
export const viewports = {
  /** Does it break? The smallest supported width; German and English. */
  phoneSmall: { width: 320, height: 740 },
  /** Does it look right, and does it work on a phone? Screenshots and behaviour. */
  phone: { width: 390, height: 844 },
  /** Does it break? The tablet layout at its tightest; German. */
  tablet: { width: 640, height: 960 },
  /** Both questions. A wider screen gets the same content column. */
  desktop: { width: 1280, height: 720 },
} as const;

export type ViewportName = keyof typeof viewports;

/** The only way to resize a page. `height`: for a test that needs a low window. */
export async function setViewport(
  page: Page,
  name: ViewportName,
  { height = viewports[name].height }: { readonly height?: number } = {},
): Promise<void> {
  await page.setViewportSize({ width: viewports[name].width, height });
}
