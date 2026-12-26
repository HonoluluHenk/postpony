import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { App } from '../../../app';
import { aProposedDate, aSession } from '../../../lib/__test-utils__/builders';
import type { MockOptions } from '../../../lib/__test-utils__/create-app';
import { expectAnnounced } from '../../../lib/__test-utils__/expect-announced';
import { fetchClubMeetings, fetchMatches } from '../../../lib/click-tt-scraper';
import { editApp, seedSession } from './__test-utils__/edit-app';
import { handleConfirmDatePost } from './confirm-date-post';
import { handleEditPlayersPost } from './players-post';
import { handleProposedDateDeletePost } from './proposed-date-delete-post';
import { handleProposedDateVisibilityPost } from './proposed-date-visibility-post';
import { handleEditProposedDatesPost } from './proposed-dates-post';
import { handleRefreshClashesPost } from './refresh-clashes-post';
import { handleReopenPost } from './reopen-post';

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

describe('the answer to a change', () => {
  interface ChangeCase {
    readonly name: string;
    readonly handler: (app: App) => Promise<Response>;
    readonly session: Parameters<typeof aSession>[0];
    readonly request: Pick<MockOptions, 'queries' | 'body'>;
    readonly message: string;
  }
  const identity = { championship: 'MTTV 26/27', group: '219397', teamtable: '1732195' };
  const eligibleDate = aProposedDate({ id: 'pd-1', votable: true, accepted: true });
  const changes: ChangeCase[] = [
    {
      name: 'propose a date',
      handler: handleEditProposedDatesPost,
      session: {},
      request: { body: { proposedDateTime: '09/01/2026 08:00 pm' } },
      message: 'Proposed date added',
    },
    {
      name: 'show or hide a date',
      handler: handleProposedDateVisibilityPost,
      session: { proposedDates: [eligibleDate] },
      request: { queries: { proposedDateId: 'pd-1', votable: 'false' } },
      message: 'Date hidden',
    },
    {
      name: 'delete a date',
      handler: handleProposedDateDeletePost,
      session: { proposedDates: [eligibleDate] },
      request: { queries: { proposedDateId: 'pd-1' } },
      message: 'Proposed date deleted',
    },
    {
      name: 'confirm',
      handler: handleConfirmDatePost,
      session: { proposedDates: [eligibleDate] },
      request: { queries: { proposedDateId: 'pd-1' } },
      message: 'Date confirmed',
    },
    {
      name: 'reopen',
      handler: handleReopenPost,
      session: {
        status: 'Confirmed',
        confirmedProposedDateId: 'pd-1',
        proposedDates: [eligibleDate],
      },
      request: {},
      message: 'Postponement reopened',
    },
    {
      name: 'add a Player',
      handler: handleEditPlayersPost,
      session: {},
      request: { body: { playerName: 'Alice' } },
      message: 'Player added',
    },
    {
      name: 're-check',
      handler: handleRefreshClashesPost,
      session: {
        homeTeamIdentity: identity,
        guestTeamIdentity: { ...identity, teamtable: '1732193' },
        proposedDates: [eligibleDate],
      },
      request: {},
      message: 'Schedule check refreshed',
    },
  ];

  describe.each(changes)('$name', ({ handler, session: overrides, request, message }) => {
    test.each<[string, Record<string, string>, boolean]>([
      ['an HTMX request with the partial', { 'HX-Request': 'true' }, false],
      ['a plain request with the full page', {}, true],
    ])('saves once and answers %s', async (_case, headers, fullPage) => {
      mockFetchMatches.mockResolvedValue([]);
      const session = seedSession(overrides);
      const app = editApp({ params: { id: session.id }, headers, ...request });
      await app.store.create(session);
      const saveSpy = vi.spyOn(app.store, 'save');

      const response = await handler(app);
      const html = await response.text();

      expect(response.status).toBe(200);
      expect(saveSpy).toHaveBeenCalledTimes(1);
      expect(html.includes('<html')).toBe(fullPage);
      expectAnnounced(html, message);
    });
  });

  test('is a 404 for an unknown id', async () => {
    const app = editApp({ params: { id: 'missing' } });

    await expect(handleReopenPost(app)).rejects.toMatchObject({
      status: 404,
      message: 'Session not found',
    });
  });
});
