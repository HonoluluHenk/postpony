import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {describe, expect, it} from 'vitest';

const read = (path: string): string => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');

const tokensCss = read('./design-tokens.css');
const scheduleCss = read('./schedule.css');

// Collapses every whitespace run to one space, so a formatter rewrap can't break a check.
function collapse(css: string): string {
  return css.replace(/\s+/g, ' ');
}

function rootDeclarations(): string {
  const match = /:root,\s*body\s*{([\s\S]*?)}/.exec(tokensCss);
  if (match === null) {
    throw new Error('design-tokens.css declares no :root, body block');
  }
  return collapse(match[1] ?? '');
}

describe('design tokens — app-wide type family and color-scheme', () => {
  it('leads the app-wide --font with the self-hosted Plex face and keeps the vendor stack as fallback', () => {
    expect(rootDeclarations()).toContain("--font: 'IBM Plex Sans', 'Inter',");
    expect(rootDeclarations()).toContain("'Nimbus Sans', 'Noto Sans', 'Arial', sans-serif;");
  });

  it('reuses the single family token for --font-sans', () => {
    expect(rootDeclarations())
      .toContain('--font-sans: var(--font);');
  });

  it('declares color-scheme: light on :root', () => {
    expect(rootDeclarations())
      .toContain('color-scheme: light;');
  });

  it('sources the theme-color token from the surface token', () => {
    expect(rootDeclarations())
      .toContain('--theme-color: var(--surface);');
  });

  it('re-points the framework colour roles to the neutral ramp with indigo as the only accent', () => {
    expect(rootDeclarations())
      .toContain('--primary: #1a237e;');
    expect(rootDeclarations())
      .toContain('--surface: #f5f7fa;');
    expect(rootDeclarations())
      .toContain('--secondary: #4b5565;');
  });

  it('declares no pill radius', () => {
    expect(tokensCss + scheduleCss)
      .not
      .toMatch(/999px|radius-pill/);
  });

  it('keeps the condensed face scoped to the edit date cells only', () => {
    const [, organizerPage = ''] = collapse(scheduleCss).split('.organizer-page {');
    expect(organizerPage).toContain('.date-cell, .date-num { font-family: var(--font-condensed);');
  });
});
