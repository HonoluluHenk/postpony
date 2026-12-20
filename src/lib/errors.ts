import type { ContentfulStatusCode } from 'hono/utils/http-status';

export class AppError extends Error {
  constructor(
    message: string,
    public readonly status: ContentfulStatusCode = 400,
  )
  {
    super(message);
    this.name = 'AppError';
  }
}

/**
 * programmer errors
 */
export class InternalError extends AppError {
  constructor(
    message = 'Internal Server Error',
  )
  {
    super(message, 500);
    this.name = 'InternalError';
  }
}

/**
 * Hard errors when the application state is invalid (e.g.: url params for session point to a non-existing session)
 */
export class StateError extends AppError {
  constructor(
    message: string,
    status: ContentfulStatusCode = 404,
  )
  {
    super(message, status);
    this.name = 'StateError';
  }
}

/**
 * Errors when an external service (e.g. click-tt.ch) returns a 5xx error.
 */
export class ClickTTError extends AppError {
  constructor(
    message: string,
  )
  {
    super(message, 200);
    this.name = 'ClickTTError';
  }
}

/**
 * A guarded `SessionStore.save` that lost its optimistic-lock race: the row was
 * modified by another writer since it was loaded, so the caller must reload and
 * retry. Rendered through the existing error path (out-of-band `#error-container`
 * on partials, the 409 error page on full requests).
 */
export class ConflictError extends AppError {
  constructor(
    message = 'Concurrent change; reload and retry',
  )
  {
    super(message, 409);
    this.name = 'ConflictError';
  }
}


/**
 * A change the Confirmed lock forbids (a stale tab or a hand-made request). The
 * domain throws it; each role's command pipeline rewords it for its page.
 */
export class ConfirmedLockError extends AppError {
  constructor(
    message = 'Postponement is Confirmed; reopen it first',
  )
  {
    super(message, 409);
    this.name = 'ConfirmedLockError';
  }
}
