/**
 * A non-ok HTTP status from an outbound request. Neutral on purpose: it says
 * nothing about which service failed or how the user sees it, so the caller's
 * adapter translates it (the click-tt HTTP page source rethrows it as `ClickTTError`). Not an
 * `AppError`: it carries no response status of ours and never reaches the user.
 */
export class HttpStatusError extends Error {
  constructor(
    public readonly url: string,
    public readonly status: number,
    public readonly statusText: string,
  ) {
    super(`GET ${url} returned ${status} ${statusText}`);
    this.name = 'HttpStatusError';
  }
}

/**
 * An outbound request that did not finish within its time limit, headers and
 * body together. Neutral like `HttpStatusError`; `cause` holds the abort reason.
 */
export class HttpTimeoutError extends Error {
  constructor(
    public readonly url: string,
    public readonly timeoutMs: number,
    options?: ErrorOptions,
  ) {
    super(`GET ${url} did not finish within ${String(timeoutMs)} ms`, options);
    this.name = 'HttpTimeoutError';
  }
}

export interface FetchTextOptions {
  /** One limit covers headers and body, so a host that stalls mid-page is cut off too. */
  timeoutMs: number;
}

/**
 * GETs `url` and returns the body as text: the app's only call to the global
 * `fetch` (lint bans it elsewhere). A non-ok status throws `HttpStatusError`
 * without reading the body; running out of time throws `HttpTimeoutError`; any
 * other transport failure (DNS, reset) rejects with fetch's own `TypeError`.
 */
export async function fetchText(url: string, options: FetchTextOptions): Promise<string> {
  const signal = AbortSignal.timeout(options.timeoutMs);
  let res: Response;
  let body: string;
  try {
    res = await fetch(url, {
      signal,
      headers: {
        // click-tt.ch's Akamai bot filter answers 403 to an anonymous User-Agent;
        // one that names a contact URL passes (measured 2026-12-20, risk R4).
        'User-Agent': 'PostPony/1.0 (+https://spielverlegung.date)',
        Accept: 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'de,en;q=0.8',
      },
    });
    body = res.ok ? await res.text() : '';
  } catch (err) {
    // Node and workerd may reject an aborted fetch differently; the signal is the same on both.
    if (signal.aborted) {
      throw new HttpTimeoutError(url, options.timeoutMs, { cause: err });
    }
    throw err;
  }
  if (!res.ok) {
    throw new HttpStatusError(url, res.status, res.statusText);
  }
  return body;
}
