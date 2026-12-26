import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { E2E_ERROR_MARKER, fixturePageSource } from './click-tt-fixture-source';
import { clickTTOver } from './click-tt-scraper';
import { ClickTTError } from './errors';

describe('fixture-backed loading', () => {
  const pageSource = fixturePageSource(join(__dirname, '__fixtures__'));

  // Through the port: it builds the URLs that the source maps to fixture files.
  const {
    fetchClubId,
    fetchClubMeetings,
    fetchGroups,
    fetchLeagues,
    fetchMatches,
    fetchPlayers,
    fetchTeams,
    fetchVenues,
  } = clickTTOver(pageSource);

  test('reads every page type from the on-disk fixtures', async () => {
    expect(await fetchLeagues()).toBeInstanceOf(Array);
    expect(await fetchGroups('MTTV 26/27')).toBeInstanceOf(Array);
    expect(await fetchTeams('MTTV 26/27', '219397')).toBeInstanceOf(Array);
    expect(await fetchMatches('MTTV 26/27', '219397', '1732195')).toBeInstanceOf(Array);
    expect(await fetchPlayers('MTTV 26/27', '219397', '1732193')).toBeInstanceOf(Array);
    expect(await fetchVenues('33282')).toBeInstanceOf(Array);
    expect(await fetchClubMeetings('33282', '01.07.2026', '30.06.2027')).toBeInstanceOf(Array);
    expect(
      await fetchClubId('MTTV 26/27', '219397', '1732195', {
        date: '29.08.2026',
        time: '16:00',
        homeTeam: 'Thun',
        guestTeam: 'Ostermundigen',
      }),
    ).toBeDefined();
  });

  test('has no time limit and never fetches', async () => {
    // No stub of `fetch` stands here to assert on. The offline guard of the test set-up
    // (`__test-utils__/no-network.ts`) fails this test if the source makes a request.
    expect(await fetchLeagues()).not.toHaveLength(0);
  });

  test('throws a ClickTTError when the URL carries the e2e error marker', async () => {
    await expect(fetchMatches('MTTV 26/27', '219397', E2E_ERROR_MARKER)).rejects.toThrow(
      ClickTTError,
    );
  });

  test('a URL without a fixture file fails with a plain error, not a click-tt error', async () => {
    const url = 'https://www.click-tt.ch/cgi-bin/WebObjects/nuLigaTTCH.woa/wa/unknownPage';

    const err: unknown = await pageSource(url).catch((e: unknown) => e);

    expect(err).toBeInstanceOf(Error);
    expect(err).not.toBeInstanceOf(ClickTTError);
    expect(err).toMatchObject({ message: `No fixture for URL: ${url}` });
  });
});
