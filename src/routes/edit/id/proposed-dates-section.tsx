import type { JSX } from 'hono/jsx/jsx-runtime';
import { assertNever } from '../../../lib/assert-never';
import { type Clash, type DateClashes, isDateClashing } from '../../../lib/clashes';
import type { UpperBound } from '../../../lib/league-rules';
import {
  type MatchFormat,
  type PostponementStatus,
  type Team,
  TEAMS,
  type Venue,
  type VenueOccupancyLimit,
  type Vote,
  type VoteTallyItem,
} from '../../../lib/models';
import type { OwnTeamVoteCell } from '../../../lib/postponement';
import {
  formatLocalizedDateTime,
  isoHasTime,
  parseIsoToPlainDateTime,
} from '../../../lib/temporal-utils';
import type { VenueMatch, VenueOccupancy } from '../../../lib/venue-occupancy';
import type { AppLocale, TranslateFn, TranslationKeys } from '../../../locales';
import { inputHint, localeConfig, weekdayLabels } from '../../../locales';
import { type CheckNotice, CheckNoticeAlert } from '../../partials/check-notice';
import { Chip } from '../../partials/chip';
import { ConfirmedHistory } from '../../partials/confirmed-history';
import { controlNameWithDate } from '../../partials/control-with-date';
import {
  type AvailabilityBand,
  BAND_COLLAPSE_THRESHOLD,
  type DateSort,
  groupByAvailabilityBands,
  groupByWeek,
  RailGroupHeading,
  SortControl,
  sortedRows,
} from '../../partials/sort-control';
import { VenueChip } from '../../partials/venues';
import { withOrganizerPassword } from './edit-auth';
import { seasonHalfName } from './planning-window-messages';
import type { TeamVotesView } from './team-votes-view';

export interface ProposedDateTallyItem extends VoteTallyItem {
  votable: boolean;
  /** whether the opponent captain still allows voting on this date. */
  opponentVotable: boolean;
  /** whether the opponent captain accepted this date; required to confirm. */
  accepted: boolean;
  /** ISO start/end range of the proposed date (week grouping + date cell). */
  dateTimeRange: {
    start: string;
    end: string;
  };
  clashes?: DateClashes | undefined;
  /** venue number the date applies to; absent means venue 1 (legacy dates predate venues). */
  venueNumber?: number | undefined;
  venueOccupancyLimit?: VenueOccupancyLimit | undefined;
  /** Venue Occupancy snapshot from the last check; absent when never checked, the scrape failed, or the session has no club id. */
  venueOccupancy?: VenueOccupancy | undefined;
  /** Compact date+time for the card header (weekday prefix retained), e.g. `Sa, 8/29/26, 4:00 PM`. */
  shortDisplay?: string;
}

/**
 * Number of venue options offered when the Postponement carries no scraped
 * venues. Single source of truth for the spec rule "empty venues → 1..10",
 * shared with the handler's validation bound.
 */
export const FALLBACK_VENUE_COUNT = 10;

export type EditPartialsData = TeamVotesView & {
  sessionId: string;
  matchFormat: MatchFormat;
  status: PostponementStatus;
  reopenCount: number;
  /** The date the Postponement is (or was, before a reopen) confirmed on. */
  confirmedProposedDateId?: string | undefined;
  /** Which team the organizer belongs to; drives the "Available" sort. */
  organizerTeam: Team;
  homeTeam: string;
  guestTeam: string;
  /** Original match datetime in the page's one date format (`dateParts`, page head); empty when unknown. */
  originalMatchDateTimeDisplay: string;
  /** Rail ordering; `date` is week-grouped, `availability` renders the domain bands. */
  sort: DateSort;
  /** The organizer team's ranked availability bands, in the domain's order (ADR-0027). */
  availabilityBands: AvailabilityBand[];
  proposedDates: ProposedDateTallyItem[];
  clashCheckable: boolean;
  /** A schedule check can deliver Venue Occupancy: home club and season are known. */
  venueOccupancyCheckable: boolean;
  /** The oldest Check Time as shown in the refresh tooltip; absent until both team schedules were fetched. */
  lastChecked: string | undefined;
  venues: Venue[];
  /** Storage key the generator's "slate memory" uses; absent when the organizer team has no click-tt identity. */
  generatorMemoryKey?: string | undefined;
  /** No date can be added any more: the add forms give way to a note (Draft and Voting). */
  planningWindowEnded: boolean;
  /** The Planning Window's last day and the rule that decided it: the single-date picker's max; the note names the day and says why the window ended there. */
  planningWindowLast: UpperBound;
  /** The Planning Window's first day (ISO date): the single-date picker's min, like the server's lower bound. */
  planningWindowFirstDay: string;
};

/** The edit view interface: the data builder's output plus the view/extra fields the page and its partials take. */
export interface EditGridProps extends EditPartialsData {
  t: TranslateFn;
  locale: AppLocale;
  /** Origin used to build the absolute calendar-export link. */
  baseUrl: string;
  /** Original match datetime in the locale's input token format (add-date prefill). */
  proposedDateTime?: string;
  error?: string | undefined;
  success?: boolean;
  times?: readonly string[];
  venueOccupancyLimits?: readonly string[];
  generatorInvalidRow?: number;
  generatorError?: string | undefined;
  generatorSuccessCount?: number;
  generatorFromError?: string | undefined;
  generatorToError?: string | undefined;
  /** Shown once, in the response to the request whose schedule check failed or kept earlier Venue Occupancy counts. */
  checkNotice?: CheckNotice | undefined;
  confirmClashWarning?: boolean;
  fromDate?: string | undefined;
  toDate?: string | undefined;
  playerName?: string;
  teamId?: 'home' | 'away';
  playerError?: string | undefined;
  statusMessage?: string;
  /** Organizer-captain password, appended to every edit-mutation URL so the guard passes. */
  organizerPassword?: string | undefined;
  /** Render "Add dates" open: the response to an add-form submit keeps its result (and HTMX's focus target) visible. */
  addDatesOpen?: boolean;
  /** Render "Players" open: the response to an add-player submit keeps its result (and HTMX's focus target) visible. */
  playersOpen?: boolean;
}

/* ------------------------------------------------------------------ */
/* Vote dots: the own team's votes on one date, expandable to names    */

/* ------------------------------------------------------------------ */

const VOTE_KEYS: Record<Vote['type'], TranslationKeys> = {
  Yes: 'vote_yes',
  No: 'vote_no',
  IfNecessary: 'vote_if_necessary',
};

const DOT_CLASSES: Record<Vote['type'], string> = {
  Yes: 'vote-dot--yes',
  No: 'vote-dot--no',
  IfNecessary: 'vote-dot--ifnecessary',
};

/** The vote dot's colour class; a missing vote is an empty ring. */
export function dotClass(vote: Vote['type'] | null): string {
  return vote ? DOT_CLASSES[vote] : 'vote-dot--none';
}

/** A vote's text: the dot's meaning for screen readers and the expanded list. */
export function voteText(vote: Vote['type'] | null, t: TranslateFn): string {
  return t(vote ? VOTE_KEYS[vote] : 'no_vote');
}

export function VoteDots(props: {
  row: ProposedDateTallyItem;
  ownTeamResults: EditGridProps['ownTeamResults'];
  t: TranslateFn;
}): JSX.Element | null {
  const { t } = props;
  const result = props.ownTeamResults.find((r) => r.dateId === props.row.id);
  if (!result || result.votes.length === 0) {
    return null;
  }
  const count = (type: Vote['type']): string =>
    String(result.votes.filter((cell) => cell.vote === type).length);
  return (
    <details class="vote-dots">
      <summary>
        {/* Only the own team's dots sit on the row; the count and the names say whose they are. */}
        <span class="visually-hidden">{t('own_team_votes')}</span>
        <span class="vote-dots-group" aria-hidden="true">
          {result.votes.map((cell) => (
            <span key={cell.playerId} class={`vote-dot ${dotClass(cell.vote)}`} />
          ))}
        </span>
        <span class="visually-hidden">
          {t('vote_dots_text', {
            yes: count('Yes'),
            ifNecessary: count('IfNecessary'),
            no: count('No'),
          })}
        </span>
        <span class="vote-dot-count">
          {t('voted_count', {
            voted: String(result.voted),
            total: String(result.total),
          })}
        </span>
        <i aria-hidden="true">expand_more</i>
      </summary>
      <VoteNames votes={result.votes} t={t} />
    </details>
  );
}

/**
 * A team's votes on one date by name, one player per line: the dot, the name and
 * the vote word. The body of a row's vote dots and, with its `label`, the
 * always-visible list in the confirmed head.
 */
export function VoteNames(props: {
  votes: readonly OwnTeamVoteCell[];
  label?: string;
  t: TranslateFn;
}): JSX.Element {
  return (
    // `role`: WebKit drops the list semantics of a list without markers, and its name with them.
    <ul class="vote-dots-list" role="list" aria-label={props.label}>
      {props.votes.map((cell) => (
        <li key={cell.playerId}>
          <span class={`vote-dot ${dotClass(cell.vote)}`} aria-hidden="true" />
          {cell.playerName}{' '}
          <span class="vote-dots-vote">
            {voteText(cell.vote, props.t)}
            {cell.joined ? null : ` (${props.t('not_joined')})`}
          </span>
        </li>
      ))}
    </ul>
  );
}

/* ------------------------------------------------------------------ */
/* Date parts, check chips, Opponent Captain state                     */

/* ------------------------------------------------------------------ */

/** A date's weekday, day and month, time and year: the one date format of the Organizer page (rows and head). */
export function dateParts(
  iso: string,
  locale: AppLocale,
): {
  day: string;
  date: string;
  time: string;
  year: string;
} {
  const dt = parseIsoToPlainDateTime(iso);
  return {
    day: weekdayLabels[locale][dt.dayOfWeek - 1] ?? '',
    date: formatLocalizedDateTime(dt, locale, { month: 'long', day: 'numeric' }),
    time: formatLocalizedDateTime(dt, locale, { timeStyle: 'short' }),
    year: String(dt.year),
  };
}

/** The date parts on one line, e.g. "Th January 14 8:00 PM 2027": the page head's dates. A date without a time (click-tt has none yet) leaves the time out. */
export function datePartsLine(iso: string, locale: AppLocale): string {
  if (!isoHasTime(iso)) {
    return dayLine(iso, locale);
  }
  return Object.values(dateParts(iso, locale)).join(' ');
}

/** A scraped game's Clash line, e.g. "8:00 PM vs Port"; a game click-tt has no time for yet (an ISO date alone) ends with "time not set" instead of a made-up midnight. */
export function gameLine(game: Clash, locale: AppLocale, t: TranslateFn): string {
  return isoHasTime(game.start)
    ? t('game_line', { time: shortTime(game.start, locale), opponent: game.opponent })
    : t('game_line_untimed', { opponent: game.opponent });
}

const CLASH_LINE_KEYS = {
  home: 'clash_line_home',
  away: 'clash_line_away',
} as const satisfies Record<Team, TranslationKeys>;

/** A red Clash chip naming the side whose schedule clashes, e.g. "Team schedule clash (home): 8:00 PM vs Port"; shared by the Organizer and Opponent pages. */
export function ClashChip(props: {
  team: Team;
  clash: Clash;
  t: TranslateFn;
  locale: AppLocale;
}): JSX.Element {
  return (
    <span class="chip chip--error">
      {props.t(CLASH_LINE_KEYS[props.team], { game: gameLine(props.clash, props.locale, props.t) })}
    </span>
  );
}

/** The neutral all-clear chip: the team schedule check ran and found no Clash; shared by the Organizer and Opponent pages. */
export function ClashCheckCleanChip(props: { t: TranslateFn }): JSX.Element {
  return <span class="chip chip--clean">{props.t('clash_check_clean')}</span>;
}

/** A Venue Occupancy match line, naming the club team that plays it when the snapshot recorded it. */
function venueMatchLine(match: VenueMatch, locale: AppLocale, t: TranslateFn): string {
  if (match.homeTeam === undefined) {
    // Snapshot stored before the home team was recorded.
    return gameLine(match, locale, t);
  }
  return isoHasTime(match.start)
    ? t('venue_occupancy_match_teams', {
        time: shortTime(match.start, locale),
        homeTeam: match.homeTeam,
        opponent: match.opponent,
      })
    : t('venue_occupancy_match_teams_untimed', {
        homeTeam: match.homeTeam,
        opponent: match.opponent,
      });
}

function shortTime(isoDateTime: string, locale: AppLocale): string {
  return formatLocalizedDateTime(parseIsoToPlainDateTime(isoDateTime), locale, {
    timeStyle: 'short',
  });
}

/** A day without its time in the page's one date format, e.g. "Sa September 26 2026". */
export function dayLine(isoDate: string, locale: AppLocale): string {
  const { day, date, year } = dateParts(isoDate, locale);
  return `${day} ${date} ${year}`;
}

/** The confirmed date's row while Confirmed; undefined otherwise (a reopen keeps the id as history). */
export function confirmedRow(
  props: Pick<EditPartialsData, 'status' | 'confirmedProposedDateId' | 'proposedDates'>,
): ProposedDateTallyItem | undefined {
  return props.status === 'Confirmed'
    ? props.proposedDates.find((row) => row.id === props.confirmedProposedDateId)
    : undefined;
}

/** A Proposed Date can be confirmed once both sides leave it open and the Opponent Captain accepted it. */
function confirmable(row: ProposedDateTallyItem): boolean {
  return row.votable && row.opponentVotable && row.accepted;
}

/** Whether "Refresh schedule check" is on the page; only then may a text point to it. */
function refreshCheckShown(
  props: Pick<EditPartialsData, 'status' | 'clashCheckable' | 'proposedDates'>,
): boolean {
  return props.status !== 'Confirmed' && props.clashCheckable && props.proposedDates.length > 0;
}

/**
 * Venue Occupancy as an exception: at the date's limit, or not checked. A busy venue below
 * the limit (or without one) is no exception, and there is no all-clear chip.
 */
function VenueOccupancyChip(props: {
  row: ProposedDateTallyItem;
  /** The page's refresh button can deliver the missing result. */
  refreshHelps: boolean;
  t: TranslateFn;
  locale: AppLocale;
}): JSX.Element | null {
  const { row, t, locale } = props;
  const { venueOccupancy: occupancy, venueOccupancyLimit: limit } = row;
  const id = `occupancy-${row.id}`;
  if (occupancy === undefined) {
    const label = t('venue_occupancy_not_checked');
    return props.refreshHelps ? (
      <Chip id={id} label={label} rowLabel={row.display}>
        <p>{t('check_no_result')}</p>
        <p>{t('check_next_step')}</p>
      </Chip>
    ) : (
      <span class="chip-text">{label}</span>
    );
  }
  if (limit === undefined || occupancy.count < limit) {
    return null;
  }
  return (
    <Chip
      id={id}
      label={
        occupancy.count === 1
          ? t('venue_limit_reached_one')
          : t('venue_limit_reached', { count: String(occupancy.count) })
      }
      rowLabel={row.display}
      tone="error"
      title={t('venue_occupancy_matches_title')}
    >
      {/* `role`: WebKit drops the list semantics of a list without markers. */}
      <ul class="chip-details-list" role="list">
        {occupancy.matches.map((match) => (
          <li>{venueMatchLine(match, locale, t)}</li>
        ))}
      </ul>
      <p>{t('venue_occupancy_your_limit', { limit: String(limit) })}</p>
    </Chip>
  );
}

/**
 * The team schedule result (a Clash, "not checked", or one neutral all-clear chip when
 * the check found no Clash on either team, so the Organizer sees the check ran, ticket 41)
 * and the Venue Occupancy exception. Clash and Venue Occupancy stay separate chips.
 */
function DateChips(props: {
  row: ProposedDateTallyItem;
  refreshFillsOccupancy: boolean;
  t: TranslateFn;
  locale: AppLocale;
}): JSX.Element {
  const { row, t, locale } = props;
  const chips: JSX.Element[] = [];
  if (row.clashes === undefined) {
    chips.push(<span class="chip">{t('clash_check_not_checked')}</span>);
  } else if (isDateClashing(row.clashes)) {
    for (const team of TEAMS) {
      chips.push(
        ...(row.clashes[team] ?? []).map((clash) => (
          <ClashChip team={team} clash={clash} t={t} locale={locale} />
        )),
      );
    }
  } else {
    chips.push(<ClashCheckCleanChip t={t} />);
  }
  return (
    <div class="date-chips">
      {chips}
      <VenueOccupancyChip
        row={row}
        refreshHelps={props.refreshFillsOccupancy}
        t={t}
        locale={locale}
      />
    </div>
  );
}

function opponentStateKey(row: ProposedDateTallyItem, confirmed: boolean): TranslationKeys {
  if (!row.opponentVotable) {
    return 'opponent_state_hidden';
  }
  if (row.accepted) {
    return 'opponent_state_accepted';
  }
  // Confirmed: "not accepted yet" would read as still pending.
  return confirmed ? 'opponent_state_not_accepted' : 'opponent_state_open';
}

/* ------------------------------------------------------------------ */
/* Date actions: Hide/Show, Delete, Confirm                            */

/* ------------------------------------------------------------------ */

/** Id of the one sentence above the list that says why Confirm is unavailable. */
const CONFIRM_UNAVAILABLE_ID = 'confirm-unavailable';

function DateActions(props: {
  row: ProposedDateTallyItem;
  sessionId: string;
  t: TranslateFn;
  organizerPassword?: string | undefined;
}): JSX.Element {
  const { row, sessionId, t, organizerPassword } = props;
  const visibilityKey = row.votable ? 'hide_date' : 'show_date';
  const canConfirm = confirmable(row);
  return (
    <div class="date-actions">
      <button
        type="button"
        id={`votable-${row.id}`}
        class="button transparent"
        hx-post={withOrganizerPassword(
          `/edit/${sessionId}/proposed-date-visibility?proposedDateId=${row.id}&votable=${!row.votable}`,
          organizerPassword,
        )}
        hx-target="#edit-grid"
        aria-label={controlNameWithDate(t, visibilityKey, row.display)}
      >
        {t(visibilityKey)}
      </button>
      <button
        type="button"
        class="button transparent"
        data-open-dialog={`delete-proposed-date-${row.id}`}
        aria-label={controlNameWithDate(t, 'delete_proposed_date', row.display)}
      >
        {t('delete_proposed_date')}
      </button>
      {/* Filled only where it can act (one per confirmable row); a disabled Confirm is outlined, never a grey block. */}
      <button
        type="button"
        class={canConfirm ? 'button' : 'button border'}
        hx-post={withOrganizerPassword(
          `/edit/${sessionId}/proposed-date-confirm?proposedDateId=${row.id}`,
          organizerPassword,
        )}
        hx-target="#edit-grid"
        aria-label={controlNameWithDate(t, 'confirm_date', row.display)}
        disabled={!canConfirm}
        aria-describedby={canConfirm ? undefined : CONFIRM_UNAVAILABLE_ID}
      >
        {t('confirm_date')}
      </button>
      <dialog
        id={`delete-proposed-date-${row.id}`}
        class="padding small-round surface"
        aria-labelledby={`delete-proposed-date-title-${row.id}`}
      >
        <h4 id={`delete-proposed-date-title-${row.id}`}>
          {t('delete_proposed_date_confirm_title')}
        </h4>
        <p>{t('delete_proposed_date_confirm_message', { date: row.display })}</p>
        <div class="row">
          <button type="button" class="button border" data-dismiss-dialog>
            {t('cancel')}
          </button>
          <form
            hx-post={withOrganizerPassword(
              `/edit/${sessionId}/proposed-date-delete?proposedDateId=${row.id}`,
              organizerPassword,
            )}
            hx-target="#edit-grid"
          >
            <button type="submit" class="button">
              {t('delete_proposed_date')}
            </button>
          </form>
        </div>
      </dialog>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Generator form                                                      */

/* ------------------------------------------------------------------ */

export interface GenerateFormProps {
  sessionId: string;
  t: TranslateFn;
  locale: AppLocale;
  venueOptions: JSX.Element[];
  times?: readonly string[] | undefined;
  invalidRow?: number | undefined;
  error?: string | undefined;
  successCount?: number | undefined;
  fromError?: string | undefined;
  toError?: string | undefined;
  fromDate?: string | undefined;
  toDate?: string | undefined;
  organizerPassword?: string | undefined;
  generatorMemoryKey?: string | undefined;
  venueOccupancyLimits?: readonly string[] | undefined;
  /** Generate is the view's one filled button (Draft); otherwise bordered. */
  primary?: boolean;
}

export function GenerateForm(props: GenerateFormProps): JSX.Element {
  const { sessionId, t, locale, times, fromDate, toDate, fromError, toError } = props;
  const rowAction = withOrganizerPassword(
    `/edit/${sessionId}/proposed-dates`,
    props.organizerPassword,
  );
  const { dateHint, timeHint } = localeConfig(locale);
  // ponytail: 24-hour locales open a numeric keypad on phones; 12-hour locales
  // keep the default letter keypad because users type an `a`/`p` for am/pm.
  const timeInputMode = localeConfig(locale).clock24 ? 'numeric' : undefined;
  const submitted = times ?? [];
  const submittedLimits = props.venueOccupancyLimits ?? [];
  const fromValue = fromDate ?? '';
  const toValue = toDate ?? '';
  return (
    <form
      hx-post={rowAction}
      hx-target="#edit-grid"
      data-generator-memory-key={props.generatorMemoryKey}
      aria-label={t('proposed_dates_generate_section')}
    >
      <input type="hidden" name="generate" value="tuple" />
      <div class="generate-controls mt-2">
        <div class={`date-field field label border${fromError ? ' invalid' : ''}`}>
          <input
            id="fromDate"
            type="text"
            name="fromDate"
            value={fromValue}
            placeholder={dateHint}
            lang={locale}
            autocomplete="off"
            inputmode="numeric"
            aria-invalid={fromError ? 'true' : undefined}
            aria-describedby={fromError ? 'fromDate-error' : undefined}
          />
          <label for="fromDate">{t('proposed_dates_generate_from_label')}</label>
          {fromError ? (
            <span id="fromDate-error" class="error" role="alert">
              {fromError}
            </span>
          ) : null}
          <button
            type="button"
            id="fromDate-picker"
            class="button picker-btn"
            aria-label={t('proposed_dates_generate_from_picker_label')}
            title={t('proposed_dates_generate_from_picker_label')}
          >
            <i aria-hidden="true">calendar_today</i>
          </button>
        </div>
        <div class={`date-field field label border${toError ? ' invalid' : ''}`}>
          <input
            id="toDate"
            type="text"
            name="toDate"
            value={toValue}
            placeholder={dateHint}
            lang={locale}
            autocomplete="off"
            inputmode="numeric"
            aria-invalid={toError ? 'true' : undefined}
            aria-describedby={toError ? 'toDate-error' : undefined}
          />
          <label for="toDate">{t('proposed_dates_generate_to_label')}</label>
          {toError ? (
            <span id="toDate-error" class="error" role="alert">
              {toError}
            </span>
          ) : null}
          <button
            type="button"
            id="toDate-picker"
            class="button picker-btn"
            aria-label={t('proposed_dates_generate_to_picker_label')}
            title={t('proposed_dates_generate_to_picker_label')}
          >
            <i aria-hidden="true">calendar_today</i>
          </button>
        </div>
        <div class="venue-field field label border">
          <select id="generateVenueNumber" name="venueNumber">
            {props.venueOptions}
          </select>
          <label for="generateVenueNumber">{t('proposed_date_venue_label')}</label>
        </div>
      </div>
      <div class="generate-time-head" aria-hidden="true">
        <span />
        <span>{t('proposed_dates_generate_time_label')}</span>
        <span>{t('proposed_dates_generate_venue_limit_header')}</span>
      </div>
      <ol class="generate-time-grid">
        {weekdayLabels[locale].map((weekday, index) => {
          const invalid = props.invalidRow === index;
          const rawValue = submitted[index];
          const value = rawValue !== undefined && rawValue.length > 0 ? rawValue : undefined;
          const limitValue = submittedLimits[index] ?? '';
          return (
            <li key={weekday} class="generate-time-row">
              <span>{weekday}</span>
              <div class={`field small border${invalid ? ' invalid' : ''}`}>
                <input
                  id={`time-${index}`}
                  type="text"
                  name="time[]"
                  aria-label={t('proposed_dates_generate_time_row_label', { weekday })}
                  placeholder={timeHint}
                  lang={locale}
                  autocomplete="off"
                  inputmode={timeInputMode}
                  value={value}
                  aria-invalid={invalid ? 'true' : undefined}
                  aria-describedby={invalid ? `time-${index}-error` : undefined}
                />
                <button
                  type="button"
                  id={`time-${index}-picker`}
                  class="button picker-btn"
                  aria-label={t('proposed_dates_generate_time_picker_label', { weekday })}
                  title={t('proposed_dates_generate_time_picker_label', { weekday })}
                >
                  <i aria-hidden="true">schedule</i>
                </button>
              </div>
              <div class="field small border">
                <select
                  id={`venueOccupancyLimit-${index}`}
                  name="venueOccupancyLimit[]"
                  aria-label={t('proposed_dates_generate_venue_limit_label', { weekday })}
                >
                  <option value="" selected={limitValue === ''}>
                    {t('proposed_dates_generate_venue_limit_no_limit')}
                  </option>
                  {(['1', '2', '3', '4'] as const).map((limit) => (
                    <option key={limit} value={limit} selected={limitValue === limit}>
                      {limit}
                    </option>
                  ))}
                </select>
              </div>
              {/* In flow under the row, so it never overlaps the next weekday. */}
              {invalid ? (
                <p id={`time-${index}-error`} class="error-text generate-row-error" role="alert">
                  {t('proposed_dates_generate_time_invalid')}
                </p>
              ) : null}
            </li>
          );
        })}
      </ol>
      <div class="row mt-4">
        {/* The id lets HTMX return focus here after the swap (e.g. a failed Generate). */}
        <button
          type="submit"
          id="generate-submit"
          class={props.primary ? undefined : 'button border'}
        >
          {t('proposed_dates_generate_button')}
        </button>
      </div>
      {props.error ? (
        <p class="error-text mt-2" role="alert">
          {props.error}
        </p>
      ) : null}
      {typeof props.successCount === 'number' && props.successCount > 0 ? (
        <p class="mt-2">
          {t('proposed_dates_generate_added', { count: String(props.successCount) })}
        </p>
      ) : null}
    </form>
  );
}

/** The generator wired to the edit view's props; Generate is filled only in Draft. */
export function EditGenerateForm(props: EditGridProps): JSX.Element {
  return (
    <GenerateForm
      primary={props.status === 'Draft'}
      sessionId={props.sessionId}
      t={props.t}
      locale={props.locale}
      venueOptions={venueOptionElements(props.venues)}
      times={props.times}
      venueOccupancyLimits={props.venueOccupancyLimits}
      invalidRow={props.generatorInvalidRow}
      error={props.generatorError}
      successCount={props.generatorSuccessCount}
      fromError={props.generatorFromError}
      toError={props.generatorToError}
      fromDate={props.fromDate}
      toDate={props.toDate}
      organizerPassword={props.organizerPassword}
      generatorMemoryKey={props.generatorMemoryKey}
    />
  );
}

/** The single-date form wired to the edit view's props. */
export function EditAddDateForm(props: EditGridProps): JSX.Element {
  return (
    <AddDateForm
      sessionId={props.sessionId}
      t={props.t}
      locale={props.locale}
      venueOptions={venueOptionElements(props.venues)}
      proposedDateTime={props.proposedDateTime}
      error={props.error}
      organizerPassword={props.organizerPassword}
      minDate={props.planningWindowFirstDay}
      maxDate={props.planningWindowLast.day.toString()}
    />
  );
}

/* ------------------------------------------------------------------ */
/* The rail: week-grouped dense date list + add-date form              */

/* ------------------------------------------------------------------ */

/**
 * Stands in for the add forms once the Planning Window has ended: plain text
 * when it is the Draft page's only content, in Voting styled like the other
 * unavailable reason above the list.
 */
export function PlanningWindowEndedNote(props: {
  t: TranslateFn;
  locale: AppLocale;
  last: UpperBound;
  class?: string;
}): JSX.Element {
  return <p class={props.class}>{planningWindowEndedMessage(props, props.last)}</p>;
}

/** The ended-window sentence: names the last day and why the window ends there. The note and the server's refusal share it. */
export function planningWindowEndedMessage(
  view: { t: TranslateFn; locale: AppLocale },
  last: UpperBound,
): string {
  const date = dayLine(last.day.toString(), view.locale);
  switch (last.kind) {
    case 'fourWeeks':
    case 'fourWeeksNoAnchor':
      return view.t('planning_window_ended', { date });
    case 'halfYearEnd':
      return view.t('planning_window_ended_half_year', {
        round: seasonHalfName(view, last.seasonHalf),
        date,
      });
    default:
      return assertNever(last);
  }
}

/** The venue `<option>`s both add forms offer: the scraped venues, or 1..FALLBACK_VENUE_COUNT without them. */
export function venueOptionElements(venues: readonly Venue[]): JSX.Element[] {
  return venues.length > 0
    ? venues.map((venue) => (
        <option key={venue.venueNumber} value={venue.venueNumber}>
          ({venue.venueNumber}) - {venue.shortName}
        </option>
      ))
    : Array.from({ length: FALLBACK_VENUE_COUNT }, (_, index) => (
        <option key={index + 1} value={index + 1}>
          {index + 1}
        </option>
      ));
}

export function AddDateForm(props: {
  sessionId: string;
  t: TranslateFn;
  locale: AppLocale;
  venueOptions: JSX.Element[];
  proposedDateTime?: string | undefined;
  error?: string | undefined;
  organizerPassword?: string | undefined;
  /** ISO date: the date picker offers no earlier day (the server enforces it). */
  minDate?: string | undefined;
  /** ISO date: the date picker offers no later day (the server enforces it). */
  maxDate?: string | undefined;
}): JSX.Element {
  const { sessionId, t, locale, venueOptions } = props;
  return (
    <form
      hx-post={withOrganizerPassword(`/edit/${sessionId}/proposed-dates`, props.organizerPassword)}
      hx-target="#edit-grid"
      class="add-date-form mt-4"
    >
      <div class="row">
        <div class={`field label border max${props.error ? ' invalid' : ''}`}>
          <input
            type="text"
            id="proposedDateTime"
            name="proposedDateTime"
            value={props.proposedDateTime ?? ''}
            required={!props.error}
            aria-invalid={props.error ? 'true' : undefined}
            aria-describedby={props.error ? 'proposedDateTime-error' : undefined}
            placeholder={inputHint(locale)}
            lang={locale}
            autocomplete="off"
            data-min-date={props.minDate}
            data-max-date={props.maxDate}
          />
          <label for="proposedDateTime">{t('proposed_date_time_label')}</label>
          {props.error ? (
            <span id="proposedDateTime-error" class="error" role="alert">
              {props.error}
            </span>
          ) : null}
          <button
            type="button"
            id="proposedDateTimePicker"
            class="button picker-btn"
            aria-label={t('proposed_date_time_picker_label')}
            title={t('proposed_date_time_picker_label')}
          >
            <i aria-hidden="true">calendar_today</i>
          </button>
        </div>
        <div class="field label border">
          <select id="venueNumber" name="venueNumber">
            {venueOptions}
          </select>
          <label for="venueNumber">{t('proposed_date_venue_label')}</label>
        </div>
      </div>
      <div class="row mt-4">
        <button type="submit" id="add-proposed-date-submit" class="button border">
          {t('add_proposed_date')}
        </button>
      </div>
    </form>
  );
}

/** The Organizer's calendar export. */
export function organizerCalendarHref(props: Pick<EditGridProps, 'baseUrl' | 'sessionId'>): string {
  return `${props.baseUrl}/edit/${props.sessionId}/calendar.ics`;
}

/** The calendar export link to a role's own export (`href`); filled only where it is the view's main action (Confirmed). */
export function ExportCalendarLink(props: {
  href: string;
  t: TranslateFn;
  primary?: boolean;
}): JSX.Element {
  return (
    <a
      class={props.primary ? 'button' : 'button border'}
      href={props.href}
      hx-boost="false"
      data-no-spinner
    >
      {props.t('export_calendar')}
    </a>
  );
}

/** One Proposed Date row; in Confirmed it is history, with nothing to act on. */
function DateRow(
  props: EditGridProps & {
    row: ProposedDateTallyItem;
    confirmed: boolean;
  },
): JSX.Element {
  const { row, confirmed } = props;
  const parts = dateParts(row.dateTimeRange.start, props.locale);
  const hasClashes = isDateClashing(row.clashes);
  // Dimmed when either side hid it; only the Organizer's own Hide adds the "Hidden" mark.
  const dimmed = !row.votable || !row.opponentVotable;
  const rowClass = `date-row${dimmed ? ' date-row--hidden' : ''}${hasClashes ? ' clash-row' : ''}`;
  return (
    <article
      class={rowClass}
      role={hasClashes ? 'group' : undefined}
      aria-label={
        hasClashes ? props.t('team_schedule_clash_row_label', { date: row.display }) : undefined
      }
    >
      <div class="date-cell">
        <h4 class="visually-hidden">{row.display}</h4>
        <span class="date-day" aria-hidden="true">
          {parts.day}
        </span>
        <span class="date-num" aria-hidden="true">
          {parts.date}
        </span>
        <span class="date-time" aria-hidden="true">
          {parts.time}
        </span>
        <span class="date-year" aria-hidden="true">
          {parts.year}
        </span>
        {row.votable ? null : <span class="date-hidden-mark">{props.t('date_hidden')}</span>}
      </div>
      <div class="date-main">
        <div class="date-meta">
          <VenueChip venueNumber={row.venueNumber} venues={props.venues} plain />
          <span>{props.t(opponentStateKey(row, confirmed))}</span>
        </div>
        <DateChips
          row={row}
          refreshFillsOccupancy={refreshCheckShown(props) && props.venueOccupancyCheckable}
          t={props.t}
          locale={props.locale}
        />
        <VoteDots row={row} ownTeamResults={props.ownTeamResults} t={props.t} />
        {confirmed ? null : (
          <DateActions
            row={row}
            sessionId={props.sessionId}
            t={props.t}
            organizerPassword={props.organizerPassword}
          />
        )}
      </div>
    </article>
  );
}

/** The rows grouped by week, or by availability band with long bands collapsed. */
function DateGroups(
  props: EditGridProps & {
    rows: ProposedDateTallyItem[];
    sort: DateSort;
    confirmed: boolean;
  },
): JSX.Element {
  const rows = sortedRows(props.rows);
  const groups =
    props.sort === 'availability'
      ? groupByAvailabilityBands(rows, props.availabilityBands, props.t)
      : groupByWeek(rows, props.locale, props.t);
  return (
    <>
      {groups.map((group) => {
        const rowElements = group.rows.map((row) => <DateRow key={row.id} {...props} row={row} />);
        // Long availability bands collapse so repeated tallies do not bury
        // stronger bands. Not-playable dates always stay behind a disclosure.
        // The default is deterministic (threshold + band kind, never user
        // memory), including after HTMX swaps. Week-grouped dates stay plain.
        const collapsible =
          props.sort === 'availability'
          && (group.key === 'notPlayable' || group.rows.length > BAND_COLLAPSE_THRESHOLD);
        return (
          <section key={group.key}>
            {collapsible ? (
              <details class="availability-band" open={group.key === 'fullStrength'}>
                <summary>
                  <RailGroupHeading group={group} t={props.t} matchFormat={props.matchFormat} />
                </summary>
                {rowElements}
              </details>
            ) : (
              <>
                <RailGroupHeading group={group} t={props.t} matchFormat={props.matchFormat} />
                {rowElements}
              </>
            )}
          </section>
        );
      })}
    </>
  );
}

/**
 * Voting: the Proposed Dates with "Add dates", the list actions and the row
 * actions. A `div`, not a `section`: its h2 shares the head row with "Add dates".
 */
function VotingDates(props: EditGridProps): JSX.Element {
  const addDatesOpen = props.addDatesOpen === true;
  return (
    <div id="proposed-dates-management" class="dates-list">
      <div class="rail-head">
        <h2>{props.t('proposed_dates_management')}</h2>
        {props.planningWindowEnded ? null : (
          <button
            type="button"
            class="button border add-dates-toggle"
            aria-expanded={String(addDatesOpen)}
            aria-controls="add-dates-panel"
          >
            <i aria-hidden="true">expand_more</i>
            {props.t('add_dates')}
          </button>
        )}
      </div>
      {props.planningWindowEnded ? (
        <PlanningWindowEndedNote
          t={props.t}
          locale={props.locale}
          last={props.planningWindowLast}
          class="confirm-unavailable"
        />
      ) : (
        <div id="add-dates-panel" class="add-dates-panel" hidden={!addDatesOpen}>
          <h3>{props.t('proposed_dates_generate_section')}</h3>
          <EditGenerateForm {...props} />
          <h3>{props.t('add_one_date')}</h3>
          <EditAddDateForm {...props} />
          {props.success ? <p class="mt-2">{props.t('proposed_date_added')}</p> : null}
        </div>
      )}
      <div class="row wrap mt-2">
        {props.proposedDates.some((pd) => pd.votable) ? (
          <ExportCalendarLink href={organizerCalendarHref(props)} t={props.t} />
        ) : null}
        {refreshCheckShown(props) ? (
          <div class="refresh-check-tooltip">
            <button
              type="button"
              class="button border"
              hx-post={withOrganizerPassword(
                `/edit/${props.sessionId}/refresh-clashes`,
                props.organizerPassword,
              )}
              hx-target="#edit-grid"
              id="edit-refresh-clashes"
              aria-describedby="edit-refresh-clash-tooltip"
            >
              <i aria-hidden="true">refresh</i>
              {props.t('clash_check_refresh')}
            </button>
            <span class="tooltip" role="tooltip" id="edit-refresh-clash-tooltip">
              {props.t('clash_check_refresh_tooltip')}
              {props.lastChecked === undefined
                ? null
                : ` ${props.t('clash_check_last_checked', { time: props.lastChecked })}`}
            </span>
          </div>
        ) : null}
      </div>
      <CheckNoticeAlert notice={props.checkNotice} t={props.t} />

      {props.proposedDates.length > 1 ? (
        <SortControl
          sort={props.sort}
          t={props.t}
          selectUrl={withOrganizerPassword(`/edit/${props.sessionId}`, props.organizerPassword)}
          target="#edit-grid"
        />
      ) : null}

      {props.proposedDates.some((row) => !confirmable(row)) ? (
        <p id={CONFIRM_UNAVAILABLE_ID} class="confirm-unavailable">
          {props.t('confirm_not_accepted')}
        </p>
      ) : null}

      <DateGroups {...props} rows={props.proposedDates} sort={props.sort} confirmed={false} />
    </div>
  );
}

/** Confirmed: the other dates as history, by date (no sort, no checks, no actions); the export moved to the page's main action. */
function OrganizerConfirmedHistory(props: EditGridProps): JSX.Element | null {
  return (
    <ConfirmedHistory
      id="proposed-dates-management"
      t={props.t}
      rows={props.proposedDates}
      confirmedId={confirmedRow(props)?.id}
      renderRows={(rows) => <DateGroups {...props} rows={rows} sort="date" confirmed={true} />}
    />
  );
}

/** The Proposed Dates: the voting list, or the history once Confirmed. */
export function ProposedDates(props: EditGridProps): JSX.Element | null {
  return props.status === 'Confirmed' ? (
    <OrganizerConfirmedHistory {...props} />
  ) : (
    <VotingDates {...props} />
  );
}
