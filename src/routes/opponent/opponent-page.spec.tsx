import { describe, expect, it } from 'vitest';
import { appVersion } from '../../lib/app-version';
import {
  aConfirmedSession,
  aPlayer,
  aProposedDate,
  aSession,
  aVenue,
  aVote,
} from '../../lib/__test-utils__/builders';
import type { Postponement } from '../../lib/models';
import {
  type AppLocale,
  getTranslation,
  languageOptions,
  type TranslationKeys,
} from '../../locales';
import { OpponentPage, type OpponentPageProps } from './opponent';
import { buildOpponentViewData } from './render-opponent';

const BASE_URL = 'https://game-scheduler.localhost:3000';

function tFor(locale: AppLocale) {
  return (key: TranslationKeys, params?: Record<string, string>): string =>
    getTranslation(locale, key, params);
}

function pageProps(
  session: Postponement,
  locale: AppLocale = 'en-US',
  overrides: Partial<OpponentPageProps> = {},
): OpponentPageProps {
  return {
    t: tFor(locale),
    locale,
    isPartial: false,
    baseUrl: BASE_URL,
    languageOptions: languageOptions(),
    year: 2026,
    appVersion: appVersion({ version: '1.1.0' }),
    ...buildOpponentViewData(session, locale),
    session,
    planningWindowEnded: false,
    title: 'Opponent Captain',
    ...overrides,
  };
}

function renderToString(node: unknown): string {
  return (
    node as {
      toString(): string;
    }
  ).toString();
}

/** The alerts a reader meets: the page also carries one unseen, in a `<template>` for ui.js. */
function shownAlerts(html: string): string[] {
  return html.replace(/<template.*?<\/template>/gs, '').match(/role="alert"/g) ?? [];
}

function clashingSession(): Postponement {
  return aSession({
    organizerTeam: 'home',
    homeTeam: 'Ostermundigen',
    guestTeam: 'Thun',
    players: [aPlayer({ id: 'ap', name: 'Opponent', teamId: 'away' })],
    proposedDates: [
      aProposedDate({
        id: 'pd-clash',
        dateTimeRange: { start: '2026-09-01T20:00', end: '2026-09-01T22:00' },
        votable: true,
        clashes: {
          home: [{ opponent: 'Organizer Opp', start: '2026-09-01T19:00' }],
          away: [{ opponent: 'Own Opp', start: '2026-09-01T19:00' }],
        },
      }),
    ],
  });
}

/** A Postponement between Ostermundigen (Organizer) and Thun with one date, `pd-1`. */
function sessionWithDate(
  date: Parameters<typeof aProposedDate>[0],
  overrides: Parameters<typeof aSession>[0] = {},
): Postponement {
  return aSession({
    organizerTeam: 'home',
    homeTeam: 'Ostermundigen',
    guestTeam: 'Thun',
    guestTeamIdentity: { championship: 'MTTV 26/27', group: '219397', teamtable: '1732193' },
    players: [aPlayer({ id: 'ap', teamId: 'away' })],
    proposedDates: [
      aProposedDate({
        id: 'pd-1',
        dateTimeRange: { start: '2026-09-01T20:00', end: '2026-09-01T22:00' },
        votable: true,
        ...date,
      }),
    ],
    ...overrides,
  });
}

/** The chip of `pd-1` with its popup; empty without a chip. */
function scheduleChip(html: string): string {
  const start = html.indexOf('<button type="button" id="schedule-pd-1"');
  return start === -1 ? '' : html.slice(start, html.indexOf('</div></div>', start));
}

const NEXT_STEP = 'Next: choose &#39;Refresh schedule check&#39;.';

describe('OpponentPage schedule chip', () => {
  const port = { opponent: 'Port', start: '2026-09-01T19:00' };

  it.each(['Voting', 'Confirmed'] as const)(
    "shows a Clash of the Organizer's team only, and names that team and its Match (%s)",
    (status) => {
      const session = sessionWithDate({ clashes: { home: [port], away: [] } }, { status });
      const chip = scheduleChip(renderToString(OpponentPage(pageProps(session))));

      expect(chip).toContain('<span>1 clash</span>');
      expect(chip).toContain('<p>Ostermundigen</p>');
      expect(chip).toContain('<li>7:00 PM vs Port</li>');
      expect(chip).toContain('<p>Thun</p><p>No other matches</p>');
    },
  );

  it("counts both teams' Clashes in one chip named with its date", () => {
    const html = renderToString(OpponentPage(pageProps(clashingSession())));

    expect(html).toContain(
      '<span>2 clashes</span><span class="visually-hidden"> · Tu, Sep 1, 2026, 8:00 PM</span>',
    );
    expect(html).toContain('<li>7:00 PM vs Organizer Opp</li>');
    expect(html).toContain('<li>7:00 PM vs Own Opp</li>');
    expect(html.match(/chip--error/g)).toHaveLength(1);
  });

  it('words the chip in German for de-CH', () => {
    const html = renderToString(OpponentPage(pageProps(clashingSession(), 'de-CH')));

    expect(html).toContain('<span>2 Überschneidungen</span>');
    expect(html).toContain('<li>19:00 gegen Own Opp</li>');
  });

  it('shows "No other matches" when neither team has a Clash', () => {
    const session = sessionWithDate({ clashes: { home: [], away: [] } });

    expect(scheduleChip(renderToString(OpponentPage(pageProps(session))))).toContain(
      '<span>No other matches</span>',
    );
  });

  it('opens a never checked date to the next step: the refresh delivers the own side', () => {
    const chip = scheduleChip(renderToString(OpponentPage(pageProps(sessionWithDate({})))));

    expect(chip).toContain('<span>Schedule not checked</span>');
    expect(chip).toContain('<p>No result for this date.</p>');
    expect(chip).toContain(NEXT_STEP);
  });

  it.each([
    ['1 clash', [port]],
    ['Schedule not checked', []],
  ])(
    'names the next step in "%s" only when the own team is missing, not the Organizer\'s',
    (label, known) => {
      const own = scheduleChip(
        renderToString(OpponentPage(pageProps(sessionWithDate({ clashes: { home: known } })))),
      );
      const organizers = scheduleChip(
        renderToString(OpponentPage(pageProps(sessionWithDate({ clashes: { away: known } })))),
      );

      expect(own).toContain(`<span>${label}</span>`);
      expect(own).toContain('<p>Thun</p><p>Not checked</p>');
      expect(own).toContain(NEXT_STEP);
      expect(organizers).toContain(`<span>${label}</span>`);
      expect(organizers).toContain('<p>Ostermundigen</p><p>Not checked</p>');
      expect(organizers).not.toContain(NEXT_STEP);
    },
  );

  it.each([
    ['Confirmed', { status: 'Confirmed' }],
    ['without a team identity', { organizerTeam: 'away' }],
  ] as const)('is plain text for a never checked date when %s', (_case, overrides) => {
    const html = renderToString(OpponentPage(pageProps(sessionWithDate({}, overrides))));

    expect(scheduleChip(html)).toBe('');
    expect(html).toContain('<span class="chip-text">Schedule not checked</span>');
  });

  it('never shows the Venue or its Occupancy', () => {
    const session = sessionWithDate({
      venueNumber: 2,
      venueOccupancyLimit: 1,
      venueOccupancy: { count: 2, matches: [{ opponent: 'Port', start: '2026-09-01T19:30' }] },
      clashes: { home: [], away: [] },
    });
    const html = renderToString(OpponentPage(pageProps(session)));

    expect(html).not.toContain('(2)');
    expect(html).not.toMatch(/venue/i);
    expect(html).not.toContain('vs Port');
  });
});

describe('OpponentPage date cell', () => {
  it('renders the four-part date (weekday, month and day, time, year)', () => {
    const html = renderToString(OpponentPage(pageProps(clashingSession())));

    expect(html).toContain('<span class="date-day">Tu</span>');
    expect(html).toContain('<span class="date-num">September 1</span>');
    expect(html).toContain('<span class="date-time">8:00 PM</span>');
    expect(html).toContain('<span class="date-year">2026</span>');
  });
});

describe('OpponentPage row-level labels', () => {
  it('marks a clashing row with the clash-row class, group role, and clash label', () => {
    const html = renderToString(OpponentPage(pageProps(clashingSession())));

    expect(html).toContain('class="date-row clash-row"');
    expect(html).toContain('role="group"');
    expect(html).toContain('aria-label="Schedule clash: Tu, Sep 1, 2026, 8:00 PM"');
  });

  it('announces a clean row as a clean group without the clash-row marker', () => {
    const session = aSession({
      organizerTeam: 'home',
      players: [aPlayer({ id: 'ap', teamId: 'away' })],
      proposedDates: [
        aProposedDate({
          id: 'pd-clean',
          dateTimeRange: { start: '2026-09-01T20:00', end: '2026-09-01T22:00' },
          votable: true,
          clashes: { home: [], away: [] },
        }),
      ],
    });
    const html = renderToString(OpponentPage(pageProps(session)));

    expect(html).toContain('aria-label="No other matches: Tu, Sep 1, 2026, 8:00 PM"');
    expect(html).not.toContain('clash-row');
  });

  it('leaves an unchecked row unmarked with no group role', () => {
    const session = aSession({
      organizerTeam: 'home',
      players: [aPlayer({ id: 'ap', teamId: 'away' })],
      proposedDates: [
        aProposedDate({
          id: 'pd-unchecked',
          dateTimeRange: { start: '2026-09-01T20:00', end: '2026-09-01T22:00' },
          votable: true,
        }),
      ],
    });
    const html = renderToString(OpponentPage(pageProps(session)));

    expect(html).toContain('class="date-row"');
    expect(html).not.toContain('role="group"');
    expect(html).not.toContain('aria-label="Schedule clash:');
    expect(html).not.toContain('aria-label="No other matches:');
  });

  it("marks the row of a Clash of the Organizer's team only", () => {
    const session = sessionWithDate({
      clashes: { home: [{ opponent: 'Port', start: '2026-09-01' }], away: [] },
    });

    expect(renderToString(OpponentPage(pageProps(session)))).toContain(
      'aria-label="Schedule clash: Tu, Sep 1, 2026, 8:00 PM"',
    );
  });

  it('leaves a row unmarked while one team is unchecked and the other clear', () => {
    const html = renderToString(
      OpponentPage(pageProps(sessionWithDate({ clashes: { away: [] } }))),
    );

    expect(html).toContain('class="date-row"');
    expect(html).not.toContain('role="group"');
  });
});

describe('OpponentPage team tally label', () => {
  it('prefixes the tally with the localized votes label', () => {
    const session = aSession({
      organizerTeam: 'home',
      homeTeam: 'Ostermundigen',
      guestTeam: 'Thun',
      players: [aPlayer({ id: 'ap', teamId: 'away' })],
      proposedDates: [aProposedDate({ id: 'pd-1' })],
      votes: [aVote({ id: 'v1', proposedDateId: 'pd-1', participantId: 'ap', type: 'No' })],
    });

    expect(renderToString(OpponentPage(pageProps(session)))).toContain(
      'Votes team Thun: <span class="team-tally__counts">0 (0/0/1)</span>',
    );
    expect(renderToString(OpponentPage(pageProps(session, 'de-CH')))).toContain(
      'Stimmen der Mannschaft Thun: <span class="team-tally__counts">0 (0/0/1)</span>',
    );
  });
});

describe('OpponentPage toggle accessible names', () => {
  it("includes each row's date so repeated switches are distinguishable", () => {
    const session = aSession({
      organizerTeam: 'home',
      players: [aPlayer({ id: 'ap', teamId: 'away' })],
      proposedDates: [
        aProposedDate({
          id: 'pd-a',
          dateTimeRange: { start: '2026-09-01T20:00', end: '2026-09-01T22:00' },
        }),
        aProposedDate({
          id: 'pd-b',
          dateTimeRange: { start: '2026-09-08T20:00', end: '2026-09-08T22:00' },
        }),
      ],
    });
    const html = renderToString(OpponentPage(pageProps(session)));

    expect(html).toContain('aria-label="Your team may vote on Tu, Sep 1, 2026, 8:00 PM"');
    expect(html).toContain('aria-label="Your team may vote on Tu, Sep 8, 2026, 8:00 PM"');
    expect(html).toContain('aria-label="Accepted: Tu, Sep 1, 2026, 8:00 PM"');
    expect(html).toContain('aria-label="Accepted: Tu, Sep 8, 2026, 8:00 PM"');
  });
});

// User decision: the server rejects Votable/Accepted in Confirmed, so the toggles are not offered.
describe('OpponentPage Confirmed lock', () => {
  function datedSession(status: Postponement['status']): Postponement {
    return aSession({
      status,
      organizerTeam: 'home',
      players: [aPlayer({ id: 'ap', teamId: 'away' })],
      proposedDates: [
        aProposedDate({
          id: 'pd-a',
          dateTimeRange: { start: '2026-09-01T20:00', end: '2026-09-01T22:00' },
        }),
      ],
    });
  }

  it('offers the Votable and Accepted toggles while voting', () => {
    const html = renderToString(OpponentPage(pageProps(datedSession('Voting'))));

    expect(html).toContain('aria-label="Accepted: Tu, Sep 1, 2026, 8:00 PM"');
    expect(html).toContain('aria-label="Your team may vote on Tu, Sep 1, 2026, 8:00 PM"');
  });

  it('renders no Votable or Accepted toggle when Confirmed', () => {
    const html = renderToString(OpponentPage(pageProps(datedSession('Confirmed'))));

    expect(html).not.toContain('type="checkbox"');
  });

  // User decision: "How it works" is open while voting, closed once Confirmed.
  it('opens "How it works" while voting', () => {
    const html = renderToString(OpponentPage(pageProps(datedSession('Voting'))));

    expect(html).toMatch(/<details id="opponent-workflow"[^>]* open=""/);
  });

  it('closes "How it works" and shows the confirmed note when Confirmed', () => {
    const html = renderToString(OpponentPage(pageProps(datedSession('Confirmed'))));

    expect(html).toMatch(
      /<details id="opponent-workflow"[^>]*data-persist-details="postpony-workflow-opponent">/,
    );
    expect(html).toContain('Voting and the roster are closed.');
  });
});

// User decision (ticket 19): in Confirmed the page leads with the result, like the Organizer page.
describe('OpponentPage head', () => {
  function headSession(overrides: Partial<Postponement>): Postponement {
    return aSession({
      organizerTeam: 'home',
      homeTeam: 'Ostermundigen',
      guestTeam: 'Thun',
      proposedDates: [
        aProposedDate({
          id: 'pd-a',
          dateTimeRange: { start: '2026-09-01T20:00', end: '2026-09-01T22:00' },
        }),
      ],
      ...overrides,
    });
  }

  function h1s(html: string): string[] {
    return [...html.matchAll(/<h1[^>]*>(.*?)<\/h1>/g)].map((match) => match[1] ?? '');
  }

  it('makes the confirmed date the only h1, with the match-up beneath, when Confirmed', () => {
    const html = renderToString(
      OpponentPage(
        pageProps(
          headSession({
            status: 'Confirmed',
            confirmedProposedDateId: 'pd-a',
          }),
        ),
      ),
    );

    expect(h1s(html)).toEqual(['Tu September 1 8:00 PM 2026']);
    expect(html).toContain(
      '<h1>Tu September 1 8:00 PM 2026</h1><p class="edit-head-matchup">Ostermundigen vs Thun</p>',
    );
  });

  it('keeps the opponent team name as the h1 while voting', () => {
    const html = renderToString(OpponentPage(pageProps(headSession({ status: 'Voting' }))));

    expect(h1s(html)).toEqual(['Thun']);
  });

  // Ticket 27: as on the Organizer page, the confirmed date leaves the list (it is the h1);
  // the other dates are history in a closed disclosure, by date, with no sort control.
  it('lists only the other dates, closed under "Other proposed dates", when Confirmed', () => {
    const html = renderToString(
      OpponentPage(
        pageProps(
          headSession({
            status: 'Confirmed',
            confirmedProposedDateId: 'pd-a',
            proposedDates: [
              aProposedDate({
                id: 'pd-a',
                dateTimeRange: { start: '2026-09-01T20:00', end: '2026-09-01T22:00' },
              }),
              aProposedDate({
                id: 'pd-b',
                dateTimeRange: { start: '2026-09-08T20:00', end: '2026-09-08T22:00' },
              }),
            ],
          }),
        ),
      ),
    );

    expect(html).toMatch(
      /<details id="opponent-dates" class="[^"]*"><summary><h2>Other proposed dates<\/h2><\/summary>/,
    );
    expect(html).toContain('<span class="date-num">September 8</span>');
    expect(html).not.toContain('<span class="date-num">September 1</span>');
    expect(html).not.toContain('Sort by');
  });

  describe('Confirmed, as on the Organizer page (ticket 30)', () => {
    function confirmedHead(overrides: Partial<Postponement> = {}): string {
      const html = renderToString(
        OpponentPage(
          pageProps(
            headSession({
              status: 'Confirmed',
              confirmedProposedDateId: 'pd-a',
              venues: [aVenue()],
              originalMatchDateTime: '2026-08-25T19:30',
              players: [
                aPlayer({ id: 'hp', name: 'Organizer Olga', teamId: 'home' }),
                aPlayer({ id: 'ap', name: 'Alice', teamId: 'away' }),
                aPlayer({ id: 'bp', name: 'Bob', teamId: 'away' }),
              ],
              votes: [
                aVote({ id: 'v0', proposedDateId: 'pd-a', participantId: 'hp', type: 'No' }),
                aVote({
                  id: 'v1',
                  proposedDateId: 'pd-a',
                  participantId: 'ap',
                  type: 'IfNecessary',
                }),
              ],
              ...overrides,
            }),
          ),
        ),
      );
      return /<header id="opponent-head"[\s\S]*?<\/header>/.exec(html)?.[0] ?? '';
    }

    it("orders the head: confirmed date, match-up, venue, the team's votes by name, meta line", () => {
      expect(confirmedHead()).toBe(
        '<header id="opponent-head" class="edit-head opponent-head">'
          + '<h1>Tu September 1 8:00 PM 2026</h1><p class="edit-head-matchup">Ostermundigen vs Thun</p>'
          + '<p class="edit-head-venue"><i aria-hidden="true">location_on</i>'
          + '<span>Turnhalle orange, UG, Schule Dennigkofen, Dennigkofenweg 169, 3072 Ostermundigen</span></p>'
          + '<ul class="vote-dots-list" role="list" aria-label="Votes team Thun">'
          + '<li><span class="vote-dot vote-dot--ifnecessary" aria-hidden="true"></span>Alice <span class="vote-dots-vote">If necessary</span></li>'
          + '<li><span class="vote-dot vote-dot--none" aria-hidden="true"></span>Bob <span class="vote-dots-vote">No vote (not joined)</span></li>'
          + '</ul>'
          + '<div class="edit-head-meta"><span>Originally Tu August 25 7:30 PM 2026</span>'
          + '<button type="button" id="status-chip" class="chip" popovertarget="status-chip-details">'
          + '<span>Status: Confirmed</span><i aria-hidden="true">expand_more</i></button>'
          + '<div id="status-chip-details" class="chip-details" popover="auto">'
          + '<p class="chip-details-title">Next steps</p><p>Export the date to your calendar.</p></div></div>'
          + '</header>',
      );
    });

    it('renders no venue line when the venue does not resolve', () => {
      expect(confirmedHead({ venues: [] })).not.toContain('edit-head-venue');
    });

    it('renders no votes list for a team without players', () => {
      expect(confirmedHead({ players: [] })).not.toContain('vote-dots-list');
    });

    it('renders no votes list when the view data carries no votes for the confirmed date', () => {
      const session = headSession({ status: 'Confirmed', confirmedProposedDateId: 'pd-a' });

      const html = renderToString(
        OpponentPage(pageProps(session, 'en-US', { confirmedDateVotes: undefined })),
      );

      expect(html).not.toContain('vote-dots-list');
    });

    it('shows the reopen count in the meta line once the postponement was reopened', () => {
      expect(confirmedHead({ reopenCount: 2 })).toContain(
        '<p>Export the date to your calendar.</p></div><span class="muted">Times reopened: 2</span></div>',
      );
    });

    it('replaces the text tally in the head; the history rows keep theirs', () => {
      const html = renderToString(
        OpponentPage(
          pageProps(
            headSession({
              status: 'Confirmed',
              confirmedProposedDateId: 'pd-a',
              proposedDates: [
                aProposedDate({
                  id: 'pd-a',
                  dateTimeRange: { start: '2026-09-01T20:00', end: '2026-09-01T22:00' },
                }),
                aProposedDate({
                  id: 'pd-b',
                  dateTimeRange: { start: '2026-09-08T20:00', end: '2026-09-08T22:00' },
                }),
              ],
            }),
          ),
        ),
      );

      expect(html.match(/class="team-tally"/g)).toHaveLength(1);
      expect(html.indexOf('class="team-tally"')).toBeGreaterThan(
        html.indexOf('id="opponent-dates"'),
      );
    });

    it('shows the status once, in the head: no separate status card', () => {
      const html = renderToString(
        OpponentPage(
          pageProps(
            headSession({
              status: 'Confirmed',
              confirmedProposedDateId: 'pd-a',
            }),
          ),
        ),
      );

      expect(html.match(/id="status-chip"/g)).toHaveLength(1);
      expect(html).not.toContain('<div class="side-block">');
    });
  });

  it('keeps the status card under "How it works" while voting', () => {
    const html = renderToString(OpponentPage(pageProps(headSession({ status: 'Voting' }))));

    expect(html).toMatch(
      /<div class="side-block"><button type="button" id="status-chip" class="chip" [^>]*><span>Status: Voting<\/span>/,
    );
    expect(html).toContain('<li>Send your players &#39;My team invitation link&#39;.</li>');
  });

  it('names no calendar export in the status steps when the confirmed date is no longer offered', () => {
    const session = headSession({
      status: 'Confirmed',
      confirmedProposedDateId: 'pd-a',
      proposedDates: [aProposedDate({ id: 'pd-a', votable: false })],
    });

    expect(renderToString(OpponentPage(pageProps(session)))).toContain(
      '<span id="status-chip">Status: Confirmed</span>',
    );
  });

  it('renders no date list when the confirmed date is the only one', () => {
    const html = renderToString(
      OpponentPage(
        pageProps(
          headSession({
            status: 'Confirmed',
            confirmedProposedDateId: 'pd-a',
          }),
        ),
      ),
    );

    expect(html).not.toContain('id="opponent-dates"');
  });

  // User decision (ticket 30): the Organizer page's surface and section styles, in Voting and Confirmed.
  it.each(['Voting', 'Confirmed'] as const)(
    "sits on the Organizer page's surface and column in %s",
    (status) => {
      const html = renderToString(
        OpponentPage(pageProps(headSession({ status, confirmedProposedDateId: 'pd-a' }))),
      );

      expect(html).toMatch(/<div class="organizer-page">(<header|<span) id="opponent-head"/);
      expect(html).toContain('<div id="opponent-view" class="edit-grid opponent-grid">');
    },
  );

  it("gives the roster the Organizer page's section heading style while voting", () => {
    const html = renderToString(OpponentPage(pageProps(headSession({ status: 'Voting' }))));

    expect(html).toContain(
      '<section id="opponent-roster" class="edit-section"><h2>Your team roster</h2>',
    );
  });

  it('keeps the full date list under "Proposed dates" while voting, with the Organizer page\'s section style', () => {
    const html = renderToString(OpponentPage(pageProps(headSession({ status: 'Voting' }))));

    expect(html).toContain(
      '<section id="opponent-dates" class="edit-section dates-list"><h2>Proposed dates</h2>',
    );
    expect(html).toContain('<span class="date-num">September 1</span>');
  });

  it('titles the document "Opponent captain" when no title is given', () => {
    const props = pageProps(headSession({ status: 'Voting' }));
    delete props.title;

    const html = renderToString(OpponentPage(props));

    expect(html).toContain('<title>Opponent captain');
  });

  it('falls back to the opponent team name when the confirmed date is missing', () => {
    const html = renderToString(
      OpponentPage(
        pageProps(
          headSession({
            status: 'Confirmed',
            confirmedProposedDateId: 'gone',
          }),
        ),
      ),
    );

    expect(h1s(html)).toEqual(['Thun']);
  });
});

describe('OpponentPage roster', () => {
  function rosterSession(status: Postponement['status']): Postponement {
    return aSession({
      status,
      organizerTeam: 'home',
      guestTeam: 'Thun',
      players: [aPlayer({ id: 'ap', name: 'Alice', teamId: 'away' })],
    });
  }

  it('offers Remove per player and the add-player form while the roster is open', () => {
    const html = renderToString(OpponentPage(pageProps(rosterSession('Voting'))));

    expect(html).toContain('aria-label="Remove Alice"');
    expect(html).toContain('<label for="playerName">New player name</label>');
  });
});

// User decision (ticket 30): the confirmed head names the team's votes, so Confirmed has no roster section.
describe('OpponentPage Confirmed view', () => {
  function confirmedSession(overrides: Partial<Postponement> = {}): Postponement {
    return aConfirmedSession({
      confirmedProposedDateId: 'pd-a',
      organizerTeam: 'home',
      guestTeam: 'Thun',
      players: [aPlayer({ id: 'ap', name: 'Alice', teamId: 'away' })],
      proposedDates: [
        aProposedDate({
          id: 'pd-a',
          dateTimeRange: { start: '2026-09-01T20:00', end: '2026-09-01T22:00' },
        }),
        aProposedDate({
          id: 'pd-b',
          dateTimeRange: { start: '2026-09-08T20:00', end: '2026-09-08T22:00' },
        }),
      ],
      ...overrides,
    });
  }

  function viewOf(session: Postponement): string {
    const html = renderToString(
      OpponentPage(pageProps(session, 'en-US', { opponentCaptainPassword: 'captain-pw' })),
    );
    return html.slice(html.indexOf('<div id="opponent-view"'));
  }

  it('renders no roster section and no player controls', () => {
    const view = viewOf(confirmedSession());

    expect(view).not.toContain('opponent-roster');
    expect(view).not.toContain('Your team roster');
    expect(view).not.toContain('Remove');
    expect(view).not.toContain('name="playerName"');
  });

  it('keeps the team\'s invite link, with its copy button, under "Sharing links" in the Organizer page\'s markup', () => {
    const href = `${BASE_URL}/join/test-session/away?token=away-player-pw`;

    expect(viewOf(confirmedSession())).toContain(
      '<section class="edit-section"><h2>Sharing links</h2><div class="invite" hx-boost:inherited="false">'
        + `<span><a href="${href}">My team invitation link (Thun)</a>`
        + `<button class="copy-btn" data-copy="${href}" data-copied-label="Copied to clipboard" `
        + 'aria-label="Copy to clipboard · My team invitation link (Thun)" type="button">'
        + '<i aria-hidden="true">content_copy</i></button></span></div></section>',
    );
  });

  it("leads the view with the calendar export, the page's only filled button", () => {
    const html = renderToString(
      OpponentPage(
        pageProps(confirmedSession(), 'en-US', { opponentCaptainPassword: 'captain-pw' }),
      ),
    );

    expect(html).toContain(
      '<div id="opponent-view" class="edit-grid opponent-grid"><div class="row wrap confirmed-actions">'
        + `<a class="button" href="${BASE_URL}/opponent/test-session/calendar.ics?opponentCaptainPassword=captain-pw" `
        + 'hx-boost="false" data-no-spinner="true">Export as calendar (.ics)</a></div>'
        + '<section class="edit-section"><h2>Sharing links</h2>',
    );
    expect(html.match(/class="button"/g)).toHaveLength(1);
    // Under "How it works".
    expect(html.indexOf('calendar.ics')).toBeGreaterThan(html.indexOf('id="opponent-workflow"'));
  });

  // As on the Organizer page: a file without its event is not offered.
  it('offers no calendar export when the confirmed date is hidden', () => {
    const view = viewOf(
      confirmedSession({
        proposedDates: [
          aProposedDate({
            id: 'pd-a',
            dateTimeRange: { start: '2026-09-01T20:00', end: '2026-09-01T22:00' },
            votable: false,
          }),
        ],
      }),
    );

    expect(view).not.toContain('calendar.ics');
    expect(view).toContain('Sharing links');
  });

  it('links no calendar export while voting', () => {
    expect(viewOf(confirmedSession({ status: 'Voting' }))).not.toContain('calendar.ics');
  });
});

describe('OpponentPage team invitation link', () => {
  it("renders the opponent team's join link with its player token and own-team label", () => {
    const session = aSession({
      organizerTeam: 'home',
      homeTeam: 'Ostermundigen',
      guestTeam: 'Thun',
      players: [aPlayer({ id: 'ap', teamId: 'away' })],
    });
    const html = renderToString(OpponentPage(pageProps(session)));

    expect(html).toContain(`href="${BASE_URL}/join/test-session/away?token=away-player-pw"`);
    expect(html).toContain('My team invitation link (Thun)');
    expect(html).toContain(`data-copy="${BASE_URL}/join/test-session/away?token=away-player-pw"`);
    expect(html).toContain('aria-label="Copy to clipboard"');
    expect(html).not.toContain(`href="${BASE_URL}/join/test-session/home?token=home-player-pw"`);
  });

  it('points at the home side when the organizer sits on the away side', () => {
    const session = aSession({
      organizerTeam: 'away',
      homeTeam: 'Ostermundigen',
      guestTeam: 'Thun',
    });
    const html = renderToString(OpponentPage(pageProps(session)));

    expect(html).toContain(`href="${BASE_URL}/join/test-session/home?token=home-player-pw"`);
    expect(html).toContain('My team invitation link (Ostermundigen)');
  });

  it('renders the plain label when the opponent side has no team name', () => {
    const session = aSession({ organizerTeam: 'home' });
    session.homeTeam = '';
    session.guestTeam = '';
    const html = renderToString(OpponentPage(pageProps(session)));

    expect(html).toContain(`href="${BASE_URL}/join/test-session/away?token=away-player-pw"`);
    expect(html).toContain('>My team invitation link</a>');
  });
});

describe('OpponentPage sort control', () => {
  const sortDates = [
    aProposedDate({
      id: 'pd-a',
      dateTimeRange: { start: '2026-09-01T20:00', end: '2026-09-01T22:00' },
      votable: true,
    }),
    aProposedDate({
      id: 'pd-b',
      dateTimeRange: { start: '2026-09-08T20:00', end: '2026-09-08T22:00' },
      votable: true,
    }),
    aProposedDate({
      id: 'pd-c',
      dateTimeRange: { start: '2026-09-15T20:00', end: '2026-09-15T22:00' },
      votable: true,
    }),
    aProposedDate({
      id: 'pd-d',
      dateTimeRange: { start: '2026-09-22T20:00', end: '2026-09-22T22:00' },
      votable: true,
    }),
  ];
  // Opponent-side availability: pd-a=1, pd-b=2, pd-c=2 (yes + if-necessary), pd-d=0.
  const sortVotes = [
    aVote({ proposedDateId: 'pd-a', participantId: 'ap1', type: 'Yes' }),
    aVote({ proposedDateId: 'pd-b', participantId: 'ap1', type: 'Yes' }),
    aVote({ proposedDateId: 'pd-b', participantId: 'ap2', type: 'Yes' }),
    aVote({ proposedDateId: 'pd-c', participantId: 'ap1', type: 'Yes' }),
    aVote({ proposedDateId: 'pd-c', participantId: 'ap2', type: 'IfNecessary' }),
  ];
  const session = aSession({
    organizerTeam: 'home',
    players: [aPlayer({ id: 'ap1', teamId: 'away' }), aPlayer({ id: 'ap2', teamId: 'away' })],
    proposedDates: sortDates,
    votes: sortVotes,
  });

  it('renders the Date/Availability radiogroup that requests the opponent view', () => {
    const html = renderToString(OpponentPage(pageProps(session)));

    expect(html).toContain('class="sort-control" role="radiogroup" aria-label="Sort by"');
    expect(html).toContain('name="sort" value="date" checked');
    expect(html).toContain('name="sort" value="availability"');
    expect(html).toContain('hx-get="/opponent/test-session"');
    expect(html).toContain('hx-target="#opponent-view"');
    expect(html).toContain('hx-push-url="true"');
  });

  it('groups by the opponent team availability bands when sorted by availability', () => {
    const html = renderToString(
      OpponentPage(pageProps(session, 'en-US', { sort: 'availability' })),
    );

    expect(html).toContain('<span>Reduced strength (2)</span>');
    expect(html).toContain('<span>Not playable (2)</span>');
    // The rendered bands explain themselves in tooltips on the shared heading.
    for (const [kind, tooltip] of [
      ['reducedStrength', 'Below full strength, but enough to play short-handed (2 players).'],
      ['notPlayable', 'Not enough available players, or a date you closed.'],
    ] as const) {
      expect(html).toContain(`id="rail-group-${kind}-tooltip"`);
      expect(html).toContain(`aria-describedby="rail-group-${kind}-tooltip"`);
      expect(html).toContain(tooltip);
    }
    // No band without dates is rendered; the availability sort never shows ISO weeks.
    expect(html).not.toContain('Full strength (');
    expect(html).not.toContain('>Week ');

    // Within "Reduced strength" Sep 8 precedes Sep 15; not playable follows.
    const sep8 = html.indexOf('>September 8<');
    const sep15 = html.indexOf('>September 15<');
    const sep1 = html.indexOf('>September 1<');
    const sep22 = html.indexOf('>September 22<');
    expect(sep8).toBeGreaterThan(-1);
    expect(sep8).toBeLessThan(sep15);
    expect(sep15).toBeLessThan(sep1);
    expect(sep1).toBeLessThan(sep22);
  });

  it('shows the match-format range in both reduced-strength help texts', () => {
    const customSession: Postponement = {
      ...session,
      matchFormat: { name: 'Custom', minPlayers: 2, maxPlayers: 5 },
    };
    const html = renderToString(
      OpponentPage(pageProps(customSession, 'en-US', { sort: 'availability' })),
    );

    expect(html).toContain('reduced strength (2-4 players)');
    expect(html).toContain('short-handed (2-4 players).');
  });

  it('restores ISO-week grouping when sorted by date', () => {
    const html = renderToString(OpponentPage(pageProps(session, 'en-US', { sort: 'date' })));

    expect(html).toContain('Week 36');
    expect(html).toContain('Week 37');
    expect(html).toContain('Week 38');
    expect(html).toContain('Week 39');
    expect(html).not.toContain('Not playable (');
    // Week heads are plain headings: no band tooltip, nothing keyboard-focusable.
    expect(html).not.toContain('rail-group-');
    expect(html).not.toContain('tabindex');
  });

  it('drives the availability bands from the opponent team when the organizer is away', () => {
    const awaySession = aSession({
      organizerTeam: 'away',
      players: [aPlayer({ id: 'hp1', teamId: 'home' }), aPlayer({ id: 'hp2', teamId: 'home' })],
      proposedDates: sortDates,
      votes: [aVote({ proposedDateId: 'pd-a', participantId: 'hp1', type: 'Yes' })],
    });
    const html = renderToString(
      OpponentPage(pageProps(awaySession, 'en-US', { sort: 'availability' })),
    );

    expect(html).toContain('<span>Not playable (4)</span>');
    expect(html).not.toContain('<span>Reduced strength (');
    // Only pd-a has home availability, so it leads the list.
    expect(html.indexOf('>September 1<')).toBeLessThan(html.indexOf('>September 8<'));
  });

  it('hides the sort control when only one date exists', () => {
    const single = aSession({
      organizerTeam: 'home',
      proposedDates: [aProposedDate({ id: 'pd-1', votable: true })],
    });
    const html = renderToString(OpponentPage(pageProps(single)));

    expect(html).not.toContain('sort-control');
    expect(html).not.toContain('role="radiogroup"');
  });
});

describe('OpponentPage schedule re-check', () => {
  const identities = {
    home: { championship: 'MTTV 26/27', group: '219397', teamtable: '1732195' },
    away: { championship: 'MTTV 26/27', group: '219397', teamtable: '1732193' },
  };

  function checkableSession(): Postponement {
    return aSession({
      organizerTeam: 'home',
      homeTeamIdentity: identities.home,
      guestTeamIdentity: identities.away,
      players: [aPlayer({ id: 'ap', teamId: 'away' })],
      proposedDates: [
        aProposedDate({
          id: 'pd-1',
          dateTimeRange: { start: '2026-09-01T20:00', end: '2026-09-01T22:00' },
          votable: true,
          clashes: { home: [], away: [] },
        }),
      ],
    });
  }

  it('renders the re-check button when the opponent side has a team identity', () => {
    const html = renderToString(OpponentPage(pageProps(checkableSession())));

    expect(html).toContain('/opponent/test-session/refresh-clashes');
    expect(html).toContain('Refresh schedule check');
    expect(html).toContain('aria-describedby="opponent-refresh-clash-tooltip"');
    // The id lets htmx put the focus back on the button after the swap.
    expect(html).toContain('id="opponent-refresh-clashes"');
  });

  describe('tooltip', () => {
    const TEXT = 'Re-check your team&#39;s schedule on click-tt.ch.';
    // 14:05 in Switzerland.
    const CHECKED = '2026-12-22T13:05:00.000Z';
    const EARLIER = '2026-12-01T13:05:00.000Z';

    function tooltipOf(
      overrides: Pick<Postponement, 'checkTimes' | 'organizerTeam'>,
      locale: AppLocale = 'en-US',
    ): string | undefined {
      const session = { ...checkableSession(), ...overrides };
      const html = renderToString(OpponentPage(pageProps(session, locale)));
      return /role="tooltip" id="opponent-refresh-clash-tooltip">([^<]*)</.exec(html)?.[1];
    }

    it.each([
      ['home', { home: EARLIER, away: CHECKED, venueOccupancy: EARLIER }],
      ['away', { home: CHECKED, away: EARLIER, venueOccupancy: EARLIER }],
    ] as const)(
      "ends with the own side's Check Time only (Organizer: %s)",
      (organizerTeam, checkTimes) => {
        expect(tooltipOf({ organizerTeam, checkTimes })).toBe(
          `${TEXT} Last checked: Tu December 22 2:05 PM 2026.`,
        );
      },
    );

    it('names no time while the own side was never checked', () => {
      expect(tooltipOf({ organizerTeam: 'home', checkTimes: { home: CHECKED } })).toBe(TEXT);
    });

    it('is worded in German for de-CH', () => {
      expect(tooltipOf({ organizerTeam: 'home', checkTimes: { away: CHECKED } }, 'de-CH')).toBe(
        'Spielplan deines Teams auf click-tt.ch erneut prüfen. Zuletzt geprüft: Di 22. Dezember 14:05 2026.',
      );
    });
  });

  it('offers no re-check button when the opponent side has no team identity', () => {
    const session = checkableSession();
    delete session.guestTeamIdentity;
    const html = renderToString(OpponentPage(pageProps(session)));

    expect(html).not.toContain('refresh-clashes');
    expect(html).not.toContain('Refresh schedule check');
  });

  it('offers no re-check button when no dates exist', () => {
    const session = checkableSession();
    session.proposedDates = [];
    const html = renderToString(OpponentPage(pageProps(session)));

    expect(html).not.toContain('refresh-clashes');
  });

  // Ticket 27: a Confirmed Postponement no longer changes, so a re-check has nothing to inform.
  it('offers no re-check button when Confirmed', () => {
    const session = {
      ...checkableSession(),
      status: 'Confirmed' as const,
      confirmedProposedDateId: 'pd-1',
    };
    const html = renderToString(OpponentPage(pageProps(session)));

    expect(html).not.toContain('refresh-clashes');
  });

  it.each([
    ['refresh-failed', 'Couldn&#39;t refresh the schedule check — showing the previous results.'],
    ['check-failed', 'Schedule check failed. Try again with &quot;Refresh schedule check&quot;.'],
  ] as const)('shows the %s notice as one alert', (checkNotice, text) => {
    const html = renderToString(
      OpponentPage(pageProps(checkableSession(), 'en-US', { checkNotice })),
    );

    expect(html).toContain(`<p class="error-text mt-2" role="alert">${text}</p>`);
    expect(shownAlerts(html)).toHaveLength(1);
  });

  it('shows no alert without a check notice', () => {
    const html = renderToString(OpponentPage(pageProps(checkableSession(), 'en-US')));

    expect(shownAlerts(html)).toEqual([]);
  });
});
