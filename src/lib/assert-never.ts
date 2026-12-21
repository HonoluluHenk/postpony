import { InternalError } from './errors';

/**
 * The default branch of an exhaustive `switch`: the compiler rejects the call
 * while a case is missing, so a new union member fails the build until handled.
 */
export function assertNever(value: never): never {
  throw new InternalError(`Unhandled case: ${JSON.stringify(value)}`);
}
