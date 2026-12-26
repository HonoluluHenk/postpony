import type { Page } from '@playwright/test';

/** Doubles the text size, as a browser's font size setting does: `rem` follows the root. */
export async function enlargeText(page: Page): Promise<void> {
  await page.evaluate(() => {
    document.documentElement.style.fontSize = '200%';
  });
}
