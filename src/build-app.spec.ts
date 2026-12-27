import { join } from 'node:path';
import { HTTPException } from 'hono/http-exception';
import { describe, expect, it } from 'vitest';
import { Temporal } from '@js-temporal/polyfill';
import { buildApp, classifyError } from './build-app';
import { version as packageVersion } from '../package.json';
import { appVersion } from './lib/app-version';
import { fixturePageSource } from './lib/click-tt-fixture-source';
import { fixedClock } from './lib/clock';
import { AppError, ClickTTError, ConflictError, StateError } from './lib/errors';
import { aSession } from './lib/__test-utils__/builders';
import { createApp } from './lib/__test-utils__/create-app';
import { previousReleaseDatabase } from './lib/__test-utils__/previous-release';
import { type SessionStore, SqliteSessionStore } from './lib/session-store';
import type { TranslationKeys } from './locales';

type TestApp = ReturnType<typeof buildApp>;

/** What htmx sends from a page of the running build. */
const HTMX = { 'HX-Request': 'true', 'PostPony-Build': packageVersion };

// Routes like /create/scrape scrape click-tt.ch: serve its pages from the fixtures, never the network.
function newApp(): TestApp {
  return buildApp(new SqliteSessionStore(':memory:'), {
    pageSource: fixturePageSource(join(__dirname, 'lib/__fixtures__')),
  });
}

async function expectVersion(res: Response, status: number, label: string): Promise<void> {
  expect(res.status).toBe(status);
  const html = await res.text();
  expect(/<header.*<\/header>/s.exec(html)?.[0]).toContain(`>${label}</span>`);
  expect(/<footer.*<\/footer>/s.exec(html)?.[0]).toContain(`>${label}</a>`);
}

class RecordingStore implements SessionStore {
  getCalled = false;

  get(): Promise<undefined> {
    this.getCalled = true;
    return Promise.resolve(undefined);
  }

  // eslint-disable-next-line @typescript-eslint/no-empty-function -- mock impl
  async migrate(): Promise<void> {}

  // eslint-disable-next-line @typescript-eslint/no-empty-function -- mock impl
  async create(): Promise<void> {}

  // eslint-disable-next-line @typescript-eslint/no-empty-function -- mock impl
  async save(): Promise<void> {}
}

describe('a Postponement nobody opened before the old storage was dropped', () => {
  const session = aSession({ id: 'unmoved-1' });

  it.each([
    ['Organizer', '/edit/unmoved-1'],
    ['opponent', `/opponent/unmoved-1?token=${session.opponentCaptainPassword}`],
    ['home join', `/join/unmoved-1/home?token=${session.homePlayerPassword}`],
    ['away join', `/join/unmoved-1/away?token=${session.awayPlayerPassword}`],
  ])('answers its %s link with 404 in the language of the visitor', async (_link, path) => {
    const app = buildApp(
      new SqliteSessionStore(await previousReleaseDatabase({ unmoved: [session] })),
    );

    for (const [language, message] of [
      ['en-US', 'Session not found'],
      ['de-CH', 'Sitzung nicht gefunden'],
    ] as const) {
      const res = await app.request(path, {
        headers: { Accept: 'text/html', 'Accept-Language': language },
      });

      expect(res.status).toBe(404);
      expect(await res.text()).toContain(`role="alert"><p>${message}</p>`);
    }
  });
});

describe('buildApp seam', () => {
  it('wires the home route and returns HTML', async () => {
    const app = newApp();

    const res = await app.request('/', { headers: { Accept: 'text/html' } });

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/html');
  });

  it('wires the scrape-creation route and not the manual create route', async () => {
    const app = newApp();

    const scrape = await app.request('/create/scrape', { headers: { Accept: 'text/html' } });
    expect(scrape.status).toBe(200);

    const manual = await app.request('/create', { headers: { Accept: 'text/html' } });
    expect(manual.status).toBe(404);
  });

  it('returns 404 for an unknown edit session', async () => {
    const app = newApp();

    const res = await app.request('/edit/does-not-exist');

    expect(res.status).toBe(404);
  });

  it('injects the session store into the request context', async () => {
    const store = new RecordingStore();
    const app = buildApp(store);

    const res = await app.request('/edit/whatever');

    // 404 because the recording store holds no session, but the handler must
    // have consulted the injected instance — not a default one.
    expect(res.status).toBe(404);
    expect(store.getCalled).toBe(true);
  });

  it('gives each request the clock clockFor picks for it', async () => {
    const app = buildApp(new SqliteSessionStore(':memory:'), {
      clockFor: (request) =>
        fixedClock(Temporal.Instant.from(request.headers.get('x-test-now') ?? '')),
    });

    const html = await (
      await app.request('/', { headers: { 'x-test-now': '2031-06-01T10:00:00Z' } })
    ).text();

    expect(html).toContain('\u00a9 2031 PostPony');
  });

  it('renders the error page when clockFor refuses the request', async () => {
    const app = buildApp(new SqliteSessionStore(':memory:'), {
      clockFor: () => {
        throw new AppError('Bad clock', 400);
      },
    });

    const res = await app.request('/');

    expect(res.status).toBe(400);
    expect(await res.text()).toContain('Bad clock');
  });

  it.each([
    ['start page', '/', 200],
    ['error page of an unknown Postponement', '/edit/does-not-exist', 404],
  ])('shows the version in header and footer of the %s', async (_page, path, status) => {
    const store = new SqliteSessionStore(':memory:');
    const release = buildApp(store, { appVersion: appVersion({ version: '9.8.7' }) });

    await expectVersion(await release.request(path), status, 'v9.8.7');
    await expectVersion(await buildApp(store).request(path), status, `v${packageVersion}`);
  });

  it('never serves client-side spec files from the asset root', async () => {
    const app = newApp();

    const res = await app.request('/assets/app.spec.js');

    expect(res.status).toBe(404);
  });

  it('lets a regular asset path through the spec guard', async () => {
    const app = newApp();

    const res = await app.request('/assets/logos/favicon.svg');

    // Static files are served by index.ts, not the router; a 404 here means
    // the guard let the request fall through to the not-found handler.
    expect(res.status).toBe(404);
  });
});

describe('buildApp crawl and index policy', () => {
  it('serves robots.txt with an allow-only-start-page policy', async () => {
    const res = await newApp().request('/robots.txt', { headers: { 'User-Agent': 'Googlebot' } });

    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/plain');
    const body = await res.text();
    expect(body).toContain('User-agent: *');
    expect(body).toContain('Disallow: /join');
    expect(body).toContain('User-agent: GPTBot');
  });

  it('serves ai.txt mirroring the AI crawler policy', async () => {
    const res = await newApp().request('/ai.txt');

    expect(res.status).toBe(200);
    const body = await res.text();
    expect(body).toContain('User-agent: GPTBot');
    expect(body).toContain('Disallow: /edit');
    expect(body).not.toContain('User-agent: *');
  });

  it('lets bots fetch the indexable start page without a noindex header', async () => {
    const res = await newApp().request('/', { headers: { 'User-Agent': 'GPTBot/1.0' } });

    expect(res.status).toBe(200);
    expect(res.headers.get('X-Robots-Tag')).toBeNull();
  });

  it('blocks known bot user agents from non-start pages with 403', async () => {
    const app = newApp();
    const botUserAgents = ['GPTBot/1.0', 'Mozilla/5.0 ClaudeBot/1.0', 'SomeRoboCrawler/2.1'];

    for (const userAgent of botUserAgents) {
      const res = await app.request('/create/scrape', { headers: { 'User-Agent': userAgent } });
      expect(res.status).toBe(403);
    }
  });

  it('never blocks bots from policy files or static assets', async () => {
    const app = newApp();
    const botHeaders = { 'User-Agent': 'GPTBot/1.0' };

    const robots = await app.request('/robots.txt', { headers: botHeaders });
    expect(robots.status).toBe(200);

    const asset = await app.request('/assets/blocked-for-bots.svg', { headers: botHeaders });
    expect(asset.status).toBe(404);
  });

  it('marks non-start pages noindex for real users', async () => {
    const res = await newApp().request('/create/scrape', {
      headers: { 'User-Agent': 'Mozilla/5.0 Firefox/135.0' },
    });

    expect(res.status).toBe(200);
    expect(res.headers.get('X-Robots-Tag')).toBe('noindex');
  });
});

describe('classifyError', () => {
  const t: (key: TranslationKeys) => string = (key) => createApp().t(key);

  it('maps ClickTTError to a 400 plus the localized scrape message', () => {
    expect(classifyError(new ClickTTError('click-tt 502'), t)).toEqual({
      status: 400,
      message: 'click-tt.ch is currently reporting an error. Try again later.',
      logMessage: 'click-tt 502',
    });
  });

  it('maps a ConflictError to a 409 plus the localized reload-and-retry message', () => {
    expect(classifyError(new ConflictError('row was updated by another writer'), t)).toEqual({
      status: 409,
      message:
        'Another change was saved in the meantime. Reload the page and try your change again.',
      logMessage: 'row was updated by another writer',
    });
  });

  it('maps an AppError to its own status and message', () => {
    expect(classifyError(new AppError('nope', 409), t)).toEqual({
      status: 409,
      message: 'nope',
      logMessage: undefined,
    });
  });

  it('maps an HTTPException to its status and message', () => {
    expect(classifyError(new HTTPException(409, { message: 'teapot declared' }), t)).toEqual({
      status: 409,
      message: 'teapot declared',
      logMessage: undefined,
    });
  });

  it('maps a generic Error to a 500 with its message', () => {
    expect(classifyError(new Error('kaboom'), t)).toEqual({
      status: 500,
      message: 'kaboom',
      logMessage: undefined,
    });
  });

  it('maps any non-Error value to a 500 with the fallback message', () => {
    expect(classifyError('oops', t)).toEqual({
      status: 500,
      message: 'Internal Server Error',
      logMessage: undefined,
    });
    expect(classifyError(null, t)).toEqual({
      status: 500,
      message: 'Internal Server Error',
      logMessage: undefined,
    });
  });
});

describe('buildApp error handling', () => {
  function appWithProbe(path: string, handler: () => Promise<Response> | Response): TestApp {
    const app = newApp();
    app.get(path, handler);
    return app;
  }

  it('maps a ClickTTError to a 400 with the localized scrape message', async () => {
    const app = appWithProbe('/boom-clicktt', () => {
      throw new ClickTTError('click-tt 502');
    });

    const res = await app.request('/boom-clicktt', {
      headers: { Accept: 'text/html', 'Accept-Language': 'en-US' },
    });

    expect(res.status).toBe(400);
    expect(await res.text()).toContain('click-tt.ch is currently reporting an error');
  });

  /** A partial request's error lands as an alert in the error area, not in the element that sent it. */
  async function expectRetargetedAlert(
    res: Response,
    status: number,
    alert: string,
  ): Promise<void> {
    expect(res.status).toBe(status);
    expect(Object.fromEntries(res.headers)).toMatchObject({
      'hx-retarget': '#error-container',
      'hx-reswap': 'outerHTML',
      'hx-push-url': 'false',
    });
    // Plain content, no partial: the response headers alone aim it at the error area.
    expect(await res.text()).toBe(
      `<div id="error-container"><div class="error padding white-text" role="alert"><p>${alert}</p></div></div>`,
    );
  }

  it('retargets an AppError on a partial request at the error area', async () => {
    const app = appWithProbe('/boom-apperror', () => {
      throw new AppError('nope', 409);
    });

    const res = await app.request('/boom-apperror', { headers: HTMX });

    await expectRetargetedAlert(res, 409, 'nope');
  });

  it('retargets a ConflictError on a partial request with the localized reload message', async () => {
    const app = appWithProbe('/boom-conflict', () => {
      throw new ConflictError('row was updated by another writer');
    });

    const res = await app.request('/boom-conflict', {
      headers: { ...HTMX, 'Accept-Language': 'en-US' },
    });

    // The raw internal message never reaches the UI.
    await expectRetargetedAlert(
      res,
      409,
      'Another change was saved in the meantime. Reload the page and try your change again.',
    );
  });

  it('retargets a StateError on a partial request with its 404', async () => {
    const app = appWithProbe('/boom-state', () => {
      throw new StateError('Session not found');
    });

    const res = await app.request('/boom-state', { headers: HTMX });

    await expectRetargetedAlert(res, 404, 'Session not found');
  });

  it('retargets a server error on a partial request with its 500', async () => {
    const app = appWithProbe('/boom-500', () => {
      throw new Error('kaboom');
    });

    const res = await app.request('/boom-500', { headers: HTMX });

    await expectRetargetedAlert(res, 500, 'kaboom');
  });

  it('answers a non-partial request with the full error page and no htmx headers', async () => {
    const app = appWithProbe('/boom-state-page', () => {
      throw new StateError('Session not found');
    });

    const res = await app.request('/boom-state-page', {
      headers: { Accept: 'text/html', 'Accept-Language': 'en-US' },
    });

    expect(res.status).toBe(404);
    expect(res.headers.get('hx-retarget')).toBeNull();
    const html = await res.text();
    expect(html).toContain('<html');
    expect(html).toContain(
      '<div class="error padding white-text part-of-page" role="alert"><p>Session not found</p></div>',
    );
    expect(html).toContain('Return to home');
  });

  it('maps an HTTPException to its status and message on a full page', async () => {
    const app = appWithProbe('/boom-http', () => {
      throw new HTTPException(409, { message: 'teapot declared' });
    });

    const res = await app.request('/boom-http', { headers: { Accept: 'text/html' } });

    expect(res.status).toBe(409);
    expect(await res.text()).toContain('teapot declared');
  });

  it('maps a generic Error to a 500', async () => {
    const app = appWithProbe('/boom-error', () => {
      throw new Error('kaboom');
    });

    const res = await app.request('/boom-error', { headers: { Accept: 'text/html' } });

    expect(res.status).toBe(500);
    expect(await res.text()).toContain('kaboom');
  });
});
