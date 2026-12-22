import { afterEach, describe, expect, test, vi } from 'vitest';
import { hangUntilAborted } from './__test-utils__/hanging-fetch';
import { fetchText, HttpStatusError, HttpTimeoutError } from './http-client';

describe('fetchText', () => {
  const URL = 'https://www.click-tt.ch/index.htm.de';
  const LIMIT = { timeoutMs: 1000 };

  function stubFetch(
    response: (url: string, init?: RequestInit) => Promise<Response>,
  ): ReturnType<typeof vi.fn> {
    const fetchMock = vi.fn(response);
    vi.stubGlobal('fetch', fetchMock);
    return fetchMock;
  }

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('returns the response body', async () => {
    stubFetch(() => Promise.resolve(new Response('<html>ok</html>')));

    expect(await fetchText(URL, LIMIT)).toBe('<html>ok</html>');
  });

  test('sends a User-Agent with a contact URL and asks for HTML', async () => {
    const fetchMock = stubFetch(() => Promise.resolve(new Response('')));

    await fetchText(URL, LIMIT);

    expect(fetchMock).toHaveBeenCalledWith(URL, {
      signal: expect.any(AbortSignal),
      headers: {
        'User-Agent': 'PostPony/1.0 (+https://spielverlegung.date)',
        Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'de,en;q=0.8',
      },
    });
  });

  test('throws an HttpStatusError naming url and status on a non-ok response', async () => {
    stubFetch(() =>
      Promise.resolve(new Response('', { status: 503, statusText: 'Service Unavailable' })),
    );

    const error = await fetchText(URL, LIMIT).catch((err: unknown) => err);

    expect(error).toBeInstanceOf(HttpStatusError);
    expect(error).toMatchObject({
      url: URL,
      status: 503,
      statusText: 'Service Unavailable',
      message: `GET ${URL} returned 503 Service Unavailable`,
    });
  });

  test('lets a transport failure through unchanged', async () => {
    const transportError = new TypeError('fetch failed');
    stubFetch(() => Promise.reject(transportError));

    await expect(fetchText(URL, LIMIT)).rejects.toBe(transportError);
  });

  describe('time limit', () => {
    const SHORT = { timeoutMs: 10 };

    async function expectTimeout(): Promise<void> {
      const error = await fetchText(URL, SHORT).catch((err: unknown) => err);
      expect(error).toBeInstanceOf(HttpTimeoutError);
      expect(error).toMatchObject({
        url: URL,
        timeoutMs: 10,
        message: `GET ${URL} did not finish within 10 ms`,
        cause: { name: 'TimeoutError' },
      });
    }

    test('gives up on a host that never answers', async () => {
      stubFetch((_url, init) => hangUntilAborted(init));

      await expectTimeout();
    });

    test('gives up on a body that never ends', async () => {
      stubFetch((_url, init) =>
        Promise.resolve({
          ok: true,
          status: 200,
          statusText: 'OK',
          text: (): Promise<string> => hangUntilAborted(init),
        } as Response),
      );

      await expectTimeout();
    });

    test('reports a non-ok status without waiting for its body', async () => {
      stubFetch((_url, init) =>
        Promise.resolve({
          ok: false,
          status: 503,
          statusText: 'Service Unavailable',
          text: (): Promise<string> => hangUntilAborted(init),
        } as Response),
      );

      await expect(fetchText(URL, SHORT)).rejects.toBeInstanceOf(HttpStatusError);
    });
  });
});
