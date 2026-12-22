import type { TranslationKeys } from '../locales';
import { ClickTTError, ClickTTTimeoutError } from './errors';
import { logger } from './logger';

/**
 * Classifies a scraping effort that threw into the transient cases the UI can
 * surface with a retry: click-tt reported an error (ClickTTError), or the host
 * was unreachable (fetch rejects a transport failure with a TypeError) or did not
 * answer in time (ClickTTTimeoutError). Any other error is non-transient and
 * returns undefined, so callers rethrow it.
 */
export function transientScrapeErrorKey(err: unknown): TranslationKeys | undefined {
  // Before ClickTTError, its base class: a timeout is no error report from click-tt.
  if (err instanceof ClickTTTimeoutError) {
    return 'scrape_error_unreachable';
  }
  if (err instanceof ClickTTError) {
    return 'scrape_error_click_tt';
  }
  // ponytail: Node fetch surfaces DNS/connect timeout/reset as TypeError ("fetch failed");
  // both classes are transient and share the retryable UX.
  if (err instanceof TypeError) {
    return 'scrape_error_unreachable';
  }
  return undefined;
}

/**
 * Logs a scrape failure its caller swallows, with the operation's inputs so the
 * failure can be reproduced: `warn` for a transient one, `error` with the stack
 * for anything else (a likely bug). `inputs` must never hold secrets.
 */
export function logScrapeFailure(
  err: unknown,
  operation: string,
  inputs: Record<string, unknown>,
): void {
  const error = err instanceof Error ? err : new Error(String(err));
  // fetch's TypeError("fetch failed") keeps the real reason (DNS, reset) in `cause`.
  const cause = error.cause instanceof Error ? String(error.cause) : error.cause;
  const fields = { ...inputs, error: error.message, cause };
  if (transientScrapeErrorKey(err) === undefined) {
    logger.error({ ...fields, stack: error.stack }, `${operation} failed`);
  } else {
    logger.warn(fields, `${operation} failed`);
  }
}
