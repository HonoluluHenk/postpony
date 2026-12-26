import { beforeEach, describe, expect, test, vi } from 'vitest';
import { aCheckableSession, aProposedDate } from '../../../lib/__test-utils__/builders';
import { expectAnnounced } from '../../../lib/__test-utils__/expect-announced';
import { fetchClubMeetings, fetchMatches } from '../../../lib/click-tt-scraper';
import { ClickTTError } from '../../../lib/errors';
import type { Postponement } from '../../../lib/models';
import {
  CHECKED_NOW,
  editApp,
  expectConfirmedChangeRejected,
  seedSession,
} from './__test-utils__/edit-app';
import { handleEditGet } from './edit-id-get';
import { handleRefreshClashesPost } from './refresh-clashes-post';

vi.mock('../../../lib/click-tt-scraper', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../lib/click-tt-scraper')>();
  return {
    ...actual,
    fetchMatches: vi.fn(),
    fetchClubMeetings: vi.fn(),
  };
});

const mockFetchMatches = vi.mocked(fetchMatches);
const mockFetchClubMeetings = vi.mocked(fetchClubMeetings);

beforeEach(() => {
  mockFetchMatches.mockReset();
  mockFetchClubMeetings.mockReset();
});

// Every outcome of the check itself: src/lib/schedule-check.spec.ts.
describe('handleRefreshClashesPost', () => {
  const count = { count: 1, matches: [{ opponent: 'Köniz II', start: '2025-09-01T19:30' }] };

  function checkedSession(): Postponement {
    return seedSession(
      {
        proposedDates: [
          aProposedDate({
            id: 'pd-1',
            clashes: { home: [{ opponent: 'Old Opp', start: '2025-09-01T08:00' }], away: [] },
            venueOccupancy: count,
          }),
        ],
      },
      aCheckableSession,
    );
  }

  // Spec review 1: a stale Voting tab must not re-check (and close dates of) a Confirmed Postponement.
  test('rejects a re-check while Confirmed without scraping', async () => {
    await expectConfirmedChangeRejected(handleRefreshClashesPost, {});
    expect(mockFetchMatches).not.toHaveBeenCalled();
  });

  test('a successful re-check saves once, announces the refresh and the kept counts, and names the Check Time', async () => {
    const session = checkedSession();
    mockFetchMatches.mockResolvedValue([
      { day: 'Mo', date: '01.09.2025', time: '19:00', homeTeam: 'Home Team', guestTeam: 'Port' },
    ]);
    mockFetchClubMeetings.mockRejectedValue(new ClickTTError('click-tt is down'));
    const app = editApp({ params: { id: session.id }, headers: { 'HX-Request': 'true' } });
    await app.store.create(session);
    const saveSpy = vi.spyOn(app.store, 'save');

    const html = await (await handleRefreshClashesPost(app)).text();

    const stored = (await app.store.get(session.id))?.session;
    expect(stored?.proposedDates).toMatchObject([
      {
        votable: true,
        clashes: { home: [{ opponent: 'Port', start: '2025-09-01T19:00' }] },
        venueOccupancy: count,
      },
    ]);
    expect(stored?.checkTimes).toEqual({ home: CHECKED_NOW, away: CHECKED_NOW });
    expect(saveSpy).toHaveBeenCalledTimes(1);
    expect(html).toContain('<li>7:00 PM vs Port</li>');
    expectAnnounced(html, 'Schedule check refreshed');
    expect(html).toContain(
      '<p class="error-text mt-2" role="alert">Couldn&#39;t refresh venue occupancy — the previous counts are kept.</p>',
    );
    expect(html.match(/role="alert"/g)).toHaveLength(1);
    const lastChecked = 'Last checked: Tu August 25 8:00 AM 2026.</span>';
    expect(html).toContain(lastChecked);
    expect(await (await handleEditGet(app)).text()).toContain(lastChecked);
  });

  test('a failed re-check keeps the previous results, saves nothing and says so instead of "refreshed"', async () => {
    const session = checkedSession();
    mockFetchMatches.mockRejectedValue(new ClickTTError('click-tt is down'));
    mockFetchClubMeetings.mockResolvedValue([]);
    const app = editApp({ params: { id: session.id }, headers: { 'HX-Request': 'true' } });
    await app.store.create(session);
    const saveSpy = vi.spyOn(app.store, 'save');

    const html = await (await handleRefreshClashesPost(app)).text();

    expect(saveSpy).not.toHaveBeenCalled();
    expect(html).toContain('<li>8:00 AM vs Old Opp</li>');
    expect(html).toContain('showing the previous results');
    expect(html).not.toContain('Schedule check failed');
    expect(html).not.toContain('Schedule check refreshed');
  });
});
