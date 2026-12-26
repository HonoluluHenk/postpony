import type { Context } from 'hono';
import type { JSX } from 'hono/jsx/jsx-runtime';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import config from './config';
import type { AppVersion } from './lib/app-version';
import type { ClickTT } from './lib/click-tt-scraper';
import type { AppClock } from './lib/clock';
import { AppError, InternalError, StateError } from './lib/errors';
import { HxRequestHeader, type HxResponseHeader } from './lib/hx-headers';
import type { SessionStore } from './lib/session-store';
import {
  type AppLocale,
  defaultLocale,
  getTranslation,
  isLocale,
  type LanguageOption,
  languageOptions,
  LOCALE_KEY,
  type TranslateFn,
  type TranslationKeys,
} from './locales';

export interface ViewContext {
  t: TranslateFn;
  locale: AppLocale;
  isPartial: boolean;
  baseUrl: string;
  languageOptions: readonly LanguageOption[];
  /** The current year, for the footer. */
  year: number;
  /** The running build, for header and footer. */
  appVersion: AppVersion;
}

/** A parsed form body in which a field sent more than once is an array. */
export type FormBody = Readonly<Record<string, string | File | (string | File)[]>>;

export class App {
  readonly locale: AppLocale;

  readonly store: SessionStore;

  private constructor(
    readonly isPartial: boolean,
    private readonly c: Context,
    store: SessionStore,
    /** click-tt: one for the whole app, like the store (ADR-0036). */
    readonly clickTT: ClickTT,
    private readonly requestClock: AppClock,
    private readonly appVersion: AppVersion,
  ) {
    this.store = store;
    const locale: unknown = c.get(LOCALE_KEY);
    this.locale = isLocale(locale) ? locale : defaultLocale;
  }

  static create(
    c: Context,
    store: SessionStore,
    clickTT: ClickTT,
    clock: AppClock,
    appVersion: AppVersion,
  ): App {
    const partial = !!c.req.header(HxRequestHeader.Request);
    return new App(partial, c, store, clickTT, clock, appVersion);
  }

  /** This request's clock: every "now" and "today" a handler or view needs. */
  clock(): AppClock {
    return this.requestClock;
  }

  query(name: string): string | undefined {
    return this.c.req.query(name);
  }

  body(): Promise<Record<string, string | File>>;
  body(options: { all: true }): Promise<FormBody>;
  body(options?: { all?: boolean }): Promise<FormBody> {
    return this.c.req.parseBody(options);
  }

  header(name: string): string | undefined {
    return this.c.req.header(name);
  }

  /**
   * The URL the browser is on: HTMX forwards it as HX-Current-URL on partial
   * requests, otherwise it is the request URL itself. The edit rail reads its
   * sort from here so a mutation (posted without the query) keeps the order.
   */
  currentUrl(): string {
    return this.c.req.header(HxRequestHeader.CurrentUrl) ?? this.c.req.url;
  }

  html(
    content: string,
    init?: {
      status?: ContentfulStatusCode;
    },
  ): Response {
    return this.c.html(content, init);
  }

  redirect(location: string): Response {
    return this.c.redirect(location);
  }

  text(content: string, status?: ContentfulStatusCode): Response {
    return this.c.text(content, status);
  }

  setHeader(name: HxResponseHeader, value: string): void {
    this.c.header(name, value);
  }

  get view(): ViewContext {
    const url = new URL(this.c.req.url);
    const baseUrl = config.get('base-url') || `${url.protocol}//${url.host}`;

    return {
      t: (key: TranslationKeys, params?: Record<string, string>): string => this.t(key, params),
      locale: this.locale,
      isPartial: this.isPartial,
      baseUrl,
      languageOptions: languageOptions(),
      year: this.requestClock.today().year,
      appVersion: this.appVersion,
    };
  }

  t(key: TranslationKeys, params: Record<string, string> = {}): string {
    return getTranslation(this.locale, key, params);
  }

  render(component: JSX.Element): string {
    // Hono types JSX.Element as `HtmlEscapedString | Promise<…>`, but the synchronous
    // JSX node it actually returns renders its HTML in toString().
    // eslint-disable-next-line @typescript-eslint/no-base-to-string -- see above
    return component.toString();
  }

  requireParam(name: string): string;
  requireParam<P>(name: string, transform: (value: string) => P): P;
  requireParam<P>(name: string, transform?: (value: string) => P): P | string {
    const value = this.c.req.param(name);
    if (value === undefined) {
      this.failure(this.t('missing_param', { name }));
    }

    return transform ? transform(value) : value;
  }

  notFound(message: string = this.t('not_found')): never {
    throw new StateError(message, 404);
  }

  internal(message: string = this.t('internal_server_error')): never {
    throw new InternalError(message);
  }

  failure(message: string, status: ContentfulStatusCode = 400): never {
    throw new AppError(message, status);
  }
}
