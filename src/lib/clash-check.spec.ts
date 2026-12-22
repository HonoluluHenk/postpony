import { describe, expect, it } from 'vitest';
import { aSession } from './__test-utils__/builders';
import { canCheckVenueOccupancy } from './clash-check';
import { DEFAULT_CLUB_ID } from './models';

const identity = { championship: 'MTTV 26/27', group: '219397', teamtable: '1732195' };

describe('canCheckVenueOccupancy', () => {
  it('holds for a known home club in a championship with a season', () => {
    expect(canCheckVenueOccupancy(aSession({ clubId: '33282', homeTeamIdentity: identity }))).toBe(
      true,
    );
  });

  it.each([
    ['the home club is unknown', { clubId: DEFAULT_CLUB_ID, homeTeamIdentity: identity }],
    [
      'the championship names no season',
      { clubId: '33282', homeTeamIdentity: { ...identity, championship: 'Sommerliga' } },
    ],
    ['the home team has no identity', { clubId: '33282' }],
  ])('does not hold when %s', (_case, overrides) => {
    expect(canCheckVenueOccupancy(aSession(overrides))).toBe(false);
  });
});
