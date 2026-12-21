import { Temporal } from '@js-temporal/polyfill';
import { describe, expect, test } from 'vitest';
import { InternalError } from '../../../lib/errors';
import type { LowerBound, UpperBound } from '../../../lib/league-rules';
import { getTranslation } from '../../../locales';
import {
  afterLastDayMessage,
  beforeFirstDayMessage,
  toAfterLastDayMessage,
} from './planning-window-messages';
import { planningWindowEndedMessage } from './proposed-dates-section';

const view = {
  t: (key: Parameters<typeof getTranslation>[1], params?: Record<string, string>): string =>
    getTranslation('en-US', key, params),
  locale: 'en-US',
} as const;
const day = Temporal.PlainDate.from('2027-06-30');

// The handler and render specs cover every known kind through real windows. A
// kind the types do not know (a league rule added without its message) must
// fail loudly instead of showing a wrong sentence.
describe('a bound kind without a message', () => {
  const unknownLower = { kind: 'newRule', day } as unknown as LowerBound;
  const unknownUpper = { kind: 'newRule', day } as unknown as UpperBound;

  test.each([
    ['before the first day', (): string => beforeFirstDayMessage(view, unknownLower)],
    ['after the last day', (): string => afterLastDayMessage(view, unknownUpper)],
    ['To after the last day', (): string => toAfterLastDayMessage(view, unknownUpper)],
    [
      'the ended note',
      (): string =>
        planningWindowEndedMessage(view, day.toString(), 'newRule' as UpperBound['kind']),
    ],
  ])('%s throws an InternalError', (_case, message) => {
    expect(message).toThrow(InternalError);
  });
});
