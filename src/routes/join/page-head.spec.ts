import { describe, expect, test } from 'vitest';
import { aPlayer, aProposedDate } from '../../lib/__test-utils__/builders';
import { zurichClockAt } from '../../lib/__test-utils__/clock';
import { createApp } from '../../lib/__test-utils__/create-app';
import type { Postponement } from '../../lib/models';
import { seedSession, TOKEN } from './__test-utils__/join-session';
import { handleJoinGet } from './join-get';
import { handleJoinRegisterPost } from './join-register-post';
import { handleJoinVoteGet } from './join-vote-get';

describe('page head', () => {
  const TITLE = '<title>Thun vs Ostermundigen</title>';
  const HEADER_H1 = '<h1 id="site-title" class="site-header__title">Thun vs Ostermundigen</h1>';
  const CONTENT_H1 = '<h1>Thun vs Ostermundigen</h1>';
  // The Organizer head's format (datePartsLine): weekday, date, time, year.
  const CONFIRMED_H1 =
    /<h1>Mo September 1 8:00\sPM 2025<\/h1>\s*<p class="edit-head-matchup">Thun vs Ostermundigen<\/p>/;
  const META =
    /<div class="edit-head-meta"><span>We August 20 7:30\sPM 2025<\/span><button type="button" id="status-chip" class="chip" [^>]*><span>Status: Voting<\/span>/;
  const NAME_STEPS =
    '<ol class="chip-details-steps"><li>Enter or select your name, then vote on each date.</li><li>The organizer then confirms one date.</li></ol>';
  const VOTE_STEPS =
    '<ol class="chip-details-steps"><li>Vote on each date.</li><li>The organizer then confirms one date.</li></ol>';
  const match = {
    homeTeam: 'Thun',
    guestTeam: 'Ostermundigen',
    originalMatchDateTime: '2025-08-20T19:30',
  };
  const confirmed = {
    ...match,
    status: 'Confirmed' as const,
    proposedDates: [aProposedDate()],
    confirmedProposedDateId: 'proposed-date-1',
  };

  // One page title (ticket 21): one h1, and nothing else repeats it.
  function onlyH1(body: string): void {
    expect(body.match(/<h1/g)).toHaveLength(1);
    expect(body).not.toMatch(/<h[2-6][^>]*>Thun vs Ostermundigen/);
  }

  async function joinGet(
    session: Postponement,
    headers: Record<string, string> = {},
  ): Promise<string> {
    const app = createApp({
      params: { id: session.id, team: 'home' },
      queries: { token: TOKEN },
      headers,
    });
    await app.store.create(session);
    return (await handleJoinGet(app)).text();
  }

  test('pick/add player view: the match as the h1, the original date and the status beneath', async () => {
    const body = await joinGet(
      await seedSession({ ...match, status: 'Voting', proposedDates: [aProposedDate()] }),
    );

    expect(body).toContain(TITLE);
    expect(body).toContain(`<header class="edit-head">${CONTENT_H1}`);
    expect(body).toMatch(META);
    expect(body).toContain(NAME_STEPS);
    expect(body).toContain('<span id="site-title" hidden=""></span>');
    onlyH1(body);
  });

  test('pick/add player view re-rendered with an error keeps the head', async () => {
    const session = await seedSession({
      ...match,
      status: 'Voting',
      proposedDates: [aProposedDate()],
    });
    const app = createApp({
      params: { id: session.id, team: 'home' },
      queries: { token: TOKEN },
      body: {},
    });
    await app.store.create(session);

    const body = await (await handleJoinRegisterPost(app)).text();

    expect(body).toContain('Select your name or enter a new one');
    expect(body).toContain(TITLE);
    expect(body).toContain(CONTENT_H1);
    expect(body).toMatch(META);
    expect(body).toContain(NAME_STEPS);
    onlyH1(body);
  });

  test.each([
    ['2026-12-17T12:00', '<p>Wait until the organizer proposes dates.</p>'],
    ['2026-12-18T12:00', '<span id="status-chip">Status: Draft</span>'],
  ])(
    'Draft on %s, around the end of the Planning Window: every view shows %s',
    async (now, status) => {
      const session = await seedSession({
        ...match,
        originalMatchDateTime: '2026-11-20T19:30',
        status: 'Draft',
        players: [aPlayer()],
        proposedDates: [],
      });
      const app = createApp({
        params: { id: session.id, team: 'home' },
        queries: { token: TOKEN, playerId: 'player-1' },
        body: {},
        clock: zurichClockAt(now),
      });
      await app.store.create(session);

      expect(await (await handleJoinGet(app)).text()).toContain(status);
      expect(await (await handleJoinRegisterPost(app)).text()).toContain(status);
    },
  );

  test('no date in the poll: the status is plain text on the name step and the vote step', async () => {
    const session = await seedSession({
      ...match,
      status: 'Voting',
      players: [aPlayer()],
      proposedDates: [aProposedDate({ votable: false })],
    });
    const app = createApp({
      params: { id: session.id, team: 'home' },
      queries: { token: TOKEN, playerId: 'player-1' },
      body: {},
    });
    await app.store.create(session);

    for (const handler of [handleJoinGet, handleJoinRegisterPost, handleJoinVoteGet]) {
      expect(await (await handler(app)).text()).toContain(
        '<span id="status-chip">Status: Voting</span>',
      );
    }
  });

  test('pick/add player view, boosted: the head in main, the tab title and an empty header slot as a partial', async () => {
    const body = await joinGet(
      await seedSession({ ...match, status: 'Voting', proposedDates: [aProposedDate()] }),
      {
        'HX-Request': 'true',
      },
    );

    expect(body).not.toContain('<!DOCTYPE html>');
    expect(body).toContain(TITLE);
    expect(body).toContain(
      '<hx-partial hx-target="#site-title"><span id="site-title" hidden=""></span></hx-partial>',
    );
    expect(body).toContain(CONTENT_H1);
    expect(body).toMatch(META);
    onlyH1(body);
  });

  async function voteGet(headers: Record<string, string> = {}): Promise<string> {
    const session = await seedSession({
      ...match,
      status: 'Voting',
      players: [aPlayer()],
      proposedDates: [aProposedDate()],
    });
    const app = createApp({
      params: { id: session.id, team: 'home' },
      queries: { token: TOKEN, playerId: 'player-1' },
      headers,
    });
    await app.store.create(session);
    return (await handleJoinVoteGet(app)).text();
  }

  test('vote view: the same head as pick/add, the match as the h1, the original date and the status beneath', async () => {
    const body = await voteGet();

    expect(body).toContain(TITLE);
    expect(body).toContain(`<header class="edit-head">${CONTENT_H1}`);
    expect(body).toMatch(META);
    expect(body).toContain(VOTE_STEPS);
    expect(body).toContain('<span id="site-title" hidden=""></span>');
    expect(body).not.toContain(HEADER_H1);
    expect(body).toContain('<h2>Availability of Test Player</h2>');
    onlyH1(body);
  });

  test('vote view, HTMX save: only the vote region, the head stays untouched', async () => {
    const body = await voteGet({ 'HX-Request': 'true' });

    expect(body).toMatch(/^<div id="vote-region">/);
    expect(body).not.toContain('<h1');
    expect(body).not.toContain('edit-head');
  });

  test('Confirmed view: the confirmed date as the h1, the match beneath, no chip', async () => {
    const body = await joinGet(await seedSession({ ...confirmed, reopenCount: 1 }));

    expect(body).toContain(TITLE);
    expect(body).toMatch(CONFIRMED_H1);
    expect(body).toContain('<span>Originally We August 20 7:30');
    expect(body).toContain('<span class="muted">Times reopened: 1</span>');
    expect(body).not.toContain('status-chip');
    expect(body).not.toContain('Confirmed date:');
    expect(body).toContain('<span id="site-title" hidden=""></span>');
    onlyH1(body);
  });

  test('Confirmed view, boosted: the head in main, the tab title and an empty header slot as a partial', async () => {
    const body = await joinGet(await seedSession(confirmed), { 'HX-Request': 'true' });

    expect(body).not.toContain('<!DOCTYPE html>');
    expect(body).toContain(TITLE);
    expect(body).toContain(
      '<hx-partial hx-target="#site-title"><span id="site-title" hidden=""></span></hx-partial>',
    );
    expect(body).toMatch(CONFIRMED_H1);
    onlyH1(body);
  });
});
