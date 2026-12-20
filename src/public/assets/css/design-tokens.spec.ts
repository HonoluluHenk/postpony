import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {describe, expect, it} from 'vitest';

const read = (path: string): string => readFileSync(fileURLToPath(new URL(path, import.meta.url)), 'utf8');

const tokensCss = read('./design-tokens.css');
const scheduleCss = read('./schedule.css');

function rootDeclarations(): string {
  const match = /:root,\s*body\s*{([\s\S]*?)}/.exec(tokensCss);
  if (match === null) {
    throw new Error('design-tokens.css declares no :root, body block');
  }
  return match[1] ?? '';
}

describe('design tokens — app-wide type family and color-scheme', () => {
  it('leads the app-wide --font with the self-hosted Plex face and keeps the vendor stack as fallback', () => {
    // Whitespace-tolerant: the formatter wraps the long stack over several lines.
    expect(rootDeclarations()).toMatch(/--font:\s+'IBM Plex Sans', 'Inter'/);
    expect(rootDeclarations()).toMatch(/'Nimbus Sans',\s+'Noto Sans', 'Arial', sans-serif/);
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
    expect(scheduleCss)
      .toMatch(/\.organizer-page\s*\{[\s\S]*?\.date-cell,\s*\n\s*\.date-num\s*\{\s*font-family: var\(--font-condensed\);/);
  });
});
