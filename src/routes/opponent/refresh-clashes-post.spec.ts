import { describe, expect, test, vi } from 'vitest';
import { aCheckableSession, aProposedDate } from '../../lib/__test-utils__/builders';
import { fakeClickTT } from '../../lib/__test-utils__/click-tt';
import { zurichClockAt } from '../../lib/__test-utils__/clock';
import { expectAnnounced } from '../../lib/__test-utils__/expect-announced';
import { ClickTTError } from '../../lib/errors';
import type { Postponement } from '../../lib/models';
import {
  expectOpponentConfirmedRejected,
  opponentApp,
  opponentPasswordHash,
} from './__test-utils__/opponent-app';
import { handleOpponentGet } from './opponent-get';
import { handleOpponentRefreshPost } from './refresh-clashes-post';

// Every outcome of the check itself: src/lib/schedule-check.spec.ts.
describe('handleOpponentRefreshPost', () => {
  function checkedSession(): Postponement {
    return aCheckableSession({
      opponentCaptainPasswordHash: opponentPasswordHash,
      proposedDates: [
        aProposedDate({
          id: 'pd-1',
          clashes: {
            home: [{ opponent: 'Old Home Opp', start: '2025-09-01T08:00' }],
            away: [{ opponent: 'Old Away Opp', start: '2025-09-01T08:00' }],
          },
        }),
      ],
    });
  }

  // Ticket 27: a stale Voting tab must not re-check (and so change) a Confirmed Postponement.
  test('rejects the re-check while Confirmed without scraping', async () => {
    const clickTT = fakeClickTT();
    await expectOpponentConfirmedRejected(handleOpponentRefreshPost, {}, { clickTT });
    expect(clickTT.fetchMatches).not.toHaveBeenCalled();
  });

  test('a successful re-check fetches only the opponent side, saves once, announces the refresh and names the Check Time', async () => {
    const session = checkedSession();
    const clickTT = fakeClickTT();
    clickTT.fetchMatches.mockResolvedValue([
      {
        day: 'Mo',
        date: '01.09.2025',
        time: '19:00',
        homeTeam: 'Home Team',
        guestTeam: 'Guest Team',
      },
    ]);
    const app = opponentApp({
      params: { id: session.id },
      headers: { 'HX-Request': 'true' },
      clock: zurichClockAt('2026-12-22T14:05'),
      clickTT,
    });
    await app.store.create(session);
    const saveSpy = vi.spyOn(app.store, 'save');

    const response = await handleOpponentRefreshPost(app);
    const html = await response.text();

    expect(clickTT.fetchMatches).toHaveBeenCalledTimes(1);
    expect(clickTT.fetchMatches).toHaveBeenCalledWith('MTTV 26/27', '219397', '1732193');
    const stored = (await app.store.get(session.id))?.session;
    expect(stored?.proposedDates[0]?.clashes?.home).toEqual([
      { opponent: 'Old Home Opp', start: '2025-09-01T08:00' },
    ]);
    expect(stored?.proposedDates[0]?.clashes?.away).toEqual([
      { opponent: 'Home Team', start: '2025-09-01T19:00' },
    ]);
    expect(stored?.checkTimes).toEqual({ away: '2026-12-22T13:05:00.000Z' });
    expect(saveSpy).toHaveBeenCalledTimes(1);
    // The opponent partial re-renders with the fresh own-side line, the kept other side and the
    // reused success announcement, without a failure notice.
    expect(response.status).toBe(200);
    expect(html).toContain('id="opponent-view"');
    expect(html).toContain('8:00 AM vs Old Home Opp');
    expect(html).toContain('7:00 PM vs Home Team');
    expect(html).not.toContain('Old Away Opp');
    expect(html).not.toContain('role="alert"');
    expectAnnounced(html, 'Schedule check refreshed');
    // The partial and a later page load name the own side's new Check Time.
    const lastChecked = 'Last checked: Tu December 22 2:05 PM 2026.</span>';
    expect(html).toContain(lastChecked);
    expect(await (await handleOpponentGet(app)).text()).toContain(lastChecked);
  });

  test('a failed refresh keeps the previous snapshot and renders the warning without a write', async () => {
    const session = checkedSession();
    const clickTT = fakeClickTT();
    clickTT.fetchMatches.mockRejectedValue(new ClickTTError('click-tt is down'));
    const app = opponentApp({
      params: { id: session.id },
      headers: { 'HX-Request': 'true' },
      clickTT,
    });
    await app.store.create(session);
    const saveSpy = vi.spyOn(app.store, 'save');

    const html = await (await handleOpponentRefreshPost(app)).text();

    const stored = (await app.store.get(session.id))?.session;
    expect(stored?.proposedDates[0]?.clashes).toEqual({
      home: [{ opponent: 'Old Home Opp', start: '2025-09-01T08:00' }],
      away: [{ opponent: 'Old Away Opp', start: '2025-09-01T08:00' }],
    });
    // The command seam only writes a changed session; keeping the stale
    // snapshot is a no-op.
    expect(saveSpy).not.toHaveBeenCalled();
    expect(stored?.checkTimes).toEqual({});
    // The stale snapshot still renders, with the reused failure notice and
    // no success announcement.
    expect(html).toContain('8:00 AM vs Old Away Opp');
    expect(html).toContain('showing the previous results');
    expect(html).not.toContain('Schedule check refreshed');
  });
});
