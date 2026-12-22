import { describe, expect, test } from 'vitest';
import {
  aConfirmedSession,
  aProposedDate,
  aSession,
  withoutVenueNumber,
} from './__test-utils__/builders';
import { CLASH_BUFFER_HOURS } from './clashes';
import { buildIcal, type IcalLink, icalFilename, icalResponseHeaders } from './ical';
import type { Postponement, Team, Venue } from './models';

const BASE_URL = 'https://game-scheduler.localhost:3000';

function venue(overrides: Partial<Venue> = {}): Venue {
  return {
    venueNumber: 1,
    name: 'Turnhalle orange',
    shortName: 'Turnhalle orange',
    address: 'Dennigkofenweg 169',
    postalCode: '3072',
    city: 'Ostermundigen',
    ...overrides,
  };
}

/** Splits the serialized calendar into physical lines (after folding). */
function lines(ical: string): string[] {
  return ical.split('\r\n');
}

/** Splits into content lines, keeping each physical (folded) line separate. */
function contentLines(ical: string): string[] {
  return ical.split('\r\n').filter((line) => line.length > 0);
}

function propertyLines(ical: string, name: string): string[] {
  return contentLines(ical).filter((line) => line.startsWith(name));
}

function eventBlock(ical: string, uid: string): string {
  const start = ical.indexOf(`UID:${uid}@postpony`);
  expect(start).toBeGreaterThan(-1);
  const end = ical.indexOf('END:VEVENT', start);
  return ical.slice(start, end);
}

/** Unfolds continuation lines and returns the unescaped logical DESCRIPTION of one event. */
function descriptionOf(ical: string, uid: string): string {
  const block = eventBlock(ical.replace(/\r\n /g, ''), uid);
  const line = block.split('\n').find((l) => l.startsWith('DESCRIPTION:'));
  expect(line).toBeDefined();
  return (line ?? '').slice('DESCRIPTION:'.length).replace(/\r$/, '').replace(/\\n/g, '\n');
}

/** Unfolds continuation lines and returns the raw URL property of one event. */
function urlOf(ical: string, uid: string): string {
  const block = eventBlock(ical.replace(/\r\n /g, ''), uid);
  const line = block.split('\n').find((l) => l.startsWith('URL:'));
  expect(line).toBeDefined();
  return (line ?? '').slice('URL:'.length).replace(/\r$/, '');
}

/** Unfolds continuation lines and returns the raw X-ALT-DESC value of one event. */
function altDescOf(ical: string, uid: string): string {
  const block = eventBlock(ical.replace(/\r\n /g, ''), uid);
  const line = block.split('\n').find((l) => l.startsWith('X-ALT-DESC;FMTTYPE=text/html:'));
  expect(line).toBeDefined();
  return (line ?? '').slice('X-ALT-DESC;FMTTYPE=text/html:'.length).replace(/\r$/, '');
}

describe('buildIcal', () => {
  test('emits a VCALENDAR with the standard header fields and the match name as calendar name', () => {
    const session = aSession({
      name: 'Thun vs Ostermundigen',
      proposedDates: [aProposedDate()],
    });

    const ical = buildIcal(session, {
      baseUrl: BASE_URL,
      locale: 'de-CH',
      now: new Date('2026-09-01T10:00:00Z'),
      link: { kind: 'joinPage', team: 'home' },
    });

    expect(ical).toMatch(/^BEGIN:VCALENDAR\r\n/);
    expect(ical).toMatch(/END:VCALENDAR\r\n$/);
    expect(contentLines(ical)).toEqual(
      expect.arrayContaining([
        'VERSION:2.0',
        'CALSCALE:GREGORIAN',
        'METHOD:PUBLISH',
        'X-WR-CALNAME:Thun vs Ostermundigen',
      ]),
    );
    expect(ical).toMatch(/PRODID:.+/);
  });

  test('emits one VEVENT per votable date in ascending order and excludes non-votable dates', () => {
    const session = aSession({
      status: 'Voting',
      proposedDates: [
        aProposedDate({
          id: 'pd-later',
          dateTimeRange: { start: '2026-09-12T18:00', end: '2026-09-12T18:00' },
          votable: true,
        }),
        aProposedDate({
          id: 'pd-closed',
          dateTimeRange: { start: '2026-09-01T18:00', end: '2026-09-01T18:00' },
          votable: false,
        }),
        aProposedDate({
          id: 'pd-earlier',
          dateTimeRange: { start: '2026-09-05T18:00', end: '2026-09-05T18:00' },
          votable: true,
        }),
      ],
    });

    const ical = buildIcal(session, {
      baseUrl: BASE_URL,
      locale: 'de-CH',
      now: new Date('2026-09-01T10:00:00Z'),
      link: { kind: 'joinPage', team: 'home' },
    });

    const uidLines = propertyLines(ical, 'UID:').map((line) => line.slice('UID:'.length));
    expect(uidLines).toEqual(['pd-earlier@postpony', 'pd-later@postpony']);
    expect(ical).not.toContain('pd-closed@postpony');
  });

  test('orders dates with identical starts by id as a deterministic tie-break', () => {
    const session = aSession({
      status: 'Voting',
      proposedDates: [
        aProposedDate({
          id: 'pd-b',
          dateTimeRange: { start: '2026-09-05T18:00', end: '2026-09-05T18:00' },
        }),
        aProposedDate({
          id: 'pd-a',
          dateTimeRange: { start: '2026-09-05T18:00', end: '2026-09-05T18:00' },
        }),
      ],
    });

    const ical = buildIcal(session, {
      baseUrl: BASE_URL,
      locale: 'de-CH',
      now: new Date('2026-09-01T10:00:00Z'),
      link: { kind: 'joinPage', team: 'home' },
    });

    const uidLines = propertyLines(ical, 'UID:').map((line) => line.slice('UID:'.length));
    expect(uidLines).toEqual(['pd-a@postpony', 'pd-b@postpony']);
  });

  test('holds only the locked date once Confirmed, marked STATUS:CONFIRMED', () => {
    const session = aConfirmedSession({
      confirmedProposedDateId: 'pd-confirmed',
      proposedDates: [
        aProposedDate({
          id: 'pd-confirmed',
          accepted: true,
          dateTimeRange: { start: '2026-09-05T18:00', end: '2026-09-05T18:00' },
        }),
        aProposedDate({
          id: 'pd-other',
          dateTimeRange: { start: '2026-09-12T18:00', end: '2026-09-12T18:00' },
        }),
      ],
    });

    const ical = buildIcal(session, {
      baseUrl: BASE_URL,
      locale: 'de-CH',
      now: new Date('2026-09-01T10:00:00Z'),
      link: { kind: 'joinPage', team: 'home' },
    });

    expect(propertyLines(ical, 'UID')).toEqual(['UID:pd-confirmed@postpony']);
    expect(eventBlock(ical, 'pd-confirmed')).toContain('STATUS:CONFIRMED');
  });

  test('holds no event once Confirmed when the confirmed date is gone', () => {
    const session = aConfirmedSession({
      confirmedProposedDateId: 'deleted',
      proposedDates: [aProposedDate({ id: 'pd-other' })],
    });

    const ical = buildIcal(session, {
      baseUrl: BASE_URL,
      locale: 'de-CH',
      now: new Date('2026-09-01T10:00:00Z'),
      link: { kind: 'joinPage', team: 'home' },
    });

    expect(ical).not.toContain('BEGIN:VEVENT');
  });

  test('treats the formerly-confirmed date as TENTATIVE again after a reopen', () => {
    const session = aSession({
      status: 'Voting',
      reopenCount: 1,
      confirmedProposedDateId: 'pd-confirmed',
      proposedDates: [
        aProposedDate({
          id: 'pd-confirmed',
          dateTimeRange: { start: '2026-09-05T18:00', end: '2026-09-05T18:00' },
        }),
      ],
    });

    const ical = buildIcal(session, {
      baseUrl: BASE_URL,
      locale: 'de-CH',
      now: new Date('2026-09-01T10:00:00Z'),
      link: { kind: 'joinPage', team: 'home' },
    });

    expect(ical).toContain('STATUS:TENTATIVE');
    expect(ical).not.toContain('STATUS:CONFIRMED');
  });

  test('encodes DTSTART as Europe/Zurich wall-clock and DTEND = DTSTART + CLASH_BUFFER_HOURS', () => {
    const session = aSession({
      proposedDates: [
        aProposedDate({ dateTimeRange: { start: '2026-09-05T18:00', end: '2026-09-05T18:00' } }),
      ],
    });

    const ical = buildIcal(session, {
      baseUrl: BASE_URL,
      locale: 'de-CH',
      now: new Date('2026-09-01T10:00:00Z'),
      link: { kind: 'joinPage', team: 'home' },
    });

    const block = eventBlock(ical, 'proposed-date-1');
    expect(block).toContain('DTSTART;TZID=Europe/Zurich:20260905T180000');
    expect(block).toContain(
      `DTEND;TZID=Europe/Zurich:20260905T${String(18 + CLASH_BUFFER_HOURS).padStart(2, '0')}0000`,
    );
  });

  test('resolves LOCATION via the stored venueNumber and falls back to venue 1 when absent', () => {
    const session = aSession({
      venues: [
        venue({
          venueNumber: 1,
          name: 'Turnhalle orange',
          address: 'Dennigkofenweg 169',
          postalCode: '3072',
          city: 'Ostermundigen',
        }),
        venue({
          venueNumber: 2,
          name: 'Turnhalle grün',
          address: 'Dennigkofenweg 170',
          postalCode: '3072',
          city: 'Ostermundigen',
        }),
      ],
      proposedDates: [
        aProposedDate({ id: 'pd-2', venueNumber: 2 }),
        withoutVenueNumber(aProposedDate({ id: 'pd-legacy' })),
      ],
    });

    const ical = buildIcal(session, {
      baseUrl: BASE_URL,
      locale: 'de-CH',
      now: new Date('2026-09-01T10:00:00Z'),
      link: { kind: 'joinPage', team: 'home' },
    });

    // Unfold continuation lines so the logical content line can be asserted whole.
    const unfolded = ical.replace(/\r\n /g, '');

    // Commas are RFC-escaped in the raw value, so assert on comma-free substrings.
    const block2 = eventBlock(unfolded, 'pd-2');
    expect(block2).toContain('LOCATION:Turnhalle grün');
    expect(block2).toContain('Dennigkofenweg 170');
    expect(block2).toContain('3072 Ostermundigen');
    const blockLegacy = eventBlock(unfolded, 'pd-legacy');
    expect(blockLegacy).toContain('LOCATION:Turnhalle orange');
    expect(blockLegacy).toContain('Dennigkofenweg 169');
  });

  test('omits LOCATION when the venue cannot be resolved (no scraped venues)', () => {
    const session = aSession({
      venues: [],
      proposedDates: [aProposedDate()],
    });

    const ical = buildIcal(session, {
      baseUrl: BASE_URL,
      locale: 'de-CH',
      now: new Date('2026-09-01T10:00:00Z'),
      link: { kind: 'joinPage', team: 'home' },
    });

    expect(eventBlock(ical, 'proposed-date-1')).not.toContain('LOCATION:');
  });

  test.each([
    ['de-CH', 'SUMMARY:Verschiebung: Thun gegen Ostermundigen'],
    ['en-US', 'SUMMARY:Postponement: Thun vs Ostermundigen'],
  ] as const)('names the two teams in the SUMMARY, in the language of %s', (locale, summary) => {
    const session = aSession({
      name: 'Thun vs Ostermundigen – 29.08.2026 16:00',
      homeTeam: 'Thun',
      guestTeam: 'Ostermundigen',
      proposedDates: [aProposedDate()],
    });

    const ical = buildIcal(session, {
      baseUrl: BASE_URL,
      locale,
      now: new Date('2026-09-01T10:00:00Z'),
      link: { kind: 'joinPage', team: 'home' },
    });

    expect(propertyLines(ical, 'SUMMARY:')).toEqual([summary]);
  });

  test('names a side without a stored club name by its role in the SUMMARY', () => {
    const session = aSession({ homeTeam: '', guestTeam: '', proposedDates: [aProposedDate()] });

    const ical = buildIcal(session, {
      baseUrl: BASE_URL,
      locale: 'en-US',
      now: new Date('2026-09-01T10:00:00Z'),
      link: { kind: 'joinPage', team: 'home' },
    });

    expect(propertyLines(ical, 'SUMMARY:')).toEqual([
      'SUMMARY:Postponement: Home team vs Away team',
    ]);
  });

  test('puts the locale-formatted original match date and the linked page into DESCRIPTION', () => {
    const session = aSession({
      originalMatchDateTime: '2026-08-29T16:00',
      proposedDates: [aProposedDate()],
    });

    const icalDe = buildIcal(session, {
      baseUrl: BASE_URL,
      locale: 'de-CH',
      now: new Date('2026-09-01T10:00:00Z'),
      link: { kind: 'joinPage', team: 'home' },
    });
    const icalEn = buildIcal(session, {
      baseUrl: BASE_URL,
      locale: 'en-US',
      now: new Date('2026-09-01T10:00:00Z'),
      link: { kind: 'joinPage', team: 'home' },
    });

    expect(descriptionOf(icalDe, 'proposed-date-1').split('\n')).toEqual([
      'Ursprünglicher Termin: 29.08.2026 16:00',
      `${BASE_URL}/join/${session.id}/home?token=home-player-pw`,
    ]);
    // Unfold continuation lines so the English date can be found whole.
    const blockEn = eventBlock(icalEn.replace(/\r\n /g, ''), 'proposed-date-1');
    expect(blockEn).toContain('DESCRIPTION:Original Date: 08/29/2026 04:00 pm\\n');
    expect(blockEn).toContain('<b>Original Date: 08/29/2026 04:00 pm</b>');
  });

  test('names an original match without a time by its date alone', () => {
    const session = aSession({
      originalMatchDateTime: '2026-08-29',
      proposedDates: [aProposedDate({ id: 'proposed-date-1' })],
    });

    const ical = buildIcal(session, {
      baseUrl: BASE_URL,
      locale: 'de-CH',
      now: new Date('2026-09-01T10:00:00Z'),
      link: { kind: 'joinPage', team: 'home' },
    });

    expect(descriptionOf(ical, 'proposed-date-1').split('\n')[0]).toBe(
      'Ursprünglicher Termin: 29.08.2026',
    );
    expect(altDescOf(ical, 'proposed-date-1')).toContain(
      '<b>Ursprünglicher Termin: 29.08.2026</b>',
    );
  });

  test('emits an X-ALT-DESC HTML rendition of the description with a pretty join-page link', () => {
    const session = aSession({
      id: 'sess-1',
      originalMatchDateTime: '2026-08-29T16:00',
      proposedDates: [aProposedDate({ id: 'proposed-date-1' })],
    });

    const ical = buildIcal(session, {
      baseUrl: BASE_URL,
      locale: 'de-CH',
      now: new Date('2026-09-01T10:00:00Z'),
      link: { kind: 'joinPage', team: 'home' },
      linkLabels: { open: 'Open the postponement' },
    });

    expect(altDescOf(ical, 'proposed-date-1')).toBe(
      `<b>Ursprünglicher Termin: 29.08.2026 16:00</b><br><a href="${BASE_URL}/join/sess-1/home?token=home-player-pw">Open the postponement</a>`,
    );
    expect(ical).toContain('X-ALT-DESC;FMTTYPE=text/html:');
  });

  test('falls back to the raw URL as anchor when no link labels are supplied', () => {
    const session = aSession({
      id: 'sess-1',
      proposedDates: [aProposedDate({ id: 'proposed-date-1' })],
    });

    const ical = buildIcal(session, {
      baseUrl: BASE_URL,
      locale: 'de-CH',
      now: new Date('2026-09-01T10:00:00Z'),
      link: { kind: 'joinPage', team: 'home' },
    });

    const joinUrl = `${BASE_URL}/join/sess-1/home?token=home-player-pw`;
    expect(altDescOf(ical, 'proposed-date-1')).toBe(`<a href="${joinUrl}">${joinUrl}</a>`);
  });

  test('keeps UID identical across two builds of the same session regardless of DTSTAMP', () => {
    const session = aSession({
      proposedDates: [aProposedDate({ id: 'pd-1' }), aProposedDate({ id: 'pd-2' })],
    });

    const first = buildIcal(session, {
      baseUrl: BASE_URL,
      locale: 'de-CH',
      now: new Date('2026-09-01T10:00:00Z'),
      link: { kind: 'joinPage', team: 'home' },
    });
    const second = buildIcal(session, {
      baseUrl: BASE_URL,
      locale: 'de-CH',
      now: new Date('2026-09-02T10:00:00Z'),
      link: { kind: 'joinPage', team: 'home' },
    });

    expect(propertyLines(first, 'UID:')).toEqual(propertyLines(second, 'UID:'));
    expect(first).not.toBe(second);
  });

  test('serializes with CRLF line endings and escapes text values', () => {
    const session = aSession({
      name: 'Special; Match, Co',
      homeTeam: 'Thun; Club, 1',
      guestTeam: 'Ostermundigen',
      venues: [venue({ name: 'Turnhalle, orange; UG' })],
      proposedDates: [aProposedDate()],
    });

    const ical = buildIcal(session, {
      baseUrl: BASE_URL,
      locale: 'de-CH',
      now: new Date('2026-09-01T10:00:00Z'),
      link: { kind: 'joinPage', team: 'home' },
    });

    expect(ical).not.toMatch(/(^|[^\r])\n/);
    expect(lines(ical)).toContain('X-WR-CALNAME:Special\\; Match\\, Co');
    expect(ical).toContain('SUMMARY:Verschiebung: Thun\\; Club\\, 1 gegen Ostermundigen');
    expect(ical).toContain(
      'LOCATION:Turnhalle\\, orange\\; UG\\, Dennigkofenweg 169\\, 3072 Ostermundigen',
    );
  });

  test('escapes newlines in text values as \\n', () => {
    const session = aSession({
      name: 'Line One\nLine Two',
      proposedDates: [aProposedDate()],
    });

    const ical = buildIcal(session, {
      baseUrl: BASE_URL,
      locale: 'de-CH',
      now: new Date('2026-09-01T10:00:00Z'),
      link: { kind: 'joinPage', team: 'home' },
    });

    expect(ical).toContain('X-WR-CALNAME:Line One\\nLine Two');
  });

  test('folds content lines at 75 octets with a leading-space continuation', () => {
    const session = aSession({
      venues: [
        venue({
          name: 'Turnhalle orange, UG, Schule Dennigkofen, Schulhausstrasse 12',
          address: 'Dennigkofenweg 169, 1. Obergeschoss, Eingang West, Postfach 22',
        }),
      ],
      proposedDates: [aProposedDate()],
    });

    const ical = buildIcal(session, {
      baseUrl: BASE_URL,
      locale: 'de-CH',
      now: new Date('2026-09-01T10:00:00Z'),
      link: { kind: 'joinPage', team: 'home' },
    });

    const encoder = new TextEncoder();
    for (const line of lines(ical)) {
      expect(encoder.encode(line).length).toBeLessThanOrEqual(75);
    }
    expect(ical).toMatch(/\r\n /);
  });

  test('emits an empty VCALENDAR with no VEVENT when nothing is votable', () => {
    const session = aSession({
      proposedDates: [aProposedDate({ votable: false })],
    });

    const ical = buildIcal(session, {
      baseUrl: BASE_URL,
      locale: 'de-CH',
      now: new Date('2026-09-01T10:00:00Z'),
      link: { kind: 'joinPage', team: 'home' },
    });

    expect(ical).not.toContain('VEVENT');
    expect(ical).toContain('BEGIN:VCALENDAR');
  });

  test('emits DTSTAMP in UTC format from the now seam', () => {
    const session = aSession({ proposedDates: [aProposedDate()] });

    const ical = buildIcal(session, {
      baseUrl: BASE_URL,
      locale: 'de-CH',
      now: new Date('2026-09-01T10:00:00Z'),
      link: { kind: 'joinPage', team: 'home' },
    });

    expect(ical).toContain('DTSTAMP:20260901T100000Z');
  });

  test('accepts Proposed Dates stored with minute precision', () => {
    const session = aSession({
      proposedDates: [
        aProposedDate({
          dateTimeRange: {
            start: '2026-09-05T18:00',
            end: '2026-09-05T18:00',
          },
        }),
      ] as Postponement['proposedDates'],
    });

    const ical = buildIcal(session, {
      baseUrl: BASE_URL,
      locale: 'de-CH',
      now: new Date('2026-09-01T10:00:00Z'),
      link: { kind: 'joinPage', team: 'home' },
    });

    expect(eventBlock(ical, 'proposed-date-1')).toContain(
      'DTSTART;TZID=Europe/Zurich:20260905T180000',
    );
  });
});

describe('buildIcal vote links (join export)', () => {
  const NOW = new Date('2026-09-01T10:00:00Z');

  test('emits exactly three choice links per date, each with token and playerId and correct value', () => {
    const session = aSession({
      id: 'sess-1',
      status: 'Voting',
      proposedDates: [aProposedDate({ id: 'date-a' }), aProposedDate({ id: 'date-b' })],
    });

    const ical = buildIcal(session, {
      baseUrl: BASE_URL,
      locale: 'de-CH',
      now: NOW,
      link: {
        kind: 'poll',
        team: 'home',
        token: 'tok-123',
        playerId: 'pl-1',
        labels: { action: 'Abstimmen', yes: 'Ja', no: 'Nein', ifNecessary: 'notfalls' },
      },
    });

    for (const dateId of ['date-a', 'date-b']) {
      const desc = descriptionOf(ical, dateId);
      expect(desc).toContain(`vote-${dateId}=Yes`);
      expect(desc).toContain(`vote-${dateId}=IfNecessary`);
      expect(desc).toContain(`vote-${dateId}=No`);
      // The poll link plus the three choice links.
      expect(desc.match(/token=tok-123/g)).toHaveLength(4);
      expect(desc.match(/playerId=pl-1/g)).toHaveLength(4);
    }
  });

  test('omits playerId from every link when the export is not personalized', () => {
    const session = aSession({
      id: 'sess-1',
      status: 'Voting',
      proposedDates: [aProposedDate({ id: 'date-a' })],
    });

    const ical = buildIcal(session, {
      baseUrl: BASE_URL,
      locale: 'de-CH',
      now: NOW,
      link: {
        kind: 'poll',
        team: 'home',
        token: 'tok-123',
        labels: { action: 'Vote', yes: 'Yes', no: 'No', ifNecessary: 'if necessary' },
      },
    });

    const desc = descriptionOf(ical, 'date-a');
    expect(desc).toContain('vote-date-a=Yes');
    expect(desc).not.toContain('playerId=');
    expect(urlOf(ical, 'date-a')).toBe(`${BASE_URL}/join/sess-1/home/vote?token=tok-123`);
  });

  test('emits a single URL property pointing at the poll, personalized only when playerId is set', () => {
    const session = aSession({
      id: 'sess-1',
      status: 'Voting',
      proposedDates: [aProposedDate({ id: 'date-a' })],
    });

    const personalized = buildIcal(session, {
      baseUrl: BASE_URL,
      locale: 'de-CH',
      now: NOW,
      link: {
        kind: 'poll',
        team: 'home',
        token: 'tok-123',
        playerId: 'pl-1',
        labels: { action: 'Vote', yes: 'Yes', no: 'No', ifNecessary: 'if necessary' },
      },
    });
    expect(urlOf(personalized, 'date-a')).toBe(
      `${BASE_URL}/join/sess-1/home/vote?token=tok-123&playerId=pl-1`,
    );
    expect(
      eventBlock(personalized.replace(/\r\n /g, ''), 'date-a')
        .split('\n')
        .filter((l) => l.startsWith('URL:')),
    ).toHaveLength(1);
    expect(urlOf(personalized, 'date-a')).not.toContain('vote-');
  });

  test('uses the vote labels exactly as given', () => {
    const session = aSession({
      id: 'sess-1',
      status: 'Voting',
      originalMatchDateTime: '2026-08-29T16:00',
      proposedDates: [aProposedDate({ id: 'date-a' })],
    });

    const ical = buildIcal(session, {
      baseUrl: BASE_URL,
      locale: 'de-CH',
      now: NOW,
      link: {
        kind: 'poll',
        team: 'home',
        token: 'tok-123',
        labels: {
          action: 'Stimm ab',
          yes: 'Ja bitte',
          no: 'Nein danke',
          ifNecessary: 'Notfalls schon',
        },
      },
    });

    const desc = descriptionOf(ical, 'date-a');
    expect(desc.split('\n')).toEqual([
      'Ursprünglicher Termin: 29.08.2026 16:00',
      // The poll itself names the page, as `URL:` does.
      `${BASE_URL}/join/sess-1/home/vote?token=tok-123`,
      'Stimm ab:',
      'Ja bitte https://game-scheduler.localhost:3000/join/sess-1/home/vote?token=tok-123&vote-date-a=Yes',
      'Notfalls schon https://game-scheduler.localhost:3000/join/sess-1/home/vote?token=tok-123&vote-date-a=IfNecessary',
      'Nein danke https://game-scheduler.localhost:3000/join/sess-1/home/vote?token=tok-123&vote-date-a=No',
    ]);
  });

  test('renders the X-ALT-DESC with pretty poll and vote anchors and HTML-escaped hrefs', () => {
    const session = aSession({
      id: 'sess-1',
      status: 'Voting',
      proposedDates: [aProposedDate({ id: 'date-a' })],
    });

    const ical = buildIcal(session, {
      baseUrl: BASE_URL,
      locale: 'de-CH',
      now: NOW,
      link: {
        kind: 'poll',
        team: 'home',
        token: 'tok-123',
        labels: { action: 'Vote', yes: 'Yes', no: 'No', ifNecessary: 'if necessary' },
      },
      linkLabels: {
        open: 'Open the poll',
        yes: 'Vote yes',
        ifNecessary: 'Vote if necessary',
        no: 'Vote no',
      },
    });

    const voteHref = (value: string): string =>
      `${BASE_URL}/join/sess-1/home/vote?token=tok-123&amp;vote-date-a=${value}`;
    expect(altDescOf(ical, 'date-a')).toBe(
      `<a href="${BASE_URL}/join/sess-1/home/vote?token=tok-123">Open the poll</a>`
        + '<br><b>Vote:</b><br><ul>'
        + `<li><a href="${voteHref('Yes')}">Vote yes</a></li>`
        + `<li><a href="${voteHref('IfNecessary')}">Vote if necessary</a></li>`
        + `<li><a href="${voteHref('No')}">Vote no</a></li>`
        + '</ul>',
    );
  });

  test('URL-escapes token and playerId and keeps all lines within 75 octets', () => {
    const session = aSession({
      id: 'sess-1',
      status: 'Voting',
      proposedDates: [aProposedDate({ id: 'date-a' })],
    });

    const ical = buildIcal(session, {
      baseUrl: BASE_URL,
      locale: 'de-CH',
      now: NOW,
      link: {
        kind: 'poll',
        team: 'home',
        token: 'a&b;c',
        playerId: 'pl 1',
        labels: { action: 'Vote', yes: 'Yes', no: 'No', ifNecessary: 'if necessary' },
      },
    });

    expect(urlOf(ical, 'date-a')).toBe(
      `${BASE_URL}/join/sess-1/home/vote?token=a%26b%3Bc&playerId=pl%201`,
    );
    const encoder = new TextEncoder();
    for (const line of lines(ical)) {
      expect(encoder.encode(line).length).toBeLessThanOrEqual(75);
    }
  });
});

// Calendar entries get forwarded: no file names a page behind a password.
describe('buildIcal never links to the edit page', () => {
  const NOW = new Date('2026-09-01T10:00:00Z');
  const LINKS: readonly IcalLink[] = [
    { kind: 'joinPage', team: 'home' },
    { kind: 'joinPage', team: 'away' },
    {
      kind: 'poll',
      team: 'home',
      token: 'tok-123',
      playerId: 'pl-1',
      labels: { action: 'Vote', yes: 'Yes', no: 'No', ifNecessary: 'if necessary' },
    },
  ];

  test.each(LINKS)('in the plain-text or HTML description of a $kind export', (link) => {
    const session = aSession({
      id: 'sess-1',
      status: 'Voting',
      originalMatchDateTime: '2026-08-29T16:00',
      proposedDates: [aProposedDate({ id: 'date-a' })],
    });

    const ical = buildIcal(session, { baseUrl: BASE_URL, locale: 'de-CH', now: NOW, link });

    // The whole unfolded file: the plain-text and the HTML description included.
    expect(ical.replace(/\r\n /g, '')).not.toContain('/edit/');
  });
});

// Rule (ticket 30): an export links to the join page of the team it was exported for, never to a
// password-protected page. Calendar entries get forwarded.
describe('buildIcal join-page link (a result handed to a team)', () => {
  const NOW = new Date('2026-09-01T10:00:00Z');

  function joinLinkExport(team: Team): string {
    const session = aConfirmedSession({
      id: 'sess-1',
      homePlayerPassword: 'home 123',
      awayPlayerPassword: 'away 123',
      confirmedProposedDateId: 'date-a',
      originalMatchDateTime: '2026-08-29T16:00',
      proposedDates: [aProposedDate({ id: 'date-a' })],
    });
    return buildIcal(session, {
      baseUrl: BASE_URL,
      locale: 'en-US',
      now: NOW,
      link: { kind: 'joinPage', team },
      linkLabels: { open: 'Open the postponement' },
    });
  }

  test.each([
    ['home', `${BASE_URL}/join/sess-1/home?token=home%20123`],
    ['away', `${BASE_URL}/join/sess-1/away?token=away%20123`],
  ] as const)(
    "points URL, the description and the HTML description at the %s team's join page",
    (team, joinUrl) => {
      const ical = joinLinkExport(team);

      expect(urlOf(ical, 'date-a')).toBe(joinUrl);
      expect(descriptionOf(ical, 'date-a').split('\n')[1]).toBe(joinUrl);
      expect(altDescOf(ical, 'date-a')).toContain(`<a href="${joinUrl}">Open the postponement</a>`);
    },
  );

  test('carries no link to the edit page and no vote links', () => {
    const ical = joinLinkExport('away').replace(/\r\n /g, '');

    expect(ical).not.toContain('/edit/');
    expect(ical).not.toContain('vote');
  });
});

describe('icalFilename', () => {
  test('keeps a plain match name and appends the .ics extension', () => {
    expect(icalFilename('Thun vs Ostermundigen')).toBe('Thun vs Ostermundigen.ics');
  });

  test('strips unsafe and non-ASCII characters out of the download filename', () => {
    expect(icalFilename('A/B:C*D?E<F>G|H"I')).toBe('A_B_C_D_E_F_G_H_I.ics');
    expect(icalFilename('Ostermundigen vs Thun \u2013 Jan 14, 2027, 12:00 AM')).toBe(
      'Ostermundigen vs Thun _ Jan 14_ 2027_ 12_00 AM.ics',
    );
  });

  test('collapses CR/LF to a space so the filename never breaks the header', () => {
    expect(icalFilename('Line One\r\nLine Two')).toBe('Line One Line Two.ics');
  });

  test('falls back to a placeholder stem for a blank or unsafe-only name', () => {
    expect(icalFilename('')).toBe('postponement.ics');
    expect(icalFilename('***')).toBe('postponement.ics');
  });
});

describe('icalResponseHeaders', () => {
  test('returns text/calendar with an attachment content-disposition', () => {
    expect(icalResponseHeaders('match.ics')).toEqual({
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'attachment; filename="match.ics"',
    });
  });
});
