import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { appVersion } from '../../lib/app-version';
import { getTranslation, languageOptions } from '../../locales';
import { HEADING_IN_CONTENT, Layout, type LayoutProps, pageLayout } from './main';

const t = (key: any, params?: any): string => getTranslation('en-US', key, params);

function baseProps(): LayoutProps {
  return {
    title: 'PostPony',
    t,
    locale: 'en-US',
    baseUrl: 'https://game-scheduler.localhost:3000',
    isPartial: false,
    languageOptions: languageOptions(),
    year: 2026,
    appVersion: appVersion({ version: '1.1.0' }),
  };
}

function renderToString(node: unknown): string {
  if (node === null || node === undefined) {
    return '';
  }
  return (
    node as {
      toString(): string;
    }
  ).toString();
}

describe('Layout page shell', () => {
  it('renders the theme-color meta without a hardcoded hex (sourced from the design token at runtime)', () => {
    const html = renderToString(Layout(baseProps()));

    expect(html).toContain('<meta name="theme-color"/>');
    expect(html).not.toContain('#fdf8fd');
  });

  it('sizes the logo image from the SVG aspect ratio at height 40', () => {
    const html = renderToString(Layout(baseProps()));

    expect(html).toContain('height="40" width="155"');
  });

  it('preloads exactly the modules main.js imports', () => {
    const mainJs = readFileSync(new URL('../../public/assets/js/main.js', import.meta.url), 'utf8');
    const imported = [...mainJs.matchAll(/from '\.\/([^']+)'/g)].map(([, file]) => file);

    const html = renderToString(Layout(baseProps()));
    const preloaded = [
      ...html.matchAll(/<link rel="modulepreload" href="\/assets\/js\/([^"]+)"/g),
    ].map(([, file]) => file);

    expect(preloaded.sort()).toEqual(imported.sort());
    expect(imported).not.toEqual([]);
  });

  it('configures htmx before its script runs', () => {
    const html = renderToString(Layout(baseProps()));

    const [, config, afterConfig] =
      /<meta name="htmx-config" content="([^"]*)"\/>(.*)/s.exec(html) ?? [];
    expect(JSON.parse((config ?? '').replaceAll('&quot;', '"'))).toEqual({
      defaultSwap: 'outerHTML',
      history: 'reload',
    });
    expect(afterConfig).toContain('htmx.min.js');
  });

  it.each([
    [
      'en-US',
      'change-not-saved',
      'Your change was not saved. Check your connection and try again.',
    ],
    [
      'de-CH',
      'change-not-saved',
      'Deine Änderung wurde nicht gespeichert. Prüfe deine Verbindung und versuche es nochmals.',
    ],
    [
      'en-US',
      'page-not-loaded',
      'The page could not be loaded. Check your connection and try again.',
    ],
    [
      'de-CH',
      'page-not-loaded',
      'Die Seite konnte nicht geladen werden. Prüfe deine Verbindung und versuche es nochmals.',
    ],
  ] as const)(
    'carries the message for a request without an answer (%s, %s)',
    (locale, id, message) => {
      const html = renderToString(
        Layout({ ...baseProps(), locale, t: (key, params) => getTranslation(locale, key, params) }),
      );

      expect(html).toContain('<div id="error-container"></div>');
      expect(html).toContain(
        `<template id="${id}"><div class="error padding white-text" role="alert"><p>${message}</p></div></template>`,
      );
    },
  );

  it('shows the given year in the footer', () => {
    const html = renderToString(Layout({ ...baseProps(), year: 2031 }));

    expect(html).toContain('\u00a9 2031 PostPony');
  });

  it('has every htmx request name the build of the page', () => {
    const { appVersion: version } = baseProps();

    expect(renderToString(Layout(baseProps()))).toContain(
      `hx-headers:inherited="{&quot;PostPony-Build&quot;:&quot;${version.build}&quot;}"`,
    );
  });

  it.each([
    ['en-US', 'v1.1.0-dev (878b182) on GitHub'],
    ['de-CH', 'v1.1.0-dev (878b182) auf GitHub'],
  ] as const)(
    'shows the version as text in the header and as a link in the footer (%s)',
    (locale, linkName) => {
      const html = renderToString(
        Layout({
          ...baseProps(),
          locale,
          t: (key, params) => getTranslation(locale, key, params),
          appVersion: {
            label: 'v1.1.0-dev (878b182)',
            url: 'https://github.com/o/r/commit/878b182',
            build: '878b182',
          },
        }),
      );

      const header = /<header.*<\/header>/s.exec(html)?.[0];
      expect(header).toContain('>v1.1.0-dev (878b182)</span>');
      expect(header).not.toContain('github.com');
      // No boost: the link leaves the site. No referrer: page addresses hold passwords.
      expect(/<footer.*<\/footer>/s.exec(html)?.[0]).toContain(
        `<a href="https://github.com/o/r/commit/878b182" aria-label="${linkName}" hx-boost="false" rel="noreferrer">v1.1.0-dev (878b182)</a>`,
      );
    },
  );
});

describe('pageLayout', () => {
  it('falls back to the translated app title when no title is given', () => {
    const html = renderToString(pageLayout(baseProps(), <p>content</p>));

    expect(html).toContain('<title>PostPony</title>');
    expect(html).toContain('<p>content</p>');
    expect(html).not.toContain('<hx-partial');
  });

  it('renders a bare fragment without the document shell for partial views', () => {
    const html = renderToString(pageLayout({ ...baseProps(), isPartial: true }, <p>content</p>));

    expect(html).toContain('<main id="main-content" class="responsive">');
    expect(html).toContain('<article>');
    expect(html).toContain('<p>content</p>');
    expect(html).not.toContain('<!DOCTYPE html>');
  });
});

describe('pageLayout title on partial renders', () => {
  it("sends the page title as a partial, so a boosted swap replaces the previous page's header h1", () => {
    const html = renderToString(
      pageLayout({ ...baseProps(), isPartial: true }, <p>content</p>, 'Choose your group'),
    );

    expect(html).toContain(
      '<hx-partial hx-target="#site-title"><h1 id="site-title" class="site-header__title">Choose your group</h1></hx-partial>',
    );
    expect(html).toContain('<title>Choose your group</title>');
  });

  it('sends an empty title slot for a page whose h1 lives in the content', () => {
    const html = renderToString(
      pageLayout(
        { ...baseProps(), isPartial: true },
        <h1>Thun vs Bern</h1>,
        'Edit',
        undefined,
        HEADING_IN_CONTENT,
      ),
    );

    expect(html).toContain(
      '<hx-partial hx-target="#site-title"><span id="site-title" hidden=""></span></hx-partial>',
    );
    expect(html).not.toContain('site-header__title');
  });

  it('names the logo link in the page language', () => {
    const html = renderToString(
      Layout({
        ...baseProps(),
        locale: 'de-CH',
        t: (key: any, params?: any): string => getTranslation('de-CH', key, params),
      }),
    );

    expect(html).toContain('aria-label="PostPony Startseite"');
  });
});
