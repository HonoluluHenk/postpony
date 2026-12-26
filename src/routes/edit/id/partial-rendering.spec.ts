import { describe, expect, test } from 'vitest';
import { aPlayer, aProposedDate } from '../../../lib/__test-utils__/builders';
import { expectAnnounced } from '../../../lib/__test-utils__/expect-announced';
import { editApp, seedSession } from './__test-utils__/edit-app';
import { handleEditGet } from './edit-id-get';
import { handleEditPlayersPost } from './players-post';
import { handleEditProposedDatesPost } from './proposed-dates-post';

describe('partial (HX-Request) fragment rendering', () => {
  const partialHeaders = { 'HX-Request': 'true' };

  test('players: renders the team section with an empty error-container on success', async () => {
    const session = seedSession({ status: 'Voting' });
    const app = editApp({
      params: { id: session.id },
      headers: partialHeaders,
      body: { playerName: 'Alice' },
    });
    await app.store.create(session);

    const html = await (await handleEditPlayersPost(app)).text();

    expect(html).toContain('<div id="team-management"');
    // The closed "Players" disclosure stays open on the response, so the new name is in view.
    expect(html).toContain('<details id="players" class="edit-section" open="">');
    expect(html).toContain('Alice');
    expect(html).toContain('<hx-partial hx-target="#error-container"><div id="error-container">');
    // No proposed dates → no vote-dots rail is rendered.
    expect(html).not.toContain('class="vote-dots"');
    expect(html).not.toContain('error padding white-text');
    expect(html).not.toContain('Your team votes');
    // The success outcome is announced once via the shared status element.
    expectAnnounced(html, 'Player added');
  });

  test('players: renders the error-container and keeps the invalid input on failure', async () => {
    const session = seedSession({ status: 'Voting' });
    const app = editApp({
      params: { id: session.id },
      headers: partialHeaders,
      body: { playerName: '' },
    });
    await app.store.create(session);

    const response = await handleEditPlayersPost(app);
    const html = await response.text();
    expect(response.status).toBe(400);
    expect(html).toContain('<hx-partial hx-target="#error-container"><div id="error-container">');
    expect(html).toContain('Player name is required');
    expect(html).toContain('invalid');
    expect(html).toContain('<details id="players" class="edit-section" open="">');
    // Errors stay in the error container; the status element is not touched.
    expect(html).not.toContain('id="clipboard-status"');
  });

  test('players: shows the missing-name error on the away form when the name field is absent', async () => {
    const session = seedSession({ status: 'Voting' });
    const app = editApp({
      params: { id: session.id },
      headers: partialHeaders,
      body: { teamId: 'away' },
    });
    await app.store.create(session);

    const response = await handleEditPlayersPost(app);
    const html = await response.text();
    expect(response.status).toBe(400);
    expect(html).toContain('id="playerNameAway-error"');
  });

  test('players: refuses a whitespace-only name and saves no player', async () => {
    const session = seedSession({ status: 'Voting' });
    const app = editApp({
      params: { id: session.id },
      headers: partialHeaders,
      body: { playerName: '   ' },
    });
    await app.store.create(session);

    const response = await handleEditPlayersPost(app);
    expect(response.status).toBe(400);
    expect(await response.text()).toContain('Player name is required');
    expect((await app.store.get(session.id))?.session.players).toEqual(session.players);
  });

  test('players: refuses a name already on the team in another letter case, at the field', async () => {
    const session = seedSession({
      status: 'Voting',
      players: [aPlayer({ name: 'Anna Meier', teamId: 'home' })],
    });
    const app = editApp({
      params: { id: session.id },
      headers: partialHeaders,
      body: { playerName: 'anna meier', teamId: 'home' },
    });
    await app.store.create(session);

    const response = await handleEditPlayersPost(app);
    const html = await response.text();

    expect(response.status).toBe(400);
    expect((await app.store.get(session.id))?.session.players).toEqual(session.players);
    expect(html).toContain('<details id="players" class="edit-section" open="">');
    expect(html).toMatch(
      /<input [^>]*id="playerName"[^>]* value="anna meier"[^>]* aria-invalid="true" aria-describedby="playerName-error"/,
    );
    expect(html).toContain(
      '<span id="playerName-error" class="error" role="alert">Player name is already on this team</span>',
    );
    expect(html).not.toContain('id="playerNameAway-error"');
  });

  test('players: words the taken-name error in German', async () => {
    const session = seedSession({ status: 'Voting', players: [aPlayer({ name: 'Anna Meier' })] });
    const app = editApp({
      params: { id: session.id },
      headers: partialHeaders,
      body: { playerName: 'Anna Meier' },
      locale: 'de-CH',
    });
    await app.store.create(session);

    expect(await (await handleEditPlayersPost(app)).text()).toContain(
      '>Spielername ist schon in der Mannschaft</span>',
    );
  });

  test('players: a new Player takes their place in the alphabet, in the update and after a reload', async () => {
    const session = seedSession({
      players: [aPlayer({ id: 'p1', name: 'Carla' }), aPlayer({ id: 'p2', name: 'Anna' })],
      proposedDates: [aProposedDate()],
    });
    const app = editApp({
      params: { id: session.id },
      headers: partialHeaders,
      body: { playerName: 'Bruno' },
    });
    await app.store.create(session);

    const partial = await (await handleEditPlayersPost(app)).text();
    const reload = editApp({ params: { id: session.id }, store: app.store });
    const fullPage = await (await handleEditGet(reload)).text();

    for (const html of [partial, fullPage]) {
      expect(html).toContain('<li>Anna</li><li>Bruno</li><li>Carla</li>');
      // The vote dots follow the roster.
      const dots = /<ul class="vote-dots-list".*?<\/ul>/s.exec(html)?.[0] ?? '';
      expect(dots).toMatch(/Anna.*Bruno.*Carla/s);
    }
  });

  // Spec review 8 (story 69): the message follows the UI language.
  test('players: words the missing-name error in the UI language', async () => {
    const session = seedSession({ status: 'Voting' });
    const app = editApp({
      params: { id: session.id },
      headers: partialHeaders,
      body: { playerName: ' ' },
      locale: 'de-CH',
    });
    await app.store.create(session);

    expect(await (await handleEditPlayersPost(app)).text()).toContain('Spielername fehlt');
  });

  test('players: a missing player name is rendered as an empty field on a partial failure', async () => {
    const session = seedSession({ status: 'Voting' });
    const app = editApp({ params: { id: session.id }, headers: partialHeaders, body: {} });
    await app.store.create(session);

    const response = await handleEditPlayersPost(app);
    const html = await response.text();
    expect(response.status).toBe(400);
    expect(html).toContain('<hx-partial hx-target="#error-container"><div id="error-container">');
    expect(html).toContain('id="playerName-error"');
    expect(html).toContain('id="playerName" name="playerName" value=""');
  });

  test('proposed dates: renders the section and a success toast on success', async () => {
    const session = seedSession();
    const app = editApp({
      params: { id: session.id },
      headers: partialHeaders,
      body: { proposedDateTime: '09/01/2026 08:00 pm' },
    });
    await app.store.create(session);

    const html = await (await handleEditProposedDatesPost(app)).text();

    expect(html).toContain('<div id="proposed-dates-management"');
    expect(html).toContain('<p class="mt-2">Proposed date added</p>');
    expect(html).toContain('<article class="date-row');
    // The success outcome is announced once via the shared status element.
    expectAnnounced(html, 'Proposed date added');
    // The re-rendered generator keeps a populated (never empty) From/To
    // range formatted as locale tokens — today and today+4w for an anchorless
    // session under the fixed test clock.
    expect(html).toContain('id="fromDate" type="text" name="fromDate" value="08/25/2026"');
    expect(html).toContain('id="toDate" type="text" name="toDate" value="09/22/2026"');
  });

  test('proposed dates: renders the error-container on an invalid datetime', async () => {
    const session = seedSession();
    const app = editApp({
      params: { id: session.id },
      headers: partialHeaders,
      body: { proposedDateTime: 'not-a-date' },
    });
    await app.store.create(session);

    const response = await handleEditProposedDatesPost(app);
    const html = await response.text();
    expect(response.status).toBe(400);
    expect(html).toContain('<hx-partial hx-target="#error-container"><div id="error-container">');
    expect(html).toContain('invalid');
    expect(html).toContain('id="fromDate" type="text" name="fromDate" value="08/25/2026"');
    expect(html).toContain('id="toDate" type="text" name="toDate" value="09/22/2026"');
    // Errors stay in the error container; the status element is not touched.
    expect(html).not.toContain('id="clipboard-status"');
  });

  test.each([
    ['en-US', 'Enter the date and time as MM/DD/YYYY hh:mm am'],
    ['de-CH', 'Gib Datum und Uhrzeit als TT.MM.JJJJ HH:mm ein'],
  ] as const)(
    'proposed dates: an invalid datetime names the expected format (%s)',
    async (locale, message) => {
      const session = seedSession();
      const app = editApp({
        params: { id: session.id },
        headers: partialHeaders,
        body: { proposedDateTime: 'not-a-date' },
        locale,
      });
      await app.store.create(session);

      const html = await (await handleEditProposedDatesPost(app)).text();

      expect(html).toContain(`>${message}</`);
    },
  );

  test.each([
    ['en-US', 'Enter the date as MM/DD/YYYY'],
    ['de-CH', 'Gib das Datum als TT.MM.JJJJ ein'],
  ] as const)(
    'proposed dates: an invalid generator From date names the date format (%s)',
    async (locale, message) => {
      const session = seedSession({ originalMatchDateTime: '2026-09-02T16:00', status: 'Draft' });
      const app = editApp({
        params: { id: session.id },
        headers: partialHeaders,
        body: {
          generate: 'tuple',
          'time[]': ['', '', '', '', '', '', ''],
          fromDate: 'not-a-date',
          toDate: 'not-a-date',
        },
        locale,
      });
      await app.store.create(session);

      const html = await (await handleEditProposedDatesPost(app)).text();

      expect(html).toContain('id="fromDate-error"');
      expect(html).toContain(`>${message}</span>`);
    },
  );
});
