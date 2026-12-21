import { describe, expect, it } from 'vitest';
import { assertNever } from './assert-never';
import { InternalError } from './errors';

describe('assertNever', () => {
  it('throws an InternalError naming the value a switch missed', () => {
    // A value the types say cannot exist, as a hand-made request could produce.
    const unhandled = 'newKind' as never;

    expect(() => assertNever(unhandled)).toThrow(
      expect.objectContaining({ name: 'InternalError', message: 'Unhandled case: "newKind"' }),
    );
    expect(() => assertNever(unhandled)).toThrow(InternalError);
  });
});
