import type { PageSource } from './click-tt-scraper';
import { ClickTTError, ClickTTTimeoutError } from './errors';
import { fetchText, HttpStatusError, HttpTimeoutError } from './http-client';

/**
 * The page source of production (ADR-0036): click-tt.ch over the HTTP client, each
 * request within `timeoutMs`. A refused status and an exceeded time limit become the
 * click-tt errors the UI shows as a Scrape Failure; any other error passes through.
 */
export function httpPageSource(timeoutMs: number): PageSource {
  return async function fetchPage(url) {
    try {
      return await fetchText(url, { timeoutMs });
    } catch (err) {
      if (err instanceof HttpTimeoutError) {
        throw new ClickTTTimeoutError(err.url, err.timeoutMs, { cause: err.cause });
      }
      if (err instanceof HttpStatusError) {
        throw new ClickTTError(
          `click-tt.ch returned ${err.status} ${err.statusText} on url ${err.url}`,
          { cause: err },
        );
      }
      throw err;
    }
  };
}
