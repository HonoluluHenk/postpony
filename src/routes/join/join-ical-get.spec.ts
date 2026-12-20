import { describe, expect, test } from 'vitest';
import { aConfirmedSession, aPlayer, aProposedDate, aSession } from '../../lib/__test-utils__/builders';
import { createApp } from '../../lib/__test-utils__/create-app';
import { unfoldedIcal } from '../../lib/__test-utils__/unfolded-ical';
import { hashPassword } from '../../lib/crypto-utils';
import { handleJoinIcalGet } from './join-ical-get';

const TOKEN = 'player-pw';

async function seedSession(
  overrides: Parameters<typeof aSession>[0] = {},
): Promise<ReturnType<typeof aSession>> {
  return aSession({
    homePlayerPasswordHash: await hashPassword(TOKEN),
    awayPlayerPasswordHash: await hashPassword(TOKEN),
    ...overrides,
  });
}

describe('handleJoinIcalGet', () => {
  test('throws 404 when the session does not exist', async () => {
    const app = createApp({params: {id: 'missing', team: 'home'}, queries: {token: TOKEN}});

    await expect(handleJoinIcalGet(app))
      .rejects
      .toThrow('Session not found');
  });

  test('throws 403 when the invitation token is wrong', async () => {
    const session = await seedSession();
    const app = createApp({params: {id: session.id, team: 'home'}, queries: {token: 'nope'}});
    await app.store.save(session, 0);

    await expect(handleJoinIcalGet(app))
      .rejects
      .toThrow('Invalid or missing invitation token.');
  });

  test('throws 400 when the team parameter is invalid', async () => {
    const session = await seedSession();
    const app = createApp({params: {id: session.id, team: 'spectators'}, queries: {token: TOKEN}});
    await app.store.save(session, 0);

    await expect(handleJoinIcalGet(app))
      .rejects
      .toThrow('Invalid team. Expected \'home\' or \'away\'.');
  });

  test('returns text/calendar with token only and no playerId required', async () => {
    const session = await seedSession({
      name: 'Thun vs Ostermundigen',
      proposedDates: [aProposedDate()],
    });
    const app = createApp({params: {id: session.id, team: 'home'}, queries: {token: TOKEN}});
    await app.store.save(session, 0);

    const response = await handleJoinIcalGet(app);

    expect(response.status)
      .toBe(200);
    expect(response.headers.get('Content-Type'))
      .toBe('text/calendar; charset=utf-8');
    expect(response.headers.get('Content-Disposition'))
      .toBe('attachment; filename="Thun vs Ostermundigen.ics"');

    const body = await response.text();
    expect(body)
      .toContain('BEGIN:VCALENDAR');
    expect(body)
      .toContain('BEGIN:VEVENT');
    expect(body)
      .toContain('X-ALT-DESC;FMTTYPE=text/html:');
    expect(body)
      .toContain('>Open the poll</a>');
  });

  test('embeds playerId in the URL property and every vote link when it matches a participant on the team', async () => {
    const session = await seedSession({
      proposedDates: [aProposedDate({id: 'date-a'})],
      players: [aPlayer({id: 'player-1', teamId: 'home'})],
    });
    const app = createApp({
      params: {id: session.id, team: 'home'},
      queries: {token: TOKEN, playerId: 'player-1'},
    });
    await app.store.save(session, 0);

    const response = await handleJoinIcalGet(app);
    const raw = await response.text();
    const body = raw.replace(/\r\n /g, '');

    expect(response.status)
      .toBe(200);
    expect(body)
      .toContain(`URL:https://game-scheduler.localhost:3000/join/${session.id}/home/vote?token=${TOKEN}&playerId=player-1`);
    expect(body)
      .toContain('playerId=player-1&vote-date-a=Yes');
    expect(body)
      .toContain('playerId=player-1&vote-date-a=IfNecessary');
    expect(body)
      .toContain('playerId=player-1&vote-date-a=No');

    const encoder = new TextEncoder();
    for (const line of raw.split('\r\n')) {
      expect(encoder.encode(line).length)
        .toBeLessThanOrEqual(75);
    }
  });

  test('degrades silently to an unpersonalized file when playerId is absent', async () => {
    const session = await seedSession({
      proposedDates: [aProposedDate({id: 'date-a'})],
      players: [aPlayer({id: 'player-1', teamId: 'home'})],
    });
    const app = createApp({
      params: {id: session.id, team: 'home'},
      queries: {token: TOKEN},
    });
    await app.store.save(session, 0);

    const response = await handleJoinIcalGet(app);
    const body = await unfoldedIcal(response);

    expect(response.status)
      .toBe(200);
    expect(body)
      .toContain('vote-date-a=Yes');
    expect(body)
      .not
      .toContain('playerId=');
  });

  test('degrades silently when playerId does not match any participant on the team', async () => {
    const session = await seedSession({
      proposedDates: [aProposedDate({id: 'date-a'})],
      players: [aPlayer({id: 'player-1', teamId: 'home'})],
    });
    const app = createApp({
      params: {id: session.id, team: 'home'},
      queries: {token: TOKEN, playerId: 'ghost'},
    });
    await app.store.save(session, 0);

    const response = await handleJoinIcalGet(app);
    const body = await unfoldedIcal(response);

    expect(response.status)
      .toBe(200);
    expect(body)
      .toContain('vote-date-a=Yes');
    expect(body)
      .not
      .toContain('playerId=');
  });

  test('names the poll, not the edit page, in the description while voting', async () => {
    const session = await seedSession({
      status: 'Voting',
      proposedDates: [aProposedDate({id: 'date-a'})],
    });
    const app = createApp({params: {id: session.id, team: 'away'}, queries: {token: TOKEN}});
    await app.store.save(session, 0);

    const body = await unfoldedIcal(await handleJoinIcalGet(app));

    expect(body)
      .toContain(`DESCRIPTION:Original match: \\nhttps://game-scheduler.localhost:3000/join/${session.id}/away/vote?token=${TOKEN}\\n`);
    expect(body)
      .not
      .toContain('/edit/');
  });

  test('holds only the confirmed date, without vote links, once Confirmed', async () => {
    const session = aConfirmedSession({
      awayPlayerPassword: TOKEN,
      awayPlayerPasswordHash: await hashPassword(TOKEN),
      confirmedProposedDateId: 'date-b',
      proposedDates: [aProposedDate({id: 'date-a'}), aProposedDate({id: 'date-b', accepted: true})],
      players: [aPlayer({id: 'player-1', teamId: 'away'})],
    });
    const app = createApp({
      params: {id: session.id, team: 'away'},
      queries: {token: TOKEN, playerId: 'player-1'},
    });
    await app.store.save(session, 0);

    const body = await unfoldedIcal(await handleJoinIcalGet(app));

    expect(body.match(/BEGIN:VEVENT/g))
      .toHaveLength(1);
    expect(body)
      .toContain('UID:date-b@postpony');
    expect(body)
      .toContain('STATUS:CONFIRMED');
    expect(body)
      .not
      .toContain('vote');
    expect(body)
      .not
      .toContain('/edit/');
    // The team's join page, with the team's own Player Password.
    const joinUrl = `https://game-scheduler.localhost:3000/join/${session.id}/away?token=${TOKEN}`;
    expect(body)
      .toContain(`URL:${joinUrl}\r\n`);
    expect(body)
      .toContain(`<a href="${joinUrl}">Open the postponement</a>`);
  });

  test('does not personalize a player belonging to the other team', async () => {
    const session = await seedSession({
      proposedDates: [aProposedDate({id: 'date-a'})],
      players: [aPlayer({id: 'away-1', teamId: 'away'})],
    });
    const app = createApp({
      params: {id: session.id, team: 'home'},
      queries: {token: TOKEN, playerId: 'away-1'},
    });
    await app.store.save(session, 0);

    const response = await handleJoinIcalGet(app);
    const body = await unfoldedIcal(response);

    expect(response.status)
      .toBe(200);
    expect(body)
      .not
      .toContain('playerId=away-1');
  });
});
