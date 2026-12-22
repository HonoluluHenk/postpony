import { describe, expect, test } from 'vitest';
import { getTranslation } from '../../locales';
import { joinTitle } from './join-utils';

describe('joinTitle', () => {
  test.each([
    ['en-US', 'Ostermundigen vs Thun'],
    ['de-CH', 'Ostermundigen gegen Thun'],
  ] as const)('%s: names the match as on the Organizer page', (locale, title) => {
    const session = { homeTeam: 'Ostermundigen', guestTeam: 'Thun' };

    expect(joinTitle(session, (key, params) => getTranslation(locale, key, params))).toBe(title);
  });
});
