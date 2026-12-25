import type { ContentfulStatusCode } from 'hono/utils/http-status';

export class AppError extends Error {
  constructor(
    message: string,
    public readonly status: ContentfulStatusCode = 400,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = 'AppError';
  }
}

/**
 * programmer errors
 */
export class InternalError extends AppError {
  constructor(message = 'Internal Server Error') {
    super(message, 500);
    this.name = 'InternalError';
  }
}

/**
 * Hard errors when the application state is invalid (e.g.: url params for session point to a non-existing session)
 */
export class StateError extends AppError {
  constructor(message: string, status: ContentfulStatusCode = 404) {
    super(message, status);
    this.name = 'StateError';
  }
}

/**
 * click-tt.ch answered with an error status, or with a page that is not the expected one.
 */
export class ClickTTError extends AppError {
  constructor(message: string, options?: ErrorOptions) {
    super(message, 200, options);
    this.name = 'ClickTTError';
  }
}

/**
 * click-tt.ch did not deliver a complete answer within the time limit.
 */
export class ClickTTTimeoutError extends ClickTTError {
  constructor(
    public readonly url: string,
    public readonly limitMs: number,
    options?: ErrorOptions,
  ) {
    super(`click-tt.ch did not answer within ${String(limitMs)} ms on url ${url}`, options);
    this.name = 'ClickTTTimeoutError';
  }
}

/**
 * A `SessionStore.save` that lost its race (the Postponement was modified by another
 * writer since it was loaded), or a `create` whose id is already stored: the
 * caller must reload and retry. Rendered through the existing error path (`#error-container` by retarget
 * on partials, the 409 error page on full requests).
 */
export class ConflictError extends AppError {
  constructor(message = 'Concurrent change; reload and retry', options?: ErrorOptions) {
    super(message, 409, options);
    this.name = 'ConflictError';
  }
}

/**
 * A change the Confirmed lock forbids (a stale tab or a hand-made request). The
 * domain throws it; `runCaptainCommand` rewords it for the page of the captain's role.
 */
export class ConfirmedLockError extends AppError {
  constructor(message = 'Postponement is Confirmed; reopen it first') {
    super(message, 409);
    this.name = 'ConfirmedLockError';
  }
}
