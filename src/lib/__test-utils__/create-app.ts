import type { Context } from 'hono';
import { App } from '../../app';
import { type AppLocale, LOCALE_KEY } from '../../locales';
import { appVersion } from '../app-version';
import type { ClickTT } from '../click-tt-scraper';
import { type AppClock, serverClock } from '../clock';
import { type SessionStore, SqliteSessionStore } from '../session-store';
import { fakeClickTT } from './click-tt';

export interface MockOptions {
  params?: Record<string, string>;
  queries?: Record<string, string> | undefined;
  headers?: Record<string, string>;
  body?: Record<string, unknown> | undefined;
  locale?: AppLocale;
  url?: string;
  store?: SessionStore;
  /** click-tt; defaults to a fake without answers, so an unexpected call fails. */
  clickTT?: ClickTT;
  /** The request clock; defaults to the server clock. */
  clock?: AppClock;
}

const DEFAULT_URL = 'https://game-scheduler.localhost:3000/';

/**
 * The one context fake every route spec builds its `App` over. Backed by a
 * `SqliteSessionStore` in memory and a minimal Hono context (params, queries, request
 * headers, parsed body, response html/redirect/text/header). The default
 * `en-US` keeps `app.t(...)` returning the real English strings the specs
 * assert on. click-tt is a fake that a spec answers (`fakeClickTT`).
 */
export function createApp(options: MockOptions = {}): App {
  const {
    params = {},
    queries = {},
    headers = {},
    body = {},
    locale = 'en-US',
    url = DEFAULT_URL,
    store = new SqliteSessionStore(':memory:'),
    clickTT = fakeClickTT(),
    clock = serverClock,
  } = options;
  const responseHeaders: Record<string, string> = {};
  const variables: Record<string, string> = { [LOCALE_KEY]: locale };
  // A fake implementing only the members App reads; the full Hono Context is far wider.
  // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- see above
  const context = {
    get: (key: string): string | undefined => variables[key],
    req: {
      param: (name: string): string | undefined => params[name],
      query: (name: string): string | undefined => queries[name],
      header: (name: string): string | undefined => headers[name],
      parseBody: (): Promise<Record<string, unknown>> => Promise.resolve(body),
      url,
    },
    html: (content: string, init?: ResponseInit): Response => {
      const headers = new Headers(init?.headers);
      for (const [name, value] of Object.entries(responseHeaders)) {
        headers.set(name, value);
      }
      return new Response(content, { ...init, headers });
    },
    redirect: (location: string): Response =>
      new Response(null, { status: 302, headers: { Location: location } }),
    text: (content: string, status = 200): Response =>
      new Response(content, { status, headers: responseHeaders }),
    header: (name: string, value: string): void => {
      responseHeaders[name] = value;
    },
  } as unknown as Context;

  return App.create(context, store, clickTT, clock, appVersion({ version: '1.1.0' }));
}
