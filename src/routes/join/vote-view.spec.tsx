import { describe, expect, test } from 'vitest';
import {
  aPlayer,
  aProposedDate,
  aSession,
  aVenue,
  aVote,
  withoutVenueNumber,
} from '../../lib/__test-utils__/builders';
import { createApp } from '../../lib/__test-utils__/create-app';
import type { AppLocale } from '../../locales';
import { datePartsLine } from '../edit/id/proposed-dates-section';
import { renderConfirmedInfo, renderVoteStep } from './vote-view';

/** The visible texts of a piece of markup, one per element, with plain spaces. */
function texts(html: string): string[] {
  return html
    .replaceAll(/\s/g, ' ')
    .split(/<[^>]+>/)
    .filter((text) => text !== '');
}

/** The ids of the Venue chips on the page, in page order. */
function venueChipIds(html: string): string[] {
  return [...html.matchAll(/<button type="button" id="(venue-[^"]+)"/g)].map(([, id]) => id ?? '');
}

/** A Venue chip's accessible name and the lines of its popup; undefined when it is not on the page. */
function venueChip(html: string, id: string): { name: string; details: string[] } | undefined {
  const match = new RegExp(
    `<button type="button" id="${id}"[^>]*>(.*?)<i aria-hidden="true">.*?</button><div id="${id}-details"[^>]*>(.*?)</div>`,
  ).exec(html);
  return match
    ? { name: texts(match[1] ?? '').join(''), details: texts(match[2] ?? '') }
    : undefined;
}

describe('renderVoteStep date visibility', () => {
  test.each(['home', 'away'] as const)(
    '%s team sees every date when all are votable',
    async (team) => {
      const player = aPlayer({ teamId: team });
      const session = aSession({
        status: 'Voting',
        players: [player],
        proposedDates: [
          aProposedDate({ id: 'date-1', votable: true }),
          aProposedDate({ id: 'date-2', votable: true }),
        ],
      });
      const app = createApp();
      await app.store.create(session);

      const response = renderVoteStep(app, {
        session,
        team,
        token: 'token',
        player,
      });
      const body = await response.text();

      expect(body).toContain('name="vote-date-1"');
      expect(body).toContain('name="vote-date-2"');
    },
  );

  test.each(['home', 'away'] as const)(
    'hides a closed date from the %s team poll',
    async (team) => {
      const player = aPlayer({ teamId: team });
      const session = aSession({
        status: 'Voting',
        players: [player],
        proposedDates: [
          aProposedDate({ id: 'date-1', votable: true }),
          aProposedDate({ id: 'date-2', votable: false }),
        ],
      });
      const app = createApp();
      await app.store.create(session);

      const response = renderVoteStep(app, {
        session,
        team,
        token: 'token',
        player,
      });
      const body = await response.text();

      expect(body).toContain('name="vote-date-1"');
      expect(body).not.toContain('name="vote-date-2"');
    },
  );

  test.each(['home', 'away'] as const)(
    'renders the empty-state hint for the %s team when no dates are votable',
    async (team) => {
      const player = aPlayer({ teamId: team });
      const session = aSession({
        status: 'Draft',
        players: [player],
        proposedDates: [aProposedDate({ votable: false })],
      });
      const app = createApp();
      await app.store.create(session);

      const response = renderVoteStep(app, {
        session,
        team,
        token: 'token',
        player,
      });
      const body = await response.text();

      expect(body).toContain('No dates have been proposed yet');
      expect(body).not.toContain('name="vote-');
      expect(body).not.toContain('Vote summary');
    },
  );
});

describe('renderVoteStep', () => {
  test('renders the vote form with the current vote checked and the shared tally at its heading levels', async () => {
    const player = aPlayer({ id: 'player-1', name: 'Alice' });
    const session = aSession({
      status: 'Voting',
      players: [player],
      proposedDates: [aProposedDate({ votable: true })],
      votes: [aVote({ participantId: 'player-1', proposedDateId: 'proposed-date-1', type: 'Yes' })],
    });
    const app = createApp();
    await app.store.create(session);

    const response = renderVoteStep(app, {
      session,
      team: 'home',
      token: 'token',
      player,
      updated: true,
    });
    const body = await response.text();

    expect(body).toContain(
      '<div id="vote-status" class="vote-status" role="status"><p>Votes saved</p></div>',
    );
    expect(body).toContain('name="vote-proposed-date-1"');
    expect(body).toContain('value="Yes" checked=""');
    expect(body).toContain('<h3 id="vote-summary-title">Vote summary</h3>');
  });

  test('carries an empty status before the first save, so a later message is announced', async () => {
    const player = aPlayer();
    const session = aSession({
      status: 'Voting',
      players: [player],
      proposedDates: [aProposedDate({ votable: true })],
    });
    const app = createApp();
    await app.store.create(session);

    const response = renderVoteStep(app, { session, team: 'home', token: 'token', player });

    expect(await response.text()).toContain(
      '<div id="vote-status" class="vote-status" role="status"></div>',
    );
  });

  test('both vote forms show the small loading indicator, which a screen reader does not announce', async () => {
    const player = aPlayer();
    const session = aSession({
      status: 'Voting',
      players: [player],
      proposedDates: [aProposedDate({ votable: true })],
    });
    const app = createApp();
    await app.store.create(session);

    const response = renderVoteStep(app, { session, team: 'home', token: 'token', player });
    const body = await response.text();

    expect(body.match(/<form[^>]* hx-indicator="#vote-saving"/g)).toHaveLength(2);
    expect(body).toContain(
      '<div id="vote-saving" class="vote-status vote-saving" aria-hidden="true">',
    );
  });

  test('names the match in the page heading and leads the section with whose availability it is', async () => {
    const player = aPlayer({ id: 'player-1', name: 'Alice' });
    const session = aSession({
      status: 'Voting',
      players: [player],
      proposedDates: [aProposedDate({ votable: true })],
    });
    const app = createApp();
    await app.store.create(session);

    const response = renderVoteStep(app, {
      session,
      team: 'home',
      token: 'token',
      player,
    });
    const body = await response.text();

    // the join head's <h1> names the match…
    expect(body).toContain('<header class="edit-head"><h1>Home Team vs Guest Team</h1>');
    // …and the in-article heading is a distinct informant, not a duplicate.
    expect(body).toContain('<h2>Availability of Alice</h2>');
  });

  test('shows a team name in the match-up as typed, escaped once', async () => {
    const player = aPlayer();
    const session = aSession({ status: 'Voting', homeTeam: 'A$&B <1>', players: [player] });
    const app = createApp();
    await app.store.create(session);

    const response = renderVoteStep(app, { session, team: 'home', token: 'token', player });

    expect(await response.text()).toContain('<h1>A$&amp;B &lt;1&gt; vs Guest Team</h1>');
  });

  test('names the Participant in the German section heading under the match title', async () => {
    const player = aPlayer({ id: 'player-1', name: 'Alice' });
    const session = aSession({
      status: 'Voting',
      players: [player],
      proposedDates: [aProposedDate({ votable: true })],
    });
    const app = createApp({ locale: 'de-CH' });
    await app.store.create(session);

    const response = renderVoteStep(app, {
      session,
      team: 'home',
      token: 'token',
      player,
    });
    const body = await response.text();

    expect(body).toContain('<header class="edit-head"><h1>Home Team gegen Guest Team</h1>');
    expect(body).toContain('<h2>Verfügbarkeit von Alice</h2>');
  });

  test('shows the Participant name in the heading as typed, escaped once', async () => {
    const player = aPlayer({ name: 'A$&B <b>1</b>' });
    const session = aSession({ status: 'Voting', players: [player] });
    const app = createApp();
    await app.store.create(session);

    const response = renderVoteStep(app, { session, team: 'home', token: 'token', player });

    expect(await response.text()).toContain(
      '<h2>Availability of A$&amp;B &lt;b&gt;1&lt;/b&gt;</h2>',
    );
  });

  test('renders the set-all button group above the date fieldsets', async () => {
    const player = aPlayer({ id: 'player-1', name: 'Alice' });
    const session = aSession({
      status: 'Voting',
      players: [player],
      proposedDates: [
        aProposedDate({ id: 'date-1', votable: true }),
        aProposedDate({ id: 'date-2', votable: true }),
      ],
    });
    const app = createApp();
    await app.store.create(session);

    const response = renderVoteStep(app, {
      session,
      team: 'home',
      token: 'token',
      player,
    });
    const body = await response.text();

    expect(body).toContain('<legend>Set all</legend>');
    // The accessible name says what the button does; the visible text stays short.
    expect(body).toContain('aria-label="Set all: Yes"');
    expect(body).toContain('aria-label="Set all: If necessary"');
    expect(body).toContain('aria-label="Set all: No"');
    expect(body.indexOf('aria-label="Set all: Yes"')).toBeLessThan(
      body.indexOf('name="vote-date-1"'),
    );
    // Secondary actions: bordered, never a filled button (one filled button per view).
    expect(body.match(/class="button border" id="set-all-/g)).toHaveLength(3);
  });

  test.each([
    ['en-US', 'Yes', 'If necessary', 'No'],
    ['de-CH', 'Ja', 'Notfalls', 'Nein'],
  ] as const)(
    'title-cases the middle choice between the yes and no radio labels for %s',
    async (locale, yes, ifNecessary, no) => {
      const player = aPlayer({ id: 'player-1', name: 'Alice' });
      const session = aSession({
        status: 'Voting',
        players: [player],
        proposedDates: [aProposedDate({ id: 'date-1', votable: true })],
      });
      const app = createApp({ locale });
      await app.store.create(session);

      const response = renderVoteStep(app, { session, team: 'home', token: 'token', player });
      const body = await response.text();

      // Only the label copy is title-cased; the stored/sent value stays PascalCase.
      expect(body).toContain('value="IfNecessary"');
      expect(body).toContain(`<span>${yes}</span>`);
      expect(body).toContain(`<span>${ifNecessary}</span>`);
      expect(body).toContain(`<span>${no}</span>`);
      expect(body.indexOf(`<span>${ifNecessary}</span>`)).toBeGreaterThan(
        body.indexOf(`<span>${yes}</span>`),
      );
      expect(body.indexOf(`<span>${ifNecessary}</span>`)).toBeLessThan(
        body.indexOf(`<span>${no}</span>`),
      );
    },
  );

  test('omits the set-all group when no date is votable', async () => {
    const player = aPlayer({ id: 'player-1', name: 'Alice' });
    const session = aSession({
      status: 'Voting',
      players: [player],
      proposedDates: [aProposedDate({ votable: false })],
    });
    const app = createApp();
    await app.store.create(session);

    const response = renderVoteStep(app, {
      session,
      team: 'home',
      token: 'token',
      player,
    });
    const body = await response.text();

    expect(body).not.toContain('Set all');
  });

  test('explains each yes/no/if-necessary choice in a tooltip on both the set-all buttons and the radios', async () => {
    const player = aPlayer({ id: 'player-1', name: 'Alice' });
    const session = aSession({
      status: 'Voting',
      players: [player],
      proposedDates: [aProposedDate({ id: 'date-1', votable: true })],
    });
    const app = createApp();
    await app.store.create(session);

    const response = renderVoteStep(app, {
      session,
      team: 'home',
      token: 'token',
      player,
    });
    const body = await response.text();

    for (const text of [
      'Yes, I have time',
      'I don&#39;t have time',
      'I&#39;ll make it work if needed',
    ]) {
      expect(body).toContain(text);
    }
    expect(body).toContain('aria-describedby="set-all-yes-tooltip"');
    expect(body).toContain('id="set-all-ifnecessary-tooltip"');
    expect(body).toContain('role="tooltip"');
    expect(body).toContain('aria-describedby="vote-yes-date-1-tooltip"');
    expect(body).toContain('id="vote-no-date-1-tooltip"');
  });

  test('posts the vote as an HTMX swap of #vote-region', async () => {
    const player = aPlayer({ id: 'player-1', name: 'Alice' });
    const session = aSession({
      status: 'Voting',
      players: [player],
      proposedDates: [aProposedDate({ id: 'date-1', votable: true })],
    });
    const app = createApp();
    await app.store.create(session);

    const response = renderVoteStep(app, {
      session,
      team: 'home',
      token: 'token',
      player,
    });
    const body = await response.text();

    expect(body).toContain('<div id="vote-region">');
    expect(body).toContain(
      'hx-post="/join/test-session/home/vote?playerId=player-1&amp;token=token"',
    );
    expect(body).toContain('hx-target="#vote-region"');
  });

  test('offers a no-JS submit control that posts the raw radio form', async () => {
    const player = aPlayer({ id: 'player-1', name: 'Alice' });
    const session = aSession({
      status: 'Voting',
      players: [player],
      proposedDates: [aProposedDate({ id: 'date-1', votable: true })],
    });
    const app = createApp();
    await app.store.create(session);

    const response = renderVoteStep(app, {
      session,
      team: 'home',
      token: 'token',
      player,
    });
    const body = await response.text();

    // No restored choices on reload: ui.js would take them for unsaved ones.
    expect(body).toMatch(/<form id="vote-form" method="post"[^>]* autocomplete="off"/);
    // The form already posts natively; the <noscript> control gives a scriptless
    // browser a submit device without ever existing for JS users.
    expect(body).toContain('method="post"');
    expect(body).toContain(
      'action="/join/test-session/home/vote?playerId=player-1&amp;token=token"',
    );
    expect(body).toContain('<noscript>');
    expect(body).toContain('<button type="submit" class="button no-margin">Save votes</button>');
    // The control sits inside the vote form, after the htmx wiring and before </form>.
    expect(body.indexOf('<noscript>')).toBeGreaterThan(
      body.indexOf('hx-post="/join/test-session/home/vote'),
    );
    expect(body.indexOf('<button type="submit"')).toBeLessThan(body.lastIndexOf('</form>'));
  });

  test.each([
    ['en-US', 'Save votes'],
    ['de-CH', 'Stimmen speichern'],
  ] as const)('labels the no-JS save control in %s', async (locale, label) => {
    const player = aPlayer({ id: 'player-1', name: 'Alice' });
    const session = aSession({
      status: 'Voting',
      players: [player],
      proposedDates: [aProposedDate({ votable: true })],
    });
    const app = createApp({ locale });
    await app.store.create(session);

    const response = renderVoteStep(app, {
      session,
      team: 'home',
      token: 'token',
      player,
    });
    const body = await response.text();

    expect(body).toContain(`>${label}</button>`);
  });

  test('renders just the vote region for an HTMX request', async () => {
    const player = aPlayer({ id: 'player-1', name: 'Alice' });
    const session = aSession({
      status: 'Voting',
      players: [player],
      proposedDates: [aProposedDate({ id: 'date-1', votable: true })],
    });
    const app = createApp({ headers: { 'HX-Request': 'true' } });
    await app.store.create(session);

    const response = renderVoteStep(app, {
      session,
      team: 'home',
      token: 'token',
      player,
    });
    const body = await response.text();

    expect(body).toContain('<div id="vote-region">');
    expect(body).toContain('name="vote-date-1"');
    expect(body).not.toContain('<!DOCTYPE html>');
    expect(body).not.toContain('id="main-content"');
  });

  test('asks HTMX to refresh the page when a partial save finds the session confirmed', async () => {
    const player = aPlayer();
    const session = aSession({
      status: 'Confirmed',
      confirmedProposedDateId: 'proposed-date-1',
      players: [player],
      proposedDates: [aProposedDate()],
    });
    const app = createApp({ headers: { 'HX-Request': 'true' } });
    await app.store.create(session);

    const response = renderVoteStep(app, {
      session,
      team: 'home',
      token: 'token',
      player,
    });

    expect(response.headers.get('HX-Refresh')).toBe('true');
    expect(await response.text()).toContain('Voting is closed');
  });

  test('asks HTMX to refresh the page when a partial save finds no date left, so the Status loses its steps', async () => {
    const player = aPlayer();
    const session = aSession({
      status: 'Voting',
      players: [player],
      proposedDates: [aProposedDate({ votable: false })],
    });
    const app = createApp({ headers: { 'HX-Request': 'true' } });
    await app.store.create(session);

    const response = renderVoteStep(app, { session, team: 'home', token: 'token', player });

    expect(response.headers.get('HX-Refresh')).toBe('true');
  });

  test('renders the votable dates chronologically and keeps the results table aligned', async () => {
    const player = aPlayer({ id: 'player-1', name: 'Alice' });
    const session = aSession({
      status: 'Voting',
      players: [player],
      proposedDates: [
        aProposedDate({ id: 'date-later', dateTimeRange: { start: '2026-09-12T18:00' } }),
        aProposedDate({ id: 'date-earlier', dateTimeRange: { start: '2026-09-05T18:00' } }),
      ],
      votes: [
        aVote({
          id: 'vote-1',
          proposedDateId: 'date-earlier',
          participantId: 'player-1',
          type: 'Yes',
        }),
        aVote({
          id: 'vote-2',
          proposedDateId: 'date-later',
          participantId: 'player-1',
          type: 'IfNecessary',
        }),
      ],
    });
    const app = createApp();
    await app.store.create(session);

    const response = renderVoteStep(app, {
      session,
      team: 'home',
      token: 'token',
      player,
    });
    const body = await response.text();

    const earlier = datePartsLine('2026-09-05T18:00', 'en-US');
    const later = datePartsLine('2026-09-12T18:00', 'en-US');

    const earlierRadio = body.indexOf('name="vote-date-earlier"');
    const laterRadio = body.indexOf('name="vote-date-later"');
    expect(earlierRadio).toBeGreaterThan(0);
    expect(laterRadio).toBeGreaterThan(earlierRadio);

    expect(body.indexOf(`>${earlier}</td>`)).toBeLessThan(body.indexOf(`>${later}</td>`));
  });

  test('renders the confirmed-info view when the session is Confirmed', async () => {
    const player = aPlayer();
    const session = aSession({
      status: 'Confirmed',
      confirmedProposedDateId: 'proposed-date-1',
      reopenCount: 1,
      players: [player],
      proposedDates: [aProposedDate()],
    });
    const app = createApp();
    await app.store.create(session);

    const response = renderVoteStep(app, {
      session,
      team: 'home',
      token: 'token',
      player,
    });
    const body = await response.text();

    expect(body).toMatch(
      /<h1>Mo September 1 8:00\sPM 2025<\/h1><p class="edit-head-matchup">Home Team vs Guest Team<\/p>/,
    );
    expect(body).toContain('Voting is closed');
    expect(body).not.toContain('name="vote-');
  });

  test.each([
    ['en-US', /Mo September 1 8:00\sPM 2025/],
    ['de-CH', /Mo 1\. September 20:00 2025/],
  ] as const)(
    '%s: rows and summary use the Organizer date-row format, like the head',
    async (locale, format) => {
      const player = aPlayer();
      const session = aSession({
        status: 'Voting',
        players: [player],
        originalMatchDateTime: '2025-08-25T20:00',
        proposedDates: [aProposedDate({ dateTimeRange: { start: '2025-09-01T20:00' } })],
      });
      const app = createApp({ locale });
      await app.store.create(session);

      const body = await renderVoteStep(app, {
        session,
        team: 'home',
        token: 'token',
        player,
      }).text();

      expect(body).toMatch(new RegExp(`<legend>${format.source}`));
      expect(body).toMatch(new RegExp(`<td>${format.source}</td>`));
      expect(body).not.toMatch(/01\.09\.2025|Sep 1, 2025/);
    },
  );

  test('renders the export-calendar link when votable dates exist', async () => {
    const player = aPlayer({ id: 'player-1', name: 'Alice' });
    const session = aSession({
      status: 'Voting',
      players: [player],
      proposedDates: [aProposedDate({ votable: true })],
    });
    const app = createApp();
    await app.store.create(session);

    const response = renderVoteStep(app, {
      session,
      team: 'home',
      token: 'token',
      player,
    });
    const body = await response.text();

    expect(body).toContain(
      'href="https://game-scheduler.localhost:3000/join/test-session/home/calendar.ics?token=token&amp;playerId=player-1"',
    );
    expect(body).toContain('Export as calendar (.ics)');
  });

  test('hides the export-calendar link when no date is votable', async () => {
    const player = aPlayer({ id: 'player-1', name: 'Alice' });
    const session = aSession({
      status: 'Voting',
      players: [player],
      proposedDates: [aProposedDate({ votable: false })],
    });
    const app = createApp();
    await app.store.create(session);

    const response = renderVoteStep(app, {
      session,
      team: 'home',
      token: 'token',
      player,
    });
    const body = await response.text();

    expect(body).not.toContain('/join/test-session/home/calendar.ics');
  });

  test('places the one switch-participant link between the heading and the vote region', async () => {
    const player = aPlayer({ id: 'player-1', name: 'Alice' });
    const session = aSession({
      status: 'Voting',
      players: [player],
      proposedDates: [aProposedDate({ votable: true })],
    });
    const app = createApp();
    await app.store.create(session);

    const response = renderVoteStep(app, {
      session,
      team: 'home',
      token: 'token',
      player,
    });
    const body = await response.text();

    expect(body).toContain('Not you? Vote as someone else');
    expect(body).toContain('href="/join/test-session/home?token=token"');
    expect(body).toContain("removeItem('postpony-player-test-session-home')");
    // Heading and link sit outside #vote-region, so an HTMX vote save never replaces them.
    const link = body.indexOf('Not you? Vote as someone else');
    expect(link).toBeGreaterThan(body.indexOf('<h2>Availability of Alice</h2>'));
    expect(link).toBeLessThan(body.indexOf('id="vote-region"'));
    expect(body.match(/Not you\? Vote as someone else/g)).toHaveLength(1);
  });

  test('names the Participant and offers the switch when the poll holds no date', async () => {
    const player = aPlayer({ name: 'Alice' });
    const session = aSession({ status: 'Voting', players: [player], proposedDates: [] });
    const app = createApp();
    await app.store.create(session);

    const response = renderVoteStep(app, { session, team: 'home', token: 'token', player });
    const body = await response.text();

    expect(body).toContain('No dates have been proposed yet');
    expect(body).toContain('<h2>Availability of Alice</h2>');
    expect(body).toContain('Not you? Vote as someone else');
  });

  test('omits the heading and the switch-participant link from the HTMX vote-region partial', async () => {
    const player = aPlayer({ id: 'player-1', name: 'Alice' });
    const session = aSession({
      status: 'Voting',
      players: [player],
      proposedDates: [aProposedDate({ votable: true })],
    });
    const app = createApp({ headers: { 'HX-Request': 'true' } });
    await app.store.create(session);

    const response = renderVoteStep(app, {
      session,
      team: 'home',
      token: 'token',
      player,
    });
    const body = await response.text();

    expect(body).toContain('id="vote-region"');
    expect(body).not.toContain('Alice');
    expect(body).not.toContain('Not you? Vote as someone else');
  });

  test('names no Participant and renders no switch-participant link once the session is Confirmed', async () => {
    const player = aPlayer({ id: 'player-1', name: 'Alice' });
    const session = aSession({
      status: 'Confirmed',
      confirmedProposedDateId: 'proposed-date-1',
      players: [player],
      proposedDates: [aProposedDate()],
    });
    const app = createApp();
    await app.store.create(session);

    const response = renderVoteStep(app, {
      session,
      team: 'home',
      token: 'token',
      player,
    });
    const body = await response.text();

    expect(body).toContain('Voting is closed');
    expect(body).not.toContain('Alice');
    expect(body).not.toContain('Not you? Vote as someone else');
  });
});

describe('renderVoteStep removal test', () => {
  test.each([
    [
      'en-US',
      [
        'Here you can state',
        'means you are available',
        'You can change your answers',
        'Hint:',
        'calendar file (.ics) and import',
        '<legend>Set all:',
      ],
      ['Availability of Alice', 'Not you? Vote as someone else'],
    ],
    [
      'de-CH',
      [
        'Hier kannst du',
        'bedeutet, dass du verfügbar bist',
        'Du kannst deine Antworten',
        'Tipp:',
        'Lade die Kalenderdatei',
        'umstellen:</legend>',
      ],
      ['Verfügbarkeit von Alice', 'Nicht du? Als jemand anderes abstimmen'],
    ],
  ] as const)(
    '%s: no intro, glossary or hint text, only Switch Participant between the heading and the vote region, and the set-all legend ends without a colon',
    async (locale, gone, between) => {
      const player = aPlayer({ id: 'player-1', name: 'Alice' });
      const session = aSession({
        status: 'Voting',
        players: [player],
        proposedDates: [aProposedDate({ votable: true })],
      });
      const app = createApp({ locale });
      await app.store.create(session);

      const body = await renderVoteStep(app, {
        session,
        team: 'home',
        token: 'token',
        player,
      }).text();

      for (const text of gone) {
        expect(body).not.toContain(text);
      }
      // Only the switch-participant control stands between the heading and the vote region.
      const heading = body.slice(body.indexOf('<h2>'), body.indexOf('<div id="vote-region">'));
      expect(texts(heading.replaceAll(/<script>.*?<\/script>/gs, ''))).toEqual(between);
    },
  );
});

describe('renderVoteStep hides clash info', () => {
  test('renders no Clash chips for a date with home and away clashes', async () => {
    const player = aPlayer();
    const session = aSession({
      status: 'Voting',
      homeTeamIdentity: { championship: 'MTTV 2026/27', group: '1. Liga', teamtable: 't1' },
      guestTeamIdentity: { championship: 'MTTV 2026/27', group: '1. Liga', teamtable: 't2' },
      players: [player],
      proposedDates: [
        aProposedDate({
          votable: true,
          clashes: {
            home: [{ opponent: 'Thun', start: '2025-09-01T17:00' }],
            away: [{ opponent: 'Burgdorf', start: '2025-09-01T21:30' }],
          },
        }),
      ],
    });
    const app = createApp();
    await app.store.create(session);

    const response = renderVoteStep(app, {
      session,
      team: 'home',
      token: 'token',
      player,
    });
    const body = await response.text();

    expect(body).not.toContain('Home: 5:00 PM vs Thun');
    expect(body).not.toContain('Away: 9:30 PM vs Burgdorf');
    // The head's h1 names the match ("Home Team vs Guest Team"); no clash line in the vote region.
    expect(body.slice(body.indexOf('<div id="vote-region"'))).not.toContain('vs ');
  });

  test('renders no clean-check chip when a check ran clean', async () => {
    const player = aPlayer();
    const session = aSession({
      status: 'Voting',
      homeTeamIdentity: { championship: 'MTTV 2026/27', group: '1. Liga', teamtable: 't1' },
      guestTeamIdentity: { championship: 'MTTV 2026/27', group: '1. Liga', teamtable: 't2' },
      players: [player],
      proposedDates: [
        aProposedDate({
          votable: true,
          clashes: { home: [], away: [] },
        }),
      ],
    });
    const app = createApp();
    await app.store.create(session);

    const response = renderVoteStep(app, {
      session,
      team: 'home',
      token: 'token',
      player,
    });
    const body = await response.text();

    expect(body).not.toContain('No other matches');
  });

  test('renders no "not checked" chip for a hand-entered match without team identities', async () => {
    const player = aPlayer();
    const session = aSession({
      status: 'Voting',
      players: [player],
      proposedDates: [aProposedDate({ votable: true })],
    });
    const app = createApp();
    await app.store.create(session);

    const response = renderVoteStep(app, {
      session,
      team: 'home',
      token: 'token',
      player,
    });
    const body = await response.text();

    expect(body).not.toContain('Not checked');
  });

  test('a clashing date the organizer re-enabled still renders its vote radios', async () => {
    const player = aPlayer();
    const session = aSession({
      status: 'Voting',
      homeTeamIdentity: { championship: 'MTTV 2026/27', group: '1. Liga', teamtable: 't1' },
      guestTeamIdentity: { championship: 'MTTV 2026/27', group: '1. Liga', teamtable: 't2' },
      players: [player],
      proposedDates: [
        aProposedDate({
          votable: true,
          clashes: { home: [{ opponent: 'Thun', start: '2025-09-01T17:00' }], away: [] },
        }),
      ],
    });
    const app = createApp();
    await app.store.create(session);

    const response = renderVoteStep(app, {
      session,
      team: 'home',
      token: 'token',
      player,
    });
    const body = await response.text();

    expect(body).toContain('name="vote-proposed-date-1"');
    expect(body).toContain('value="Yes"');
    expect(body).toContain('value="IfNecessary"');
    expect(body).toContain('value="No"');
  });
});

describe('renderVoteStep Venue chip', () => {
  const thun = { homeTeam: 'Thun II', opponent: 'Port', start: '2026-09-01T19:00' };
  const bern = { homeTeam: 'Thun III', opponent: 'Bern', start: '2026-09-01T20:15' };

  /** The vote page with one Proposed Date, on Tuesday, September 1 2026. */
  async function votePage(options: {
    venues?: ReturnType<typeof aVenue>[];
    date?: Parameters<typeof aProposedDate>[0];
    locale?: AppLocale;
  }): Promise<string> {
    const player = aPlayer();
    const session = aSession({
      status: 'Voting',
      venues: options.venues ?? [],
      players: [player],
      proposedDates: [
        aProposedDate({
          id: 'date-1',
          dateTimeRange: { start: '2026-09-01T20:00' },
          ...options.date,
        }),
      ],
    });
    const app = createApp(options.locale === undefined ? {} : { locale: options.locale });
    await app.store.create(session);
    return renderVoteStep(app, { session, team: 'home', token: 'token', player }).text();
  }

  test('opens a quiet Venue to its full name and address only', async () => {
    const body = await votePage({ venues: [aVenue()] });

    expect(venueChip(body, 'venue-week-2026-W36')).toEqual({
      name: '(1) Turnhalle orange · Week 36',
      details: [
        'Turnhalle orange, UG, Schule Dennigkofen',
        'Dennigkofenweg 169',
        '3072 Ostermundigen',
      ],
    });
  });

  test('lists the other home Matches of a busy Venue under its address', async () => {
    const body = await votePage({
      venues: [aVenue()],
      date: { venueOccupancy: { count: 2, matches: [thun, bern] } },
    });

    expect(venueChip(body, 'venue-date-1')).toEqual({
      name: '(1) Turnhalle orange, 2 other matches · Tu September 1 8:00 PM 2026',
      details: [
        'Turnhalle orange, UG, Schule Dennigkofen',
        'Dennigkofenweg 169',
        '3072 Ostermundigen',
        'Other home matches here around this time',
        '7:00 PM Thun II vs Port',
        '8:15 PM Thun III vs Bern',
      ],
    });
  });

  test('names and lists the Matches in German', async () => {
    const body = await votePage({
      venues: [aVenue()],
      date: { venueOccupancy: { count: 2, matches: [thun, bern] } },
      locale: 'de-CH',
    });

    const chip = venueChip(body, 'venue-date-1');
    expect(chip?.name).toBe('(1) Turnhalle orange, 2 weitere Spiele · Di 1. September 20:00 2026');
    expect(chip?.details.slice(3)).toEqual([
      'Weitere Heimspiele in dieser Halle um diese Zeit',
      '19:00 Thun II gegen Port',
      '20:15 Thun III gegen Bern',
    ]);
  });

  test('lists a Match from a snapshot without the home team, and one without a time', async () => {
    const body = await votePage({
      venues: [aVenue()],
      date: {
        venueOccupancy: {
          count: 2,
          matches: [
            { opponent: 'Port', start: '2026-09-01T19:00' },
            { ...bern, start: '2026-09-01' },
          ],
        },
      },
    });

    expect(venueChip(body, 'venue-date-1')?.details.slice(4)).toEqual([
      '7:00 PM vs Port',
      'Thun III vs Bern, time not set',
    ]);
  });

  test('counts a single other home Match in the singular', async () => {
    const body = await votePage({
      venues: [aVenue()],
      date: { venueOccupancy: { count: 1, matches: [thun] } },
    });

    expect(venueChip(body, 'venue-date-1')?.name).toMatch(
      /^\(1\) Turnhalle orange, 1 other match · /,
    );
  });

  test.each([
    [
      'no address',
      { address: '' },
      ['Turnhalle orange, UG, Schule Dennigkofen', '3072 Ostermundigen'],
    ],
    [
      'no postal code',
      { postalCode: '' },
      ['Turnhalle orange, UG, Schule Dennigkofen', 'Dennigkofenweg 169', 'Ostermundigen'],
    ],
    [
      'the name alone',
      { address: '', postalCode: '', city: '' },
      ['Turnhalle orange, UG, Schule Dennigkofen'],
    ],
  ] as const)('shows what is known of a Venue with %s', async (_case, overrides, details) => {
    const body = await votePage({ venues: [aVenue(overrides)] });

    expect(venueChip(body, 'venue-week-2026-W36')?.details).toEqual(details);
  });

  test('names a Venue known by its name alone as plain text: there is nothing to open', async () => {
    const body = await votePage({
      venues: [
        aVenue({ name: 'Halle', shortName: 'Halle', address: '', postalCode: '', city: '' }),
      ],
    });

    expect(body).toContain('<span class="chip-text">(1) Halle</span>');
    expect(venueChipIds(body)).toEqual([]);
  });

  test('uses the full name of a Venue stored before short names existed', async () => {
    const body = await votePage({ venues: [aVenue({ shortName: '' })] });

    expect(venueChip(body, 'venue-week-2026-W36')?.name).toBe(
      '(1) Turnhalle orange, UG, Schule Dennigkofen · Week 36',
    );
  });

  test.each([
    ['en-US', 'Venue 1'],
    ['de-CH', 'Halle 1'],
  ] as const)('%s: names an unknown quiet Venue as plain text', async (locale, text) => {
    const body = await votePage({ locale });

    expect(body).toContain(`<span class="chip-text">${text}</span>`);
    expect(venueChipIds(body)).toEqual([]);
  });

  test('opens an unknown busy Venue to its Matches, without an address', async () => {
    const body = await votePage({
      date: { venueOccupancy: { count: 2, matches: [thun, bern] } },
    });

    expect(venueChip(body, 'venue-date-1')).toEqual({
      name: 'Venue 1, 2 other matches · Tu September 1 8:00 PM 2026',
      details: [
        'Other home matches here around this time',
        '7:00 PM Thun II vs Port',
        '8:15 PM Thun III vs Bern',
      ],
    });
  });

  test('shows no count for a Venue that was never checked or has no other home Matches', async () => {
    const unchecked = await votePage({ venues: [aVenue()] });
    const clear = await votePage({
      venues: [aVenue()],
      date: { venueOccupancy: { count: 0, matches: [] } },
    });

    for (const body of [unchecked, clear]) {
      expect(body).not.toMatch(/other match|not checked/i);
    }
  });
});

describe('renderConfirmedInfo', () => {
  test('leads with the confirmed date and hides the reopen count when it is zero', async () => {
    const session = aSession({
      status: 'Confirmed',
      confirmedProposedDateId: 'proposed-date-1',
      proposedDates: [aProposedDate()],
    });
    const app = createApp();

    const response = renderConfirmedInfo(app, session, { team: 'home', token: 'token' });
    const body = await response.text();

    expect(body).toMatch(/<h1>Mo September 1 8:00\sPM 2025<\/h1>/);
    expect(body).not.toContain('Times reopened');
  });

  test('renders the export-calendar link when votable dates remain', async () => {
    const session = aSession({
      status: 'Confirmed',
      confirmedProposedDateId: 'proposed-date-1',
      proposedDates: [aProposedDate()],
    });
    const app = createApp();

    const response = renderConfirmedInfo(app, session, { team: 'home', token: 'token' });
    const body = await response.text();

    // The view's one action: filled, on the content's left edge.
    expect(body).toContain(
      '<a class="button no-margin" href="https://game-scheduler.localhost:3000/join/test-session/home/calendar.ics?token=token"',
    );
    expect(body).toContain('Export as calendar (.ics)');
  });

  test('appends the identified playerId to the export-calendar link', async () => {
    const session = aSession({
      status: 'Confirmed',
      confirmedProposedDateId: 'proposed-date-1',
      proposedDates: [aProposedDate()],
    });
    const app = createApp();

    const response = renderConfirmedInfo(app, session, {
      team: 'home',
      token: 'token',
      playerId: 'player-1',
    });
    const body = await response.text();

    expect(body).toContain(
      'href="https://game-scheduler.localhost:3000/join/test-session/home/calendar.ics?token=token&amp;playerId=player-1"',
    );
  });

  test('renderVoteStep echoes the identified playerId on the confirmed-info export link', async () => {
    const player = aPlayer({ id: 'player-1' });
    const session = aSession({
      status: 'Confirmed',
      confirmedProposedDateId: 'proposed-date-1',
      players: [player],
      proposedDates: [aProposedDate()],
    });
    const app = createApp();
    await app.store.create(session);

    const response = renderVoteStep(app, {
      session,
      team: 'home',
      token: 'token',
      player,
    });
    const body = await response.text();

    expect(body).toContain('Voting is closed');
    expect(body).toContain(
      'href="https://game-scheduler.localhost:3000/join/test-session/home/calendar.ics?token=token&amp;playerId=player-1"',
    );
  });

  test('hides the export-calendar link when no date is votable', async () => {
    const session = aSession({
      status: 'Confirmed',
      confirmedProposedDateId: 'proposed-date-1',
      proposedDates: [aProposedDate({ votable: false })],
    });
    const app = createApp();

    const response = renderConfirmedInfo(app, session, { team: 'home', token: 'token' });
    const body = await response.text();

    expect(body).not.toContain('/join/test-session/home/calendar.ics');
  });

  test('hides the export-calendar link when the confirmed date is hidden, other dates still votable', async () => {
    const session = aSession({
      status: 'Confirmed',
      confirmedProposedDateId: 'date-confirmed',
      proposedDates: [
        aProposedDate({ id: 'date-confirmed', votable: false }),
        aProposedDate({ id: 'date-other' }),
      ],
    });
    const app = createApp();

    const response = renderConfirmedInfo(app, session, { team: 'home', token: 'token' });
    const body = await response.text();

    // The file would hold the confirmed date only, so it would be empty.
    expect(body).not.toContain('/join/test-session/home/calendar.ics');
  });
});

describe('renderVoteStep week grouping', () => {
  const port = { homeTeam: 'Thun II', opponent: 'Port', start: '2026-09-01T19:00' };
  const orange = aVenue();
  const green = aVenue({
    venueNumber: 2,
    name: 'Turnhalle grün',
    shortName: 'Turnhalle grün',
  });

  function weekSession(options: {
    dates: Parameters<typeof aProposedDate>[0][];
    venues?: (typeof orange)[];
  }): ReturnType<typeof aSession> {
    const player = aPlayer({ id: 'player-1', name: 'Alice' });
    return aSession({
      status: 'Voting',
      players: [player],
      venues: options.venues ?? [],
      proposedDates: options.dates.map((overrides) =>
        aProposedDate({ votable: true, ...overrides }),
      ),
    });
  }

  async function voteBody(session: ReturnType<typeof weekSession>): Promise<string> {
    const app = createApp();
    await app.store.create(session);
    const player = session.players[0];
    if (!player) {
      throw new Error('expected a player');
    }
    const response = renderVoteStep(app, { session, team: 'home', token: 'token', player });
    return response.text();
  }

  test('groups two same-week dates under one week head with the ISO week label and range', async () => {
    const body = await voteBody(
      weekSession({
        dates: [
          { id: 'date-a', dateTimeRange: { start: '2026-09-01T20:00' } },
          { id: 'date-b', dateTimeRange: { start: '2026-09-02T20:00' } },
        ],
      }),
    );

    expect(body.split('class="week-head"').length - 1).toBe(1);
    expect(body).toContain('Week 36');
    expect(body).toContain('<span class="week-range">Aug 31 – Sep 6</span>');
    expect(body).toContain('name="vote-date-a"');
    expect(body).toContain('name="vote-date-b"');
  });

  test('splits dates across week boundaries into separate week heads', async () => {
    const body = await voteBody(
      weekSession({
        dates: [
          { id: 'date-a', dateTimeRange: { start: '2026-09-01T20:00' } },
          { id: 'date-c', dateTimeRange: { start: '2026-09-08T20:00' } },
        ],
      }),
    );

    expect(body.split('class="week-head"').length - 1).toBe(2);
    expect(body).toContain('Week 36');
    expect(body).toContain('Week 37');
    expect(body).toContain('<span class="week-range">Aug 31 – Sep 6</span>');
    expect(body).toContain('<span class="week-range">Sep 7 – Sep 13</span>');
  });

  test('names the shared Venue once across weeks, again only where a week differs', async () => {
    const body = await voteBody(
      weekSession({
        venues: [orange, green],
        dates: [
          { id: 'date-a', venueNumber: 1, dateTimeRange: { start: '2026-09-01T20:00' } },
          { id: 'date-b', venueNumber: 1, dateTimeRange: { start: '2026-09-02T20:00' } },
          { id: 'date-c', venueNumber: 1, dateTimeRange: { start: '2026-09-08T20:00' } },
          { id: 'date-d', venueNumber: 2, dateTimeRange: { start: '2026-09-15T20:00' } },
          { id: 'date-e', venueNumber: 1, dateTimeRange: { start: '2026-09-22T20:00' } },
          { id: 'date-f', venueNumber: 1, dateTimeRange: { start: '2026-09-29T20:00' } },
        ],
      }),
    );

    expect(venueChipIds(body)).toEqual([
      'venue-week-2026-W36',
      'venue-week-2026-W38',
      'venue-week-2026-W39',
    ]);
    expect(venueChip(body, 'venue-week-2026-W38')?.name).toBe('(2) Turnhalle grün · Week 38');
  });

  test('treats a legacy date without a venue number as venue 1', async () => {
    const legacy = withoutVenueNumber(
      aProposedDate({ id: 'date-b', dateTimeRange: { start: '2026-09-02T20:00' } }),
    );
    const session = weekSession({
      venues: [orange],
      dates: [{ id: 'date-a', venueNumber: 1, dateTimeRange: { start: '2026-09-01T20:00' } }],
    });

    const body = await voteBody({
      ...session,
      proposedDates: [...session.proposedDates, legacy],
    });

    expect(venueChipIds(body)).toEqual(['venue-week-2026-W36']);
  });

  test('names the Venue on each date when the Venues of a week differ', async () => {
    const body = await voteBody(
      weekSession({
        venues: [orange, green],
        dates: [
          { id: 'date-a', venueNumber: 1, dateTimeRange: { start: '2026-09-01T20:00' } },
          { id: 'date-b', venueNumber: 2, dateTimeRange: { start: '2026-09-02T20:00' } },
        ],
      }),
    );

    expect(venueChipIds(body)).toEqual(['venue-date-a', 'venue-date-b']);
    expect(venueChip(body, 'venue-date-b')?.name).toMatch(/^\(2\) Turnhalle grün · /);
  });

  test('names the Venue with its count on each date when the counts of a week differ', async () => {
    const body = await voteBody(
      weekSession({
        venues: [orange],
        dates: [
          {
            id: 'date-a',
            venueOccupancy: { count: 1, matches: [port] },
            dateTimeRange: { start: '2026-09-01T20:00' },
          },
          {
            id: 'date-b',
            venueOccupancy: { count: 0, matches: [] },
            dateTimeRange: { start: '2026-09-02T20:00' },
          },
        ],
      }),
    );

    expect(venueChipIds(body)).toEqual(['venue-date-a', 'venue-date-b']);
    expect(venueChip(body, 'venue-date-a')?.name).toMatch(
      /^\(1\) Turnhalle orange, 1 other match · /,
    );
    expect(venueChip(body, 'venue-date-b')?.name).toMatch(/^\(1\) Turnhalle orange · /);
  });

  test('names a busy Venue on its date also when the week before had the same Venue, and not again on the quiet week after', async () => {
    const body = await voteBody(
      weekSession({
        venues: [orange],
        dates: [
          { id: 'date-a', dateTimeRange: { start: '2026-09-01T20:00' } },
          {
            id: 'date-b',
            venueOccupancy: { count: 1, matches: [port] },
            dateTimeRange: { start: '2026-09-08T20:00' },
          },
          { id: 'date-c', dateTimeRange: { start: '2026-09-15T20:00' } },
        ],
      }),
    );

    expect(venueChipIds(body)).toEqual(['venue-week-2026-W36', 'venue-date-b']);
  });

  test("keeps the Venue out of the week heading and out of the name of a date's options", async () => {
    const body = await voteBody(
      weekSession({
        venues: [orange],
        dates: [
          { id: 'date-a', dateTimeRange: { start: '2026-09-01T20:00' } },
          {
            id: 'date-b',
            venueOccupancy: { count: 1, matches: [port] },
            dateTimeRange: { start: '2026-09-08T20:00' },
          },
          { id: 'date-c', venueNumber: 7, dateTimeRange: { start: '2026-09-15T20:00' } },
        ],
      }),
    );

    const names = [...body.matchAll(/<(h3|legend)[^>]*>(.*?)<\/\1>/g)].map(([, , content]) =>
      texts(content ?? '').join(' '),
    );
    expect(names).toEqual([
      'Set all',
      'Week 36 Aug 31 – Sep 6',
      'Tu September 1 8:00 PM 2026',
      'Week 37 Sep 7 – Sep 13',
      'Tu September 8 8:00 PM 2026',
      'Week 38 Sep 14 – Sep 20',
      'Tu September 15 8:00 PM 2026',
      'Vote summary',
    ]);
    // Beside the heading, chip or plain text; directly after the legend, above the options.
    expect(body).toContain('</h3><button type="button" id="venue-week-2026-W36"');
    expect(body).toContain('</h3><span class="chip-text">Venue 7</span></div>');
    expect(body).toContain(
      '</legend><div class="vote-venue"><button type="button" id="venue-date-b"',
    );
  });
});
