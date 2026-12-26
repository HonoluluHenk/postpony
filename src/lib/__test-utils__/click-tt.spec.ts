import { describe, expect, it } from 'vitest';
import { fakeClickTT } from './click-tt';

describe('fakeClickTT', () => {
  it('rejects a call the spec gave no answer and names the call', async () => {
    await expect(fakeClickTT().fetchVenues('33282')).rejects.toThrow(
      'Unexpected click-tt call fetchVenues: the spec gave the fake no answer for it',
    );
  });
});
