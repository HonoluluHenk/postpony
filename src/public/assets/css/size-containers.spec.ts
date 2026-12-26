import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const cssDir = fileURLToPath(new URL('./', import.meta.url));

/** `<file>: <declaration>` for every declaration that can make an element a size container. */
function sizeContainers(): string[] {
  return readdirSync(cssDir)
    .filter((name) => name.endsWith('.css'))
    .flatMap((name) => {
      const css = readFileSync(`${cssDir}${name}`, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
      return [...css.matchAll(/(?<![\w-])container(?:-type)?\s*:[^;}]*/g)].map(
        ([declaration]) => `${name}: ${declaration.trim()}`,
      );
    });
}

describe('size containers', () => {
  // CI runs Chromium only, so no e2e test sees this.
  it('are not used: WebKit jumps to the top when htmx swaps content inside one', () => {
    expect(sizeContainers(), 'use a media query (docs/arc42/11-risks.md)').toEqual([]);
  });
});
