import { afterEach, describe, expect, test, vi } from 'vitest';
import { httpPageSource } from './click-tt-http-source';
import { ClickTTError, ClickTTTimeoutError } from './errors';
import { hangUntilAborted } from './__test-utils__/hanging-fetch';

describe('click-tt HTTP page source', () => {
  /** click-tt's start page: the page the leagues call of the port asks for. */
  const START_URL = 'https://www.click-tt.ch/index.htm.de';

  const fetchPage = httpPageSource(10_000);

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('returns the body of an answered request to the URL', async () => {
    const fetchStub = vi.fn((_url: string, _init?: RequestInit) =>
      Promise.resolve({
        ok: true,
        status: 200,
        statusText: 'OK',
        text: () => Promise.resolve('<html>leagues</html>'),
      } as Response),
    );
    vi.stubGlobal('fetch', fetchStub);

    await expect(fetchPage(START_URL)).resolves.toBe('<html>leagues</html>');
    expect(fetchStub).toHaveBeenCalledExactlyOnceWith(START_URL, expect.anything());
  });

  test('throws on non-ok responses', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: false,
          status: 404,
          statusText: 'Not Found',
          text: () => Promise.resolve(''),
        } as Response),
      ),
    );

    await expect(fetchPage(START_URL)).rejects.toThrow(
      'click-tt.ch returned 404 Not Found on url https://www.click-tt.ch/index.htm.de',
    );
  });

  test('throws specifically on 5xx responses', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() =>
        Promise.resolve({
          ok: false,
          status: 502,
          statusText: 'Bad Gateway',
          text: () => Promise.resolve(''),
        } as Response),
      ),
    );

    await expect(fetchPage(START_URL)).rejects.toThrow(ClickTTError);
  });

  test('surfaces a transport failure unchanged', async () => {
    const failure = new TypeError('fetch failed');
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(failure)),
    );

    await expect(fetchPage(START_URL)).rejects.toBe(failure);
  });

  describe('time limit', () => {
    // A short time limit for the stubs that hang; it replaces the spec's source in this block.
    const fetchPage = httpPageSource(10);

    async function expectTimeout(): Promise<void> {
      const err: unknown = await fetchPage(START_URL).catch((e: unknown) => e);
      expect(err).toBeInstanceOf(ClickTTTimeoutError);
      expect(err).toMatchObject({
        message:
          'click-tt.ch did not answer within 10 ms on url https://www.click-tt.ch/index.htm.de',
        cause: { name: 'TimeoutError' },
      });
    }

    test('gives up on a host that never answers', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn((_url: string, init?: RequestInit) => hangUntilAborted(init)),
      );

      await expectTimeout();
    });

    test('reports an upstream error without waiting for its body', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn((_url: string, init?: RequestInit) =>
          Promise.resolve({
            ok: false,
            status: 503,
            statusText: 'Service Unavailable',
            text: (): Promise<string> => hangUntilAborted(init),
          } as Response),
        ),
      );

      await expect(fetchPage(START_URL)).rejects.toThrow('click-tt.ch returned 503');
    });

    test('gives up on a body that never ends', async () => {
      vi.stubGlobal(
        'fetch',
        vi.fn((_url: string, init?: RequestInit) =>
          Promise.resolve({
            ok: true,
            status: 200,
            statusText: 'OK',
            text: (): Promise<string> => hangUntilAborted(init),
          } as Response),
        ),
      );

      await expectTimeout();
    });
  });
});
