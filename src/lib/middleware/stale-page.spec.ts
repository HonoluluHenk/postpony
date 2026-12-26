import type { Context, Hono } from 'hono';
import { describe, expect, it } from 'vitest';
import { appVersion } from '../app-version';
import { AppError } from '../errors';
import { factory, type HonoEnv } from '../hono-factory';
import { stalePageMiddleware } from './stale-page';

const RUNNING = appVersion({ version: '1.2.0', commit: 'b'.repeat(40) });
const OLDER = appVersion({ version: '1.1.0', commit: 'a'.repeat(40) });

function newApp(answer: (c: Context<HonoEnv>) => Response): {
  app: Hono<HonoEnv>;
  calls: string[];
} {
  const calls: string[] = [];
  const app = factory.createApp();
  app.use('*', async (c, next) => {
    c.set('appVersion', RUNNING);
    await next();
  });
  app.use('*', stalePageMiddleware);
  app.all('/page', (c) => {
    calls.push(c.req.method);
    return answer(c);
  });
  app.onError((_error, c) => c.text('refused', 400));
  return { app, calls };
}

const htmxFrom = (build?: string): Record<string, string> => ({
  'HX-Request': 'true',
  ...(build === undefined ? {} : { 'PostPony-Build': build }),
});

describe('stalePageMiddleware', () => {
  it.each([
    ['a page of the running build', htmxFrom(RUNNING.build)],
    ['a request without htmx', {}],
  ])('leaves the answer alone for %s', async (_case, headers) => {
    const { app } = newApp((c) => c.text('fragment'));

    for (const method of ['GET', 'POST']) {
      const res = await app.request('/page?sort=date', { method, headers });

      expect(await res.text()).toBe('fragment');
      expect(res.headers.get('HX-Refresh')).toBeNull();
      expect(res.headers.get('HX-Redirect')).toBeNull();
    }
  });

  describe.each([
    ['of an older build', htmxFrom(OLDER.build)],
    ['from before pages named their build', htmxFrom()],
  ])('for a page %s', (_case, headers) => {
    it('has the browser load the requested address whole', async () => {
      const { app, calls } = newApp((c) => c.text('fragment'));

      const res = await app.request('/page?token=a%26b&sort=date', { headers });

      expect(res.headers.get('HX-Redirect')).toBe('/page?token=a%26b&sort=date');
      expect(await res.text()).toBe('');
      expect(calls).toEqual([]);
    });

    it('carries out a change, then has the page reload', async () => {
      const { app, calls } = newApp((c) => c.text('fragment'));

      const res = await app.request('/page', { method: 'POST', headers });

      expect(calls).toEqual(['POST']);
      expect(res.headers.get('HX-Refresh')).toBe('true');
    });

    it('reloads after a refused change too', async () => {
      const { app } = newApp(() => {
        throw new AppError('no');
      });

      const res = await app.request('/page', { method: 'POST', headers });

      expect(res.status).toBe(400);
      expect(res.headers.get('HX-Refresh')).toBe('true');
    });

    it('keeps the address a change sends the browser to', async () => {
      const { app } = newApp((c) => {
        c.header('HX-Redirect', '/next');
        return c.text('');
      });

      const res = await app.request('/page', { method: 'POST', headers });

      expect(res.headers.get('HX-Redirect')).toBe('/next');
      expect(res.headers.get('HX-Refresh')).toBeNull();
    });
  });
});
