import { Temporal } from '@js-temporal/polyfill';
import { describe, expect, it } from 'vitest';
import { appVersion } from '../../../lib/app-version';
import merge from 'lodash-es/merge';
import { aPlayer, aProposedDate, aSession, aVote } from '../../../lib/__test-utils__/builders';
import type { Postponement } from '../../../lib/models';
import { getTranslation, languageOptions, type TranslationKeys } from '../../../locales';
import { EditGrid, EditPage, type EditPageProps } from './edit';
import { buildEditPartialsData } from './render-edit-partials';

// A fixed today, before every Planning Window here ends.
const TODAY = Temporal.PlainDate.from('2026-08-25');

const t = (key: TranslationKeys, params?: Record<string, string>): string =>
  getTranslation('en-US', key, params);

const BASE_URL = 'https://game-scheduler.localhost:3000';

function buildSession(overrides: Parameters<typeof aSession>[0] = {}): Postponement {
  return aSession(
    merge(
      {
        homeTeam: 'Home Team',
        guestTeam: 'Guest Team',
        status: 'Voting',
        players: [
          aPlayer({ id: 'p1', name: 'Alice', teamId: 'home' }),
          aPlayer({ id: 'p2', name: 'Bob', teamId: 'home' }),
          aPlayer({ id: 'p3', name: 'Carol', teamId: 'away' }),
        ],
        venues: [
          {
            venueNumber: 1,
            name: 'Turnhalle orange',
            shortName: 'Turnhalle orange',
            address: 'Dennigkofenweg 169',
            postalCode: '3072',
            city: 'Ostermundigen',
          },
          {
            venueNumber: 2,
            name: 'Turnhalle grün',
            shortName: 'Turnhalle grün',
            address: 'Dennigkofenweg 170',
            postalCode: '3072',
            city: 'Ostermundigen',
          },
        ],
        proposedDates: [
          aProposedDate({
            id: 'pd-1',
            dateTimeRange: { start: '2026-09-01T20:00', end: '2026-09-01T22:00' },
            votable: true,
            venueNumber: 1,
          }),
          aProposedDate({
            id: 'pd-2',
            dateTimeRange: { start: '2026-09-08T20:00', end: '2026-09-08T22:00' },
            votable: false,
            venueNumber: 2,
          }),
        ],
        votes: [
          aVote({ id: 'v1', proposedDateId: 'pd-1', participantId: 'p1', type: 'Yes' }),
          aVote({ id: 'v2', proposedDateId: 'pd-1', participantId: 'p2', type: 'No' }),
        ],
      },
      overrides,
    ),
  );
}

interface PageOptions {
  session?: Postponement;
  organizerPassword?: string;
  originalMatchDateTimeDisplay?: string;
  isPartial?: boolean;
  currentUrl?: string;
}

function baseProps(options: PageOptions = {}): EditPageProps {
  const session = options.session ?? buildSession();
  return {
    session,
    t,
    locale: 'en-US',
    isPartial: options.isPartial ?? false,
    baseUrl: BASE_URL,
    languageOptions: languageOptions(),
    year: 2026,
    appVersion: appVersion({ version: '1.1.0' }),
    ...buildEditPartialsData(session, 'en-US', TODAY),
    organizerPassword: options.organizerPassword,
    currentUrl: options.currentUrl ?? `${BASE_URL}/edit/sess-1`,
    originalMatchDateTimeDisplay:
      options.originalMatchDateTimeDisplay ?? 'Tue, Sep 1, 2026, 8:00 PM',
  };
}

function renderToString(node: unknown): string {
  if (node === null || node === undefined) {
    return '';
  }
  return (
    node as {
      toString(): string;
    }
  ).toString();
}

describe('EditPage page head', () => {
  it('puts the match-up alone in the page h1 and the original date and status beneath it', () => {
    const html = renderToString(EditPage(baseProps()));

    expect(html).toMatch(
      /<header id="edit-head" class="edit-head">\s*<h1>Home Team vs Guest Team<\/h1>/,
    );
    expect(html).toMatch(
      /<\/h1>\s*<div class="edit-head-meta">\s*<span>Tue, Sep 1, 2026, 8:00 PM<\/span>\s*<button type="button" id="status-chip" class="chip" [^>]*><span>Status: Voting<\/span>/,
    );
    expect(html).not.toContain('site-header__title');
    expect(/<header id="edit-head"[\s\S]*?<\/header>/.exec(html)?.[0]).not.toContain('·');
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
  });

  it('omits the date when no display datetime is provided', () => {
    const html = renderToString(EditPage(baseProps({ originalMatchDateTimeDisplay: '' })));

    expect(html).toMatch(/<div class="edit-head-meta">\s*<button type="button" id="status-chip"/);
  });

  it('shows the status as plain text in Draft once the Planning Window has ended', () => {
    const session = buildSession({ status: 'Draft', proposedDates: [] });

    expect(renderToString(EditPage(baseProps({ session })))).toContain('<p>Propose dates.</p>');
    expect(
      renderToString(EditPage({ ...baseProps({ session }), planningWindowEnded: true })),
    ).toContain('<span id="status-chip">Status: Draft</span>');
  });

  it('renders a bare match-up when the session carries no team names', () => {
    const session: Postponement = { ...aSession(), homeTeam: '', guestTeam: '' };
    const html = renderToString(EditPage(baseProps({ session })));

    expect(html).toContain('<h1> vs </h1>');
  });

  it('shows the reopen count beside the status once the postponement was reopened', () => {
    const session = buildSession({ reopenCount: 2 });
    const html = renderToString(EditPage(baseProps({ session })));

    expect(html).toMatch(
      /<div id="status-chip-details"[\s\S]*<\/ol><\/div>\s*<span class="muted">Times reopened: 2<\/span>/,
    );
  });
});

describe('EditPage Confirmed view', () => {
  const confirmed = (overrides: Parameters<typeof aSession>[0] = {}): Postponement =>
    buildSession({ status: 'Confirmed', confirmedProposedDateId: 'pd-1', ...overrides });

  it('makes the confirmed date the h1 and puts the match-up on the line beneath it', () => {
    const html = renderToString(EditPage(baseProps({ session: confirmed() })));

    expect(html).toMatch(
      /<header id="edit-head" class="edit-head">\s*<h1>Tu September 1 8:00 PM 2026<\/h1>\s*<p class="edit-head-matchup">Home Team vs Guest Team<\/p>/,
    );
    expect(html.match(/<h1[\s>]/g)).toHaveLength(1);
  });

  it('leads the content with calendar export as the only filled button and Reopen as a secondary one', () => {
    const html = renderToString(EditGrid(baseProps({ session: confirmed() })));

    const exportLink = html.indexOf(
      '<a class="button" href="https://game-scheduler.localhost:3000/edit/test-session/calendar.ics" hx-boost="false" data-no-spinner="true">Export as calendar (.ics)</a>',
    );
    const reopen = html.indexOf('<button type="submit" class="button border">Reopen</button>');
    // After the confirm swap, focus lands on the result (the h1), not on a closed section.
    expect(html).toContain(
      '<div id="edit-grid" class="edit-grid" data-focus-heading="#edit-head h1">',
    );
    expect(exportLink).toBeGreaterThan(html.indexOf('<div id="edit-grid"'));
    expect(reopen).toBeGreaterThan(exportLink);
    expect(html.indexOf('Sharing links')).toBeGreaterThan(reopen);
    expect(html.match(/calendar\.ics/g)).toHaveLength(1);
    // No other filled control: the export link is the one `class="button"` outside the delete dialogs.
    const withoutDialogs = html.replace(/<dialog[\s\S]*?<\/dialog>/g, '');
    expect(withoutDialogs.match(/class="button"/g)).toHaveLength(1);
  });

  it('shows the confirm clash warning above the closed sections', () => {
    const html = renderToString(
      EditGrid({ ...baseProps({ session: confirmed() }), confirmClashWarning: true }),
    );

    expect(html.indexOf('confirm-clash-warning')).toBeGreaterThan(-1);
    expect(html.indexOf('confirm-clash-warning')).toBeLessThan(html.indexOf('Sharing links'));
  });

  it('puts the other proposed dates, without the confirmed one, in a closed section', () => {
    const html = renderToString(EditGrid(baseProps({ session: confirmed() })));

    expect(html).toContain(
      '<details id="proposed-dates-management" class="edit-section dates-list"><summary><h2>Other proposed dates</h2></summary>',
    );
    expect(html).not.toContain('<h2>Proposed dates</h2>');
    expect(html).not.toContain('<h4 class="visually-hidden">Tu, Sep 1, 2026, 8:00 PM</h4>');
    expect(html).toContain('<h4 class="visually-hidden">Tu, Sep 8, 2026, 8:00 PM</h4>');
    expect(html).toContain('<details id="votes-by-player" class="edit-section"><summary>');
  });

  it('leaves the players section out: "Votes by player" already names everyone', () => {
    const html = renderToString(EditGrid(baseProps({ session: confirmed() })));

    expect(html).not.toContain('id="players"');
    expect(html).not.toContain('add-player-form');
  });

  it('leaves the other proposed dates out when the confirmed date is the only one', () => {
    // lodash merge cannot shorten an array, so drop the second date by spreading.
    const session = confirmed();
    const html = renderToString(
      EditGrid(
        baseProps({
          session: {
            ...session,
            proposedDates: session.proposedDates.slice(0, 1),
          },
        }),
      ),
    );

    expect(html).not.toContain('proposed-dates-management');
    expect(html).toContain('calendar.ics');
  });

  function headOf(html: string): string {
    return /<header id="edit-head"[\s\S]*?<\/header>/.exec(html)?.[0] ?? '';
  }

  it('labels the original match date in the head', () => {
    const head = headOf(renderToString(EditPage(baseProps({ session: confirmed() }))));

    expect(head).toContain('<span>Originally Tue, Sep 1, 2026, 8:00 PM</span>');
  });

  // User decision (ticket 30): the venue of the confirmed date, in the calendar export's LOCATION wording.
  it('names the venue of the confirmed date under the match-up, with a decorative icon', () => {
    const head = headOf(renderToString(EditPage(baseProps({ session: confirmed() }))));

    expect(head).toContain(
      '<p class="edit-head-matchup">Home Team vs Guest Team</p>'
        + '<p class="edit-head-venue"><i aria-hidden="true">location_on</i>'
        + '<span>Turnhalle orange, Dennigkofenweg 169, 3072 Ostermundigen</span></p>',
    );
  });

  it('renders no venue line when the venue does not resolve', () => {
    const head = headOf(
      renderToString(EditPage(baseProps({ session: { ...confirmed(), venues: [] } }))),
    );

    expect(head).not.toContain('edit-head-venue');
  });

  // User decision (ticket 30): the result's votes are always in view, by name; no disclosure, dot row or count.
  it("lists the own team's votes on the confirmed date by name, between the venue and the meta line", () => {
    const head = headOf(
      renderToString(
        EditPage(
          baseProps({
            session: confirmed({
              players: [{}, {}, {}, aPlayer({ id: 'p4', name: 'Dave', teamId: 'home' })],
              votes: [
                {},
                {},
                aVote({ id: 'v3', proposedDateId: 'pd-2', participantId: 'p1', type: 'Yes' }),
              ],
            }),
          }),
        ),
      ),
    );

    expect(head).toContain(
      '</p><ul class="vote-dots-list" role="list" aria-label="Your team votes">'
        + '<li><span class="vote-dot vote-dot--yes" aria-hidden="true"></span>Alice <span class="vote-dots-vote">Yes</span></li>'
        + '<li><span class="vote-dot vote-dot--no" aria-hidden="true"></span>Bob <span class="vote-dots-vote">No</span></li>'
        + '<li><span class="vote-dot vote-dot--none" aria-hidden="true"></span>Dave <span class="vote-dots-vote">No vote (not joined)</span></li>'
        + '</ul><div class="edit-head-meta">',
    );
    // The opponent's players stay in "Votes by player".
    expect(head).not.toContain('Carol');
    expect(head).not.toContain('<details');
    expect(head).not.toContain('voted');
  });

  it('renders no votes list in the head for a team without players', () => {
    const head = headOf(
      renderToString(EditPage(baseProps({ session: { ...confirmed(), players: [] } }))),
    );

    expect(head).not.toContain('vote-dots-list');
  });

  it('keeps the expandable vote dots on the history rows', () => {
    const html = renderToString(EditGrid(baseProps({ session: confirmed() })));

    expect(html).toContain('<details class="vote-dots">');
  });

  it('keeps the history rows plain: no sort control, no schedule refresh', () => {
    const html = renderToString(
      EditGrid(
        baseProps({
          session: confirmed({
            homeTeamIdentity: { championship: 'c', group: 'g', teamtable: 'h' },
            guestTeamIdentity: { championship: 'c', group: 'g', teamtable: 'a' },
            proposedDates: [
              {},
              {},
              aProposedDate({
                id: 'pd-3',
                dateTimeRange: { start: '2026-09-15T20:00', end: '2026-09-15T22:00' },
              }),
            ],
          }),
        }),
      ),
    );

    expect(html).toContain('Other proposed dates');
    expect(html).not.toContain('role="radiogroup"');
    expect(html).not.toContain('refresh-clashes');
  });

  it('falls back to the match-up as h1 when the confirmed date is gone', () => {
    const html = renderToString(
      EditPage(baseProps({ session: confirmed({ confirmedProposedDateId: 'deleted' }) })),
    );

    expect(html).toContain('<h1>Home Team vs Guest Team</h1>');
    expect(html).not.toContain('edit-head-matchup');
    // The export would hold no event without the confirmed date, so it is not offered.
    expect(html).not.toContain('calendar.ics');
  });
});

describe('EditPage reduced-strength player range', () => {
  it('shows the match-format range in the band tooltip', () => {
    const session = buildSession({
      matchFormat: { name: 'Custom', minPlayers: 2, maxPlayers: 5 },
      votes: [
        aVote({ id: 'v1', proposedDateId: 'pd-1', participantId: 'p1', type: 'Yes' }),
        aVote({ id: 'v2', proposedDateId: 'pd-1', participantId: 'p2', type: 'Yes' }),
      ],
    });
    const html = renderToString(EditPage({ ...baseProps({ session }), sort: 'availability' }));

    expect(html).toContain('short-handed (2-4 players).');
  });
});

describe('EditPage bookmark reminder', () => {
  it('links and copies the base URL when no current URL is known', () => {
    const props = baseProps();
    delete props.currentUrl;

    const html = renderToString(EditPage(props));

    expect(html).toContain(`<a href="${BASE_URL}">My organizer link</a>`);
    expect(html).toContain(`<button class="copy-btn" data-copy="${BASE_URL}"`);
  });

  it('links the current URL as "My organizer link" right before the copy button', () => {
    const url = 'https://game-scheduler.localhost:3000/edit/sess-1';
    const html = renderToString(EditPage(baseProps({ currentUrl: url })));

    expect(html).toContain(
      `<a href="${url}">My organizer link</a><button class="copy-btn" data-copy="${url}"`,
    );
  });

  it('sits under the head with a link to the current URL and a copy button', () => {
    const html = renderToString(EditPage(baseProps({ organizerPassword: 'pw-123' })));

    expect(html).toMatch(
      /<\/header>\s*<p class="bookmark-line">Bookmark this page\. It is the only way back to this postponement\.\s*<span class="bookmark-url"><a href="[^"]+">My organizer link<\/a>\s*<button class="copy-btn" data-copy="https:\/\/game-scheduler\.localhost:3000\/edit\/sess-1"/,
    );
    expect(html).toContain('aria-label="Copy the page address"');
    expect(html).toContain('data-copied-label="Copied to clipboard"');
    expect(html).not.toContain('bookmark-toast');
  });

  it('is shown in every status', () => {
    for (const status of ['Draft', 'Voting', 'Confirmed'] as const) {
      const session = { ...buildSession(), status };
      expect(renderToString(EditPage(baseProps({ session })))).toContain('class="bookmark-line"');
    }
  });

  it('is omitted on a partial render', () => {
    const html = renderToString(EditPage(baseProps({ isPartial: true })));

    expect(html).not.toContain('Bookmark this page');
  });
});

describe('EditPage single column', () => {
  it('renders one column without a sidebar, the sharing links under an h2', () => {
    const html = renderToString(EditPage(baseProps()));

    expect(html).toContain(
      '<div id="edit-grid" class="edit-grid" data-focus-heading="#proposed-dates-management h2">',
    );
    expect(html).not.toContain('edit-sidebar');
    expect(html).not.toContain('edit-rail-column');
    expect(html).toMatch(/<section class="edit-section">\s*<h2>Sharing links<\/h2>/);
    expect(html).toContain('<summary><h2>Players</h2></summary>');
  });

  it('renders the invite links with icon-only copy buttons', () => {
    const html = renderToString(EditPage(baseProps()));

    // Full page loads: a boosted swap would keep this page's head (no h1 in the site header).
    expect(html).toContain('<div class="invite" hx-boost:inherited="false">');

    expect(html).toContain(`href="${BASE_URL}/join/test-session/home?token=home-player-pw"`);
    expect(html).toContain(
      `href="${BASE_URL}/opponent/test-session?opponentCaptainPassword=opponent-captain-pw"`,
    );
    expect(html).not.toContain(`href="${BASE_URL}/join/test-session/away?token=away-player-pw"`);
    expect(html).toMatch(
      /class="copy-btn"[^>]*data-copy="https:\/\/game-scheduler.localhost:3000\/join\/test-session\/home\?token=home-player-pw"/,
    );
    expect(html).toMatch(
      /class="copy-btn"[^>]*data-copy="https:\/\/game-scheduler.localhost:3000\/opponent\/test-session\?opponentCaptainPassword=opponent-captain-pw"/,
    );
    expect(html).toContain('aria-label="Copy to clipboard · My team invitation link (Home Team)"');
    expect(html).toContain('aria-label="Copy to clipboard · Opponent captain link (Guest Team)"');
    expect(html).toContain('My team invitation link (Home Team)');
    expect(html).toContain('Opponent captain link (Guest Team)');
    expect(html).not.toContain('Opponent team invitation link (Guest Team)');
  });

  it('links the away invitation when the organizer plays away', () => {
    const html = renderToString(
      EditPage(baseProps({ session: buildSession({ organizerTeam: 'away' }) })),
    );

    expect(html).toContain(`href="${BASE_URL}/join/test-session/away?token=away-player-pw"`);
    expect(html).not.toContain(`href="${BASE_URL}/join/test-session/home?token=home-player-pw"`);
  });

  it('orders the two invite links my-team then opponent captain', () => {
    const html = renderToString(EditPage(baseProps()));

    const myLink = html.indexOf(`href="${BASE_URL}/join/test-session/home?token=home-player-pw"`);
    const captainLink = html.indexOf(
      `href="${BASE_URL}/opponent/test-session?opponentCaptainPassword=opponent-captain-pw"`,
    );

    expect(myLink).toBeGreaterThanOrEqual(0);
    expect(captainLink).toBeGreaterThan(myLink);
  });

  it('offers reopen and shows the reopen count when the postponement is confirmed', () => {
    const session = buildSession({ status: 'Confirmed', reopenCount: 2 });
    const html = renderToString(EditPage(baseProps({ session })));

    expect(html).toContain('Times reopened: 2');
    expect(html).toContain('hx-post="/edit/test-session/reopen"');
    expect(html).toContain('>Reopen</button>');
  });
});

describe('EditPage "How it works"', () => {
  const draft = (): Postponement => ({
    ...buildSession(),
    status: 'Draft',
    proposedDates: [],
    votes: [],
  });

  it.each([
    { status: 'Draft', session: draft, open: true },
    { status: 'Voting', session: (): Postponement => buildSession(), open: false },
    {
      status: 'Confirmed',
      session: (): Postponement =>
        buildSession({ status: 'Confirmed', confirmedProposedDateId: 'pd-1' }),
      open: false,
    },
  ])(
    'sits under the bookmark line with the steps, $status default open=$open',
    ({ session, open }) => {
      const html = renderToString(EditPage(baseProps({ session: session() })));

      const [, attributes = '', body = ''] =
        /<details id="organizer-workflow"([^>]*)>(.*?)<\/details>/.exec(html) ?? [];
      expect(attributes).toContain('data-persist-details="postpony-how-it-works"');
      expect(attributes.includes(' open')).toBe(open);
      expect(html.indexOf('class="bookmark-line"')).toBeLessThan(
        html.indexOf('id="organizer-workflow"'),
      );
      // Five steps in every status, nothing after them (no sort tip, no Confirmed sentence).
      expect(body.match(/<li>/g)).toHaveLength(5);
      expect(body).toMatch(/<\/ol>$/);
    },
  );
});

describe('EditPage week-grouped date rows', () => {
  it('groups the proposed dates into week headings with a date range', () => {
    const html = renderToString(EditPage(baseProps()));

    expect(html).toContain('<h3 class="week-head">');
    expect(html).toContain('<span class="week-range">Aug 31 – Sep 6</span>');
    expect(html).toContain('Week 36');
    expect(html).toContain('Week 37');
    expect(html).toContain('class="date-row"');
    expect(html).toContain('class="date-cell"');
    expect(html).toContain('September 1');
    expect(html).toContain('8:00 PM');
  });

  it('follows the dates with the closed "Votes by player" and "Players" disclosures', () => {
    const html = renderToString(EditPage(baseProps()));
    const rail = html.indexOf('id="proposed-dates-management"');
    const votes = html.indexOf(
      '<details id="votes-by-player" class="edit-section"><summary><h2>Votes by player</h2></summary>',
    );
    const players = html.indexOf(
      '<details id="players" class="edit-section"><summary><h2>Players</h2></summary>',
    );

    expect(rail).toBeGreaterThan(-1);
    expect(votes).toBeGreaterThan(rail);
    expect(players).toBeGreaterThan(votes);
    expect(html).toContain('class="vote-dots"');
    expect(html).toContain('role="radiogroup" aria-label="Sort by"');
  });
});

describe('EditPage roster and generator', () => {
  it('renders the roster management block and the date generator', () => {
    const html = renderToString(EditPage(baseProps()));

    expect(html).toContain('<div id="team-management">');
    expect(html).toContain('id="playerName"');
    expect(html).toContain('id="playerNameAway"');
    expect(html).toContain('class="generate-controls mt-2"');
    expect(html).toContain('id="fromDate"');
    expect(html).toContain('id="toDate"');
    expect(html).toContain('id="generateVenueNumber"');
  });

  it('omits the old schedule heading and the match summary paragraph', () => {
    const html = renderToString(EditPage(baseProps()));

    expect(html).not.toContain('<h2>Schedule</h2>');
    expect(html).not.toContain('Match:');
  });
});

describe('EditPage generator memory key', () => {
  const home = { championship: 'MTTV 26/27', group: '219397', teamtable: '1732195' };
  const away = { championship: 'MTTV 26/27', group: '219397', teamtable: '1732193' };
  const expectedKey = `postpony-generator-${encodeURIComponent('MTTV 26/27|219397|1732195')}`;

  it('emits the memory key on the generator form when the organizer has an identity', () => {
    const session = buildSession({ homeTeamIdentity: home, guestTeamIdentity: away });
    const html = renderToString(EditPage(baseProps({ session })));

    expect(html).toContain(`data-generator-memory-key="${expectedKey}"`);
  });

  it('omits the memory key on the full page when the organizer has no identity', () => {
    const html = renderToString(EditPage(baseProps()));

    expect(html).not.toContain('data-generator-memory-key');
  });

  it('carries the memory key in a partial grid re-render', () => {
    const session = buildSession({ homeTeamIdentity: home, guestTeamIdentity: away });
    const html = renderToString(EditGrid(baseProps({ session })));

    expect(html).toContain(`data-generator-memory-key="${expectedKey}"`);
  });

  it('omits the memory key in a partial grid re-render without an identity', () => {
    const html = renderToString(EditGrid(baseProps()));

    expect(html).not.toContain('data-generator-memory-key');
  });
});

describe('buildEditPartialsData accepted flag', () => {
  it('exposes the accepted flag per proposed date', () => {
    const session = buildSession({
      proposedDates: [
        aProposedDate({
          id: 'pd-accepted',
          dateTimeRange: { start: '2026-09-01T20:00', end: '2026-09-01T22:00' },
          votable: true,
          accepted: true,
        }),
        aProposedDate({
          id: 'pd-plain',
          dateTimeRange: { start: '2026-09-15T20:00', end: '2026-09-15T22:00' },
          votable: true,
        }),
      ],
    });

    const data = buildEditPartialsData(session, 'en-US', TODAY);

    expect(data.proposedDates).toMatchObject([
      { id: 'pd-accepted', accepted: true },
      { id: 'pd-plain', accepted: false },
    ]);
  });
});

describe('EditPage Draft view', () => {
  const draft = (): Postponement => ({
    ...buildSession(),
    status: 'Draft',
    proposedDates: [],
    votes: [],
  });

  it('leads with the generator and offers one date below it', () => {
    const html = renderToString(EditPage(baseProps({ session: draft() })));

    const generator = html.indexOf('<h2>Generate proposed dates</h2>');
    const addOne = html.indexOf('<h2>Add one date</h2>');
    expect(generator).toBeGreaterThan(html.indexOf('<div id="edit-grid"'));
    expect(addOne).toBeGreaterThan(generator);
    expect(html.indexOf('id="proposedDateTime"')).toBeGreaterThan(addOne);
  });

  it('renders nothing that needs a proposed date', () => {
    const html = renderToString(EditGrid(baseProps({ session: draft() })));

    for (const absent of [
      'Sharing links',
      'class="invite"',
      'team-management',
      'Players',
      'Organizer actions',
      'proposed-dates-management',
      'No dates have been proposed yet',
      'calendar.ics',
      'refresh-clashes',
      'own-team-votes',
      'vote-summary',
    ]) {
      expect(html).not.toContain(absent);
    }
  });

  it('keeps Generate the only filled button', () => {
    const html = renderToString(EditGrid(baseProps({ session: draft() })));

    expect(html).toContain('<button type="submit" id="generate-submit">Generate</button>');
    expect(html).toContain(
      '<button type="submit" id="add-proposed-date-submit" class="button border">',
    );
  });
});

describe('EditPage Voting sharing row and Add dates', () => {
  const addDatesButton =
    /<button type="button" class="button border add-dates-toggle" aria-expanded="(true|false)" aria-controls="add-dates-panel">/;

  it('puts the sharing row above the proposed dates without the join note', () => {
    const html = renderToString(EditGrid(baseProps()));

    expect(html.indexOf('class="invite"')).toBeLessThan(
      html.indexOf('id="proposed-dates-management"'),
    );
    expect(html).not.toContain('invitation link to join');
  });

  it('offers a collapsed Add dates control at the Proposed dates heading that holds both add forms', () => {
    const html = renderToString(EditGrid(baseProps()));

    expect(html).toMatch(
      /<h2>Proposed dates<\/h2>\s*<button[^>]*aria-controls="add-dates-panel"[^>]*>/,
    );
    expect(addDatesButton.exec(html)?.[1]).toBe('false');
    const panel = html.indexOf('<div id="add-dates-panel" class="add-dates-panel" hidden="">');
    expect(panel).toBeGreaterThan(html.indexOf('<h2>Proposed dates</h2>'));
    const generator = html.indexOf('<h3>Generate proposed dates</h3>');
    const addOne = html.indexOf('<h3>Add one date</h3>');
    expect(generator).toBeGreaterThan(panel);
    expect(html.indexOf('id="fromDate"')).toBeGreaterThan(generator);
    expect(addOne).toBeGreaterThan(generator);
    expect(html.indexOf('id="proposedDateTime"')).toBeGreaterThan(addOne);
    // The forms come before the list actions and the dates.
    expect(html.indexOf('calendar.ics')).toBeGreaterThan(
      html.indexOf('id="add-proposed-date-submit"'),
    );
    expect(html.indexOf('class="date-row')).toBeGreaterThan(html.indexOf('calendar.ics'));
    expect(html.indexOf('role="radiogroup"')).toBeGreaterThan(html.indexOf('calendar.ics'));
    expect(html).not.toContain(
      '<details class="edit-section side-details" open><summary id="proposed-dates-generator-summary">',
    );
  });

  it('renders the Add dates forms open after an add-dates submit', () => {
    const html = renderToString(EditGrid({ ...baseProps(), addDatesOpen: true, success: true }));

    expect(addDatesButton.exec(html)?.[1]).toBe('true');
    expect(html).toContain('<div id="add-dates-panel" class="add-dates-panel">');
    expect(html.indexOf('Proposed date added')).toBeGreaterThan(
      html.indexOf('id="add-proposed-date-submit"'),
    );
    expect(html.indexOf('Proposed date added')).toBeLessThan(html.indexOf('class="date-row'));
  });

  it('offers no Add dates once a date is confirmed', () => {
    const session = buildSession({ status: 'Confirmed', confirmedProposedDateId: 'pd-1' });
    const html = renderToString(EditGrid(baseProps({ session })));

    expect(html).not.toContain('add-dates');
    expect(html).not.toContain('id="proposedDateTime"');
  });
});
