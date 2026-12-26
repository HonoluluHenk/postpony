import { describe, expect, test } from 'vitest';
import { aPlayer, aProposedDate, aSession, aVote } from '../../lib/__test-utils__/builders';
import { zurichClockAt } from '../../lib/__test-utils__/clock';
import { createApp } from '../../lib/__test-utils__/create-app';
import type { Postponement } from '../../lib/models';
import { expectForbidden, opponentApp, seedSession } from './__test-utils__/opponent-app';
import { handleOpponentGet } from './opponent-get';

describe('handleOpponentGet', () => {
  test('throws when the session does not exist', async () => {
    const app = opponentApp({ params: { id: 'missing' } });

    await expect(handleOpponentGet(app)).rejects.toThrow('Session not found');
  });

  test('rejects a bare URL without the opponent-captain password', async () => {
    const session = seedSession();
    const app = createApp({ params: { id: session.id } });
    await app.store.create(session);

    await expectForbidden(handleOpponentGet(app));
  });

  test('rejects a wrong opponent-captain password', async () => {
    const session = seedSession();
    const app = createApp({
      params: { id: session.id },
      queries: { opponentCaptainPassword: 'wrong' },
    });
    await app.store.create(session);

    await expectForbidden(handleOpponentGet(app));
  });

  test('renders only the opponent team roster and tally, never the organizer side', async () => {
    const session = seedSession({
      homeTeam: 'Organizer Squad',
      guestTeam: 'Opponent Squad',
      players: [
        aPlayer({ id: 'op', name: 'Organizer Player', teamId: 'home' }),
        aPlayer({ id: 'ap', name: 'Opponent Player', teamId: 'away' }),
      ],
      proposedDates: [aProposedDate({ id: 'pd-1', votable: true })],
      votes: [
        aVote({ id: 'v1', proposedDateId: 'pd-1', participantId: 'op', type: 'Yes' }),
        aVote({ id: 'v2', proposedDateId: 'pd-1', participantId: 'ap', type: 'No' }),
      ],
    });
    const app = opponentApp({ params: { id: session.id } });
    await app.store.create(session);

    const response = await handleOpponentGet(app);
    const body = await response.text();

    expect(response.status).toBe(200);
    expect(body).toContain('Opponent Squad');
    expect(body).toContain('Opponent Player');
    expect(body).toContain(
      'Votes team Opponent Squad: <span class="team-tally__counts">0 (0/0/1)</span>',
    );
    expect(body).not.toContain('Organizer Squad');
    expect(body).not.toContain('Organizer Player');
  });

  test('has no propose, votable-toggle, or confirm affordance', async () => {
    const session = seedSession({
      proposedDates: [aProposedDate({ id: 'pd-1', votable: true })],
    });
    const app = opponentApp({ params: { id: session.id } });
    await app.store.create(session);

    const body = await (await handleOpponentGet(app)).text();

    expect(body).not.toContain('Confirm date');
    expect(body).not.toContain('Add proposed date');
    expect(body).not.toContain('Allow voting');
  });
});

// Ticket 19: a partial swap after the Organizer confirmed or reopened must not leave a stale head.
describe('partial page head', () => {
  function headSession(overrides: Parameters<typeof aSession>[0]): Postponement {
    return seedSession({
      organizerTeam: 'home',
      homeTeam: 'Home Team',
      guestTeam: 'Guest Team',
      proposedDates: [
        aProposedDate({
          id: 'pd-1',
          dateTimeRange: { start: '2026-09-01T20:00', end: '2026-09-01T22:00' },
        }),
      ],
      ...overrides,
    });
  }

  async function partialHtml(session: Postponement): Promise<string> {
    const app = opponentApp({ params: { id: session.id }, headers: { 'HX-Request': 'true' } });
    await app.store.create(session);
    return (await handleOpponentGet(app)).text();
  }

  test('swaps in the confirmed date as the h1 and empties the header title when Confirmed', async () => {
    const html = await partialHtml(
      headSession({ status: 'Confirmed', confirmedProposedDateId: 'pd-1' }),
    );

    expect(html).toContain(
      '<hx-partial hx-target="#site-title"><span id="site-title" hidden=""></span></hx-partial>',
    );
    expect(html).toContain(
      '<hx-partial hx-target="#opponent-head"><header id="opponent-head" class="edit-head opponent-head"><h1>Tu September 1 8:00 PM 2026</h1>',
    );
    // Ticket 30: the status travels with the head's meta line; the stale tab's status card goes with the view.
    expect(html).toMatch(
      /<span>Status: Confirmed<\/span>[\s\S]*<p>Export the date to your calendar\.<\/p><\/div><\/div><\/header><\/hx-partial>/,
    );
    expect(html.match(/id="status-chip"/g)).toHaveLength(1);
  });

  test('swaps the team name back into the header title while voting', async () => {
    const html = await partialHtml(headSession({ status: 'Voting' }));

    expect(html).toContain(
      '<hx-partial hx-target="#site-title"><h1 id="site-title" class="site-header__title">Guest Team</h1></hx-partial>',
    );
    expect(html).toContain(
      '<hx-partial hx-target="#opponent-head"><span id="opponent-head" hidden=""></span></hx-partial>',
    );
    expect(html).toContain('<li>Switch off &#39;Votable&#39; for dates that don&#39;t work.</li>');
    expect(html.match(/id="status-chip"/g)).toHaveLength(1);
  });

  test.each([
    ['2026-12-17T12:00', '<p>Wait until the organizer proposes dates.</p>'],
    ['2026-12-18T12:00', '<span id="status-chip">Status: Draft</span>'],
  ])('Draft on %s, around the end of the Planning Window: shows %s', async (now, status) => {
    const session = headSession({
      status: 'Draft',
      originalMatchDateTime: '2026-11-20T19:30',
      proposedDates: [],
    });
    const app = opponentApp({ params: { id: session.id }, clock: zurichClockAt(now) });
    await app.store.create(session);

    expect(await (await handleOpponentGet(app)).text()).toContain(status);
  });

  // Ticket 27: a tab opened while voting must not keep listing the Voting steps after a confirm.
  test('swaps in the confirmed note for "How it works" when Confirmed', async () => {
    const html = await partialHtml(
      headSession({ status: 'Confirmed', confirmedProposedDateId: 'pd-1' }),
    );

    expect(html).toMatch(
      /<hx-partial hx-target="#opponent-workflow"><details id="opponent-workflow"[^>]*><summary>How it works<\/summary><p class="mt-2">The organizer has confirmed a date\./,
    );
  });

  test('swaps the steps back into "How it works" while voting', async () => {
    const html = await partialHtml(headSession({ status: 'Voting' }));

    expect(html).toMatch(
      /<hx-partial hx-target="#opponent-workflow"><details id="opponent-workflow"[^>]*><summary>How it works<\/summary><ol/,
    );
  });
});
