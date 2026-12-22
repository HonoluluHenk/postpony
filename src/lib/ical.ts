import { type AppLocale, getTranslation } from '../locales';
import { CLASH_BUFFER_HOURS } from './clashes';
import type { Postponement, ProposedDate, Team, Vote } from './models';
import { confirmedDate, joinPageUrl, PostponementRules, teamName } from './postponement';
import { formatIsoToLocaleTokens, parseIsoToPlainDateTime } from './temporal-utils';
import { resolveVenue, venueLine } from './venues';

/**
 * The iCal export module: a pure function turning a Postponement into an RFC
 * 5545 `text/calendar` string. One VEVENT per currently votable Proposed Date,
 * marked TENTATIVE; once Confirmed the file holds the confirmed date alone,
 * marked CONFIRMED. Every export links to the join page of the team it was
 * exported for, never to a password-protected page. The event title and the
 * original-date line are written in `options.locale`, the downloader's
 * language. No I/O — handlers load the session, run the guard, and call
 * `buildIcal`.
 */
export const ICAL_PRODUCT_ID = '-//PostPony//PostPony//EN';

/** Localized labels for the per-date Vote links, resolved by the caller (the Players' export only). */
export interface IcalVoteLabels {
  /** Line label before the choice links, e.g. "Vote". */
  action: string;
  yes: string;
  ifNecessary: string;
  no: string;
}

/**
 * Pretty anchor texts for the HTML links in the `X-ALT-DESC` rendition.
 * Resolved by the caller, since each export names its page its own way. The vote anchors
 * are join-export only and fall back to the short vote label / raw value when
 * absent.
 */
export interface IcalLinkLabels {
  /** Anchor text for the link to the page the file leads to. */
  open: string;
  yes?: string;
  ifNecessary?: string;
  no?: string;
}

/**
 * Where a file's links lead: always a page of the team the file was exported
 * for, never one behind a password. Calendar entries get forwarded.
 */
export type IcalLink =
  /** A file handed to a team: its join page, also as `URL:`. No Vote links. */
  | { kind: 'joinPage'; team: Team }
  /** The Players' export: `URL:` is the poll and every date gains its Vote links. */
  | IcalPollLink;

export interface IcalPollLink {
  kind: 'poll';
  team: Team;
  /** The team's Player Password, as the request carried it. */
  token: string;
  /** Participant id embedded in every link; absent → unpersonalized links. */
  playerId?: string | undefined;
  /** Localized choice labels. */
  labels: IcalVoteLabels;
}

export interface IcalBuildOptions {
  baseUrl: string;
  locale: AppLocale;
  /** DTSTAMP value: the current time, read by the caller from the request clock (`app.clock()`). */
  now: Date;
  link: IcalLink;
  /** Pretty anchor texts for the `X-ALT-DESC` HTML links; absent → raw URLs as anchors. */
  linkLabels?: IcalLinkLabels;
}

export function buildIcal(session: Postponement, options: IcalBuildOptions): string {
  const dates = new PostponementRules().votableDates(confirmedDateOnly(session));
  const { now } = options;

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:${ICAL_PRODUCT_ID}`,
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeText(session.name)}`,
    ...dates.flatMap((date) => eventLines(session, date, now, options)),
    'END:VCALENDAR',
  ];

  return `${lines.map(foldLine).join('\r\n')}\r\n`;
}

/**
 * What an export holds once Confirmed: the result only. The Postponement
 * reduced to its confirmed date; unchanged in every other status.
 */
function confirmedDateOnly(session: Postponement): Postponement {
  if (session.status !== 'Confirmed') {
    return session;
  }
  const confirmed = confirmedDate(session);
  return { ...session, proposedDates: confirmed ? [confirmed] : [] };
}

function eventLines(
  session: Postponement,
  date: ProposedDate,
  now: Date,
  options: IcalBuildOptions,
): string[] {
  const start = parseIsoToPlainDateTime(date.dateTimeRange.start);
  const end = start.add({ hours: CLASH_BUFFER_HOURS });
  const venue = resolveVenue(date.venueNumber, session.venues);
  // CONFIRMED only while the session is actually locked: after a reopen the
  // formerly-confirmed date is votable again and exports as TENTATIVE.
  const confirmed = session.status === 'Confirmed' && session.confirmedProposedDateId === date.id;

  const lines = [
    'BEGIN:VEVENT',
    `UID:${date.id}@postpony`,
    `DTSTAMP:${formatUtcStamp(now)}`,
    `DTSTART;TZID=Europe/Zurich:${formatPlainDateTime(start)}`,
    `DTEND;TZID=Europe/Zurich:${formatPlainDateTime(end)}`,
    `SUMMARY:${escapeText(summary(session, options.locale))}`,
  ];
  if (venue) {
    lines.push(`LOCATION:${escapeText(venueLine(venue))}`);
  }
  const page = linkedPage(session, options);
  lines.push(
    `URL:${page}`,
    `DESCRIPTION:${escapeText(description(session, options, page, date))}`,
    `X-ALT-DESC;FMTTYPE=text/html:${htmlDescription(session, options, page, date)}`,
    `STATUS:${confirmed ? 'CONFIRMED' : 'TENTATIVE'}`,
    'END:VEVENT',
  );
  return lines;
}

/** The event title: the two teams, in the downloader's language (the match name would repeat its date). */
function summary(session: Postponement, locale: AppLocale): string {
  function t(key: 'home_team' | 'away_team'): string {
    return getTranslation(locale, key);
  }
  const matchUp = getTranslation(locale, 'match_up', {
    homeTeam: teamName(session, 'home', t),
    guestTeam: teamName(session, 'away', t),
  });
  return getTranslation(locale, 'ical_summary', { matchUp });
}

/** The description's first line, worded as click-tt marks a rescheduled match. */
function originalDateLine(date: string, locale: AppLocale): string {
  return getTranslation(locale, 'ical_original_date', { date });
}

function description(
  session: Postponement,
  options: IcalBuildOptions,
  page: string,
  date: ProposedDate,
): string {
  const vote = pollLink(options);
  const originalMatch = session.originalMatchDateTime
    ? formatIsoToLocaleTokens(session.originalMatchDateTime, options.locale)
    : '';
  const lines = [originalDateLine(originalMatch, options.locale), page];
  if (vote) {
    lines.push(`${vote.labels.action}:`);
    for (const [value, label] of [
      ['Yes', vote.labels.yes],
      ['IfNecessary', vote.labels.ifNecessary],
      ['No', vote.labels.no],
    ] as const) {
      lines.push(`${label} ${voteUrl(session, options.baseUrl, vote, date, value)}`);
    }
  }
  return lines.join('\n');
}

/**
 * The `X-ALT-DESC` value: the DESCRIPTION as rich HTML (RFC 7986) with
 * clickable links, so calendar apps render it readably. Mirrors the plain text
 * line-for-line; `&` in hrefs is entity-escaped.
 */
function htmlDescription(
  session: Postponement,
  options: IcalBuildOptions,
  page: string,
  date: ProposedDate,
): string {
  const { linkLabels } = options;
  const vote = pollLink(options);
  const parts: string[] = [];
  if (session.originalMatchDateTime) {
    const original = formatIsoToLocaleTokens(session.originalMatchDateTime, options.locale);
    parts.push(`<b>${escapeHtml(originalDateLine(original, options.locale))}</b>`);
  }
  parts.push(`<a href="${escapeHtml(page)}">${escapeHtml(linkLabels?.open ?? page)}</a>`);
  if (vote) {
    parts.push(`<b>${escapeHtml(vote.labels.action)}:</b>`);
    const items: string[] = [];
    for (const [value, key] of [
      ['Yes', 'yes'],
      ['IfNecessary', 'ifNecessary'],
      ['No', 'no'],
    ] as const) {
      const anchor = linkLabels?.[key] ?? value;
      items.push(
        `<li><a href="${escapeHtml(voteUrl(session, options.baseUrl, vote, date, value))}">${escapeHtml(anchor)}</a></li>`,
      );
    }
    parts.push(`<ul>${items.join('')}</ul>`);
  }
  return parts.join('<br>');
}

/** HTML-escapes a string destined for an attribute or text node. */
function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function pollLink(options: IcalBuildOptions): IcalPollLink | undefined {
  return options.link.kind === 'poll' ? options.link : undefined;
}

/** The one page a file leads to, decided here for `URL:`, the plain text and the HTML link. */
function linkedPage(session: Postponement, options: IcalBuildOptions): string {
  const { baseUrl, link } = options;
  switch (link.kind) {
    case 'joinPage':
      return joinPageUrl(baseUrl, session, link.team);
    case 'poll':
      return pollUrl(session, baseUrl, link);
  }
}

/** The choice-less poll URL behind the calendar app's "Open URL" button. */
function pollUrl(session: Postponement, baseUrl: string, vote: IcalPollLink): string {
  return `${baseUrl}/join/${session.id}/${vote.team}/vote?token=${encodeURIComponent(vote.token)}${playerParam(vote)}`;
}

/** One Date's one-click Vote link for a given choice value. */
function voteUrl(
  session: Postponement,
  baseUrl: string,
  vote: IcalPollLink,
  date: ProposedDate,
  value: Vote['type'],
): string {
  return (
    `${baseUrl}/join/${session.id}/${vote.team}/vote?token=${encodeURIComponent(vote.token)}`
    + `${playerParam(vote)}&vote-${encodeURIComponent(date.id)}=${value}`
  );
}

function playerParam(vote: IcalPollLink): string {
  return vote.playerId ? `&playerId=${encodeURIComponent(vote.playerId)}` : '';
}

function formatPlainDateTime(dateTime: ReturnType<typeof parseIsoToPlainDateTime>): string {
  return (
    `${dateTime.year}${pad2(dateTime.month)}${pad2(dateTime.day)}`
    + `T${pad2(dateTime.hour)}${pad2(dateTime.minute)}${pad2(dateTime.second)}`
  );
}

function formatUtcStamp(date: Date): string {
  return (
    `${date.getUTCFullYear()}${pad2(date.getUTCMonth() + 1)}${pad2(date.getUTCDate())}`
    + `T${pad2(date.getUTCHours())}${pad2(date.getUTCMinutes())}${pad2(date.getUTCSeconds())}Z`
  );
}

const pad2 = (value: number): string => String(value).padStart(2, '0');

/**
 * RFC 5545 text escaping: backslash, semicolon, comma and newlines. Backslash
 * first so the other replacements never double-escape it.
 */
function escapeText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\n/g, '\\n');
}

/**
 * Folds a content line so every physical line is at most 75 octets (RFC 5545),
 * continuing with CRLF followed by a single space. Splits at character
 * boundaries so multi-byte UTF-8 characters are never cut in half.
 */
function foldLine(line: string): string {
  const MAX_OCTETS = 75;
  const encoder = new TextEncoder();
  const segments: string[] = [];
  let current = '';
  let octets = 0;
  for (const char of line) {
    const charOctets = encoder.encode(char).length;
    if (current.length > 0 && octets + charOctets > MAX_OCTETS) {
      segments.push(current);
      current = ` ${char}`;
      octets = 1 + charOctets;
    } else {
      current += char;
      octets += charOctets;
    }
  }
  segments.push(current);
  return segments.join('\r\n');
}

/**
 * Derives a safe `.ics` download filename from a match name: keeps only a
 * conservative ASCII set (letters, digits, space, `.`, `_`, `-`) so the value is
 * always a valid Content-Disposition filename — a non-ASCII char such as the
 * en-dash a derived match name carries would otherwise trip Node's header
 * validation. CR/LF collapse to a space and a blank/unsafe-only name falls back
 * to a placeholder. `session.name` is the caller's input.
 */
export function icalFilename(matchName: string): string {
  const stem = matchName
    .replace(/[\r\n]+/g, ' ')
    .replace(/[^A-Za-z0-9 ._-]/g, '_')
    .replace(/ +/g, ' ')
    .trim();
  const hasContent = stem.replace(/[ _]/g, '').length > 0;
  return `${hasContent ? stem : 'postponement'}.ics`;
}

/** The response headers a calendar download endpoint returns. */
export function icalResponseHeaders(filename: string): Record<string, string> {
  return {
    'Content-Type': 'text/calendar; charset=utf-8',
    'Content-Disposition': `attachment; filename="${filename}"`,
  };
}
