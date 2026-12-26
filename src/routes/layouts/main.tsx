import type { Child } from 'hono/jsx';
import type { JSX } from 'hono/jsx/jsx-runtime';
import { raw } from 'hono/utils/html';
import type { HtmxConfig } from 'htmx.org';
import type { ViewContext } from '../../app';
import { HxRequestHeader } from '../../lib/hx-headers';
import {
  ErrorContainer,
  ErrorContainerPartial,
  NoAnswerTemplates,
} from '../partials/error-container';
import { HxPartial } from '../partials/hx-partial';

/** Passed as `headingTitle` by a page that renders its own `h1` in the content (the edit page). */
export const HEADING_IN_CONTENT = Symbol('heading-in-content');

/**
 * Read by htmx when its script runs, so it stands before the script in the head.
 * `reload`: Back and Forward load the page from the server. htmx's default would
 * fetch the page and swap the whole body, which BeerCSS and the date pickers would
 * have to survive (not tested).
 */
const HTMX_CONFIG = {
  defaultSwap: 'outerHTML',
  history: 'reload',
} as const satisfies Partial<HtmxConfig>;

/**
 * Back and Forward while the page still loads. htmx listens for these steps only from
 * `DOMContentLoaded` on; before that, a step between two of its entries changed the
 * address and left the old page. Inline and in the head, so no download delays it.
 */
// ponytail: covers a gap in htmx 4.0.2; delete it once htmx listens from its start.
const RELOAD_ON_EARLY_HISTORY_STEP = `<script>
    {
      const reload = (event) => { if (event.state?.htmx) location.reload(); };
      addEventListener('popstate', reload);
      document.addEventListener('DOMContentLoaded', () => removeEventListener('popstate', reload));
    }
  </script>`;

export interface LayoutProps extends ViewContext {
  title: string;
  headingTitle?: Child | typeof HEADING_IN_CONTENT;
  globalError?: string | undefined;
  children?: Child;
}

export function Layout(props: LayoutProps): JSX.Element {
  return (
    <>
      {raw('<!DOCTYPE html>')}
      <html lang={props.locale}>
        <head>
          <meta charset="UTF-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1.0" />
          {/* The theme-color hex lives once, in the design-token file
         (--theme-color -> --surface); ui.js copies it into this meta. */}
          <meta name="theme-color" />
          <title>{props.title}</title>
          <link rel="icon" type="image/svg+xml" href="/assets/logos/favicon.svg" />
          <meta name="htmx-config" content={JSON.stringify(HTMX_CONFIG)} />
          {raw(RELOAD_ON_EARLY_HISTORY_STEP)}
          <script src="/assets/vendor/js/htmx.min.js"></script>
          {raw(`<style>
    @import url('/assets/vendor/css/beer.min.css') layer(vendor);
    @import url('/assets/vendor/css/air-datepicker.css') layer(vendor);
    @layer design;
  </style>`)}
          <script type="module" src="/assets/vendor/js/beer.min.js"></script>
          <script src="/assets/vendor/js/air-datepicker.min.js"></script>
          <script src="/assets/vendor/js/air-datepicker-locales.js"></script>
          {/* The imports of main.js: loaded beside it, not one round trip after it. */}
          <link rel="modulepreload" href="/assets/js/ui.js" />
          <link rel="modulepreload" href="/assets/js/spinner-module.js" />
          <script type="module" src="/assets/js/main.js"></script>
          <link rel="stylesheet" href="/assets/css/design-tokens.css" />
          <link rel="stylesheet" href="/assets/css/style.css" />
          <link rel="stylesheet" href="/assets/css/schedule.css" />
        </head>
        {/* On the body: htmx sends from there when a request has no element of its own. */}
        <body
          class="light"
          hx-headers:inherited={JSON.stringify({ [HxRequestHeader.Build]: props.appVersion.build })}
        >
          <a href="#main-content" class="skip-link">
            {props.t('skip_to_main')}
          </a>
          {/* Boosted links default to replacing the whole <body>; the server answers
       them with the partial's <main>, which replaces the old one. */}
          <div
            class="container"
            hx-boost:inherited="true"
            hx-target:inherited="#main-content"
            hx-swap:inherited="outerHTML"
          >
            <header class="site-header">
              <div class="site-header__inner">
                <div class="site-header__brand">
                  <a href="/" class="site-header__logo" aria-label={props.t('logo_home_label')}>
                    {/* Lazy: WebKit draws nothing of the page while it waits for an eager image. */}
                    <img
                      src="/assets/logos/wordmark.svg"
                      alt="PostPony"
                      height="40"
                      width="155"
                      loading="lazy"
                    />
                  </a>
                  <span class="site-header__version">{props.appVersion.label}</span>
                </div>
                <SiteTitle headingTitle={props.headingTitle ?? props.title} />
                <nav class="site-header__lang" aria-label={props.t('language_selection')}>
                  <form class="no-margin">
                    <label class="visually-hidden" for="language-select">
                      {props.t('language_selection')}
                    </label>
                    <select
                      id="language-select"
                      aria-label={props.t('language_selection')}
                      onchange="localStorage.setItem('lang',this.value);const p=new URLSearchParams(window.location.search);p.set('lang',this.value);window.location.search=p.toString()"
                    >
                      {props.languageOptions.map((option) => (
                        <option value={option.code} selected={props.locale === option.code}>
                          {option.flag} {option.label}
                        </option>
                      ))}
                    </select>
                  </form>
                </nav>
              </div>
            </header>
            <ErrorContainer globalError={props.globalError} partOfPage />
            <main id="main-content" class="responsive">
              <article>{props.children}</article>
            </main>
            <footer>
              <p>
                &copy; {props.year} PostPony{' '}
                {/* Page addresses hold passwords: GitHub gets no referrer. */}
                <a
                  href={props.appVersion.url}
                  aria-label={props.t('version_link_label', { version: props.appVersion.label })}
                  hx-boost="false"
                  rel="noreferrer"
                >
                  {props.appVersion.label}
                </a>
              </p>
            </footer>
          </div>
          <NoAnswerTemplates t={props.t} />
          <div
            id="global-spinner"
            class="global-spinner"
            role="status"
            aria-live="polite"
            aria-hidden="true"
          >
            <div class="global-spinner__card">
              <div class="global-spinner__circle" aria-hidden="true"></div>
              <span class="global-spinner__label">{props.t('loading')}</span>
            </div>
          </div>
        </body>
      </html>
    </>
  );
}

/**
 * The header's page title. A page that renders its own `h1` in the content
 * leaves an empty slot with the same id, so a partial can replace the
 * title in either direction.
 */
export function SiteTitle(props: { headingTitle: Child | typeof HEADING_IN_CONTENT }): JSX.Element {
  // The accessible name is the visible text itself (no aria-label override):
  // the heading may render Intl reading-format dates.
  return props.headingTitle === HEADING_IN_CONTENT ? (
    <span id="site-title" hidden />
  ) : (
    <h1 id="site-title" class="site-header__title">
      {props.headingTitle}
    </h1>
  );
}

export interface PartialLayoutProps {
  title: string;
  headingTitle: Child | typeof HEADING_IN_CONTENT;
  children?: Child;
  globalError?: string | undefined;
}

/**
 * The fragment for an HTMX request that replaces `<main>` (boosted navigation).
 * It re-sends the header title and the document title, because the swap does
 * not reach them otherwise.
 */
export function PartialLayout(props: PartialLayoutProps): JSX.Element {
  return (
    <>
      <title>{props.title}</title>
      <HxPartial target="site-title">
        <SiteTitle headingTitle={props.headingTitle} />
      </HxPartial>
      <ErrorContainerPartial globalError={props.globalError} partOfPage />
      <main id="main-content" class="responsive">
        <article>{props.children}</article>
      </main>
    </>
  );
}

export function pageLayout(
  view: ViewContext,
  content: Child,
  title?: string,
  globalError?: string,
  headingTitle?: LayoutProps['headingTitle'],
): JSX.Element {
  const documentTitle = title ?? view.t('app_title');
  if (view.isPartial) {
    return (
      <PartialLayout
        title={documentTitle}
        headingTitle={headingTitle ?? documentTitle}
        globalError={globalError}
      >
        {content}
      </PartialLayout>
    );
  }

  return (
    <Layout {...view} title={documentTitle} headingTitle={headingTitle} globalError={globalError}>
      {content}
    </Layout>
  );
}
