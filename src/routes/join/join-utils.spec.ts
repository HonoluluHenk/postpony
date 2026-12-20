import { describe, expect, test } from 'vitest';
import { joinTitle } from './join-utils';

describe('joinTitle', () => {
  test('names the match as on the Organizer page', () => {
    expect(joinTitle({homeTeam: 'Ostermundigen', guestTeam: 'Thun'}))
      .toBe('Ostermundigen vs Thun');
  });

  test('leaves unknown team names empty', () => {
    expect(joinTitle({homeTeam: undefined, guestTeam: undefined}))
      .toBe(' vs ');
  });
});
