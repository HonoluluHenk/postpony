import { setTimeout } from 'node:timers/promises';
import type { Locator } from '@playwright/test';
import { expect } from './fixtures';

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

async function currentBox(locator: Locator): Promise<Box> {
  const box = await locator.boundingBox();
  if (!box) {
    throw new Error(`no bounding box: ${locator.toString()}`);
  }
  return box;
}

/**
 * The element's bounding box once it stands still: styles and fonts that load late move it.
 * Throws when it is not rendered.
 */
export async function boxOf(locator: Locator): Promise<Box> {
  const page = locator.page();
  await page.waitForLoadState('load');
  let box = await currentBox(locator);
  // Readings from outside the page, no `requestAnimationFrame`: without JavaScript, Firefox and
  // WebKit never call it.
  await expect(async () => {
    const previous = box;
    await setTimeout(50);
    box = await currentBox(locator);
    expect(await page.evaluate(() => document.fonts.status)).toBe('loaded');
    expect(box, `${locator.toString()} still moves`).toEqual(previous);
  }).toPass({ timeout: 5000 });
  return box;
}

export function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

/** Waits until the elements are apart: a bar moves a frame after the focus or the scroll. */
export async function expectNoOverlap(first: Locator, second: Locator): Promise<void> {
  await expect(async () => {
    const [a, b] = [await boxOf(first), await boxOf(second)];
    expect(overlaps(a, b), JSON.stringify({ a, b })).toBe(false);
  }).toPass({ timeout: 5000 });
}
