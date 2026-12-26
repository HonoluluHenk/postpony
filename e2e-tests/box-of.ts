import type { Locator } from '@playwright/test';
import { expect } from './fixtures';

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** The element's bounding box; throws when it is not rendered. */
export async function boxOf(locator: Locator): Promise<Box> {
  const box = await locator.boundingBox();
  if (!box) {
    throw new Error(`no bounding box: ${locator.toString()}`);
  }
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
