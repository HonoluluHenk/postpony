import type { JSX } from 'hono/jsx/jsx-runtime';
import { type DateClashes, isDateClashing } from '../../../lib/clashes';
import type {
  MatchFormat,
  PostponementStatus,
  Team,
  Venue,
  VenueOccupancyLimit,
  VoteTallyItem,
} from '../../../lib/models';
import { canCreateProposedDates } from '../../../lib/postponement';
import { formatLocalizedDateTime, parseIsoToPlainDateTime } from '../../../lib/temporal-utils';
import type { VenueOccupancy } from '../../../lib/venue-occupancy';
import type { AppLocale, TranslateFn, TranslationKeys } from '../../../locales';
import { localeConfig, weekdayLabels } from '../../../locales';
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
import { VoteTally } from '../../partials/vote-tally';
import { withOrganizerPassword } from './edit-auth';
import type { OwnTeamView } from './own-team-view';
import { OwnTeamVotes, VOTE_KEYS } from './own-team-votes';

export interface ProposedDateTallyItem extends VoteTallyItem {
  votable: boolean;
  /** whether the opponent captain still allows voting on this date. */
  opponentVotable: boolean;
  /** whether the opponent captain accepted this date; required to confirm. */
  accepted: boolean;
  /** ISO start/end range of the proposed date (week grouping + date cell). */
  dateTimeRange: {
    start: string;
    end: string
  };
  clashes?: DateClashes;
  /** venue number the date applies to; absent means venue 1 (legacy dates predate venues). */
  venueNumber?: number;
  venueOccupancyLimit?: VenueOccupancyLimit;
  /** Venue Occupancy snapshot from the last check; absent when never checked, the scrape failed, or the session has no club id. */
  venueOccupancy?: VenueOccupancy;
  /** Compact date+time for the card header (weekday prefix retained), e.g. `Sa, 8/29/26, 4:00 PM`. */
  shortDisplay?: string;
}

/**
 * Number of venue options offered when the Postponement carries no scraped
 * venues. Single source of truth for the spec rule "empty venues → 1..10",
 * shared with the handler's validation bound.
 */
export const FALLBACK_VENUE_COUNT = 10;

export type EditPartialsData = OwnTeamView & {
  sessionId: string;
  matchFormat: MatchFormat;
  status: PostponementStatus;
  reopenCount: number;
  /** Which team the organizer belongs to; drives the "Available" sort. */
  organizerTeam: Team;
  homeTeam?: string;
  guestTeam?: string;
  /** Original match datetime in the page's one date format (`dateParts`, page head); empty when unknown. */
  originalMatchDateTimeDisplay: string;
  /** Rail ordering; `date` is week-grouped, `availability` renders the domain bands. */
  sort: DateSort;
  /** The organizer team's ranked availability bands, in the domain's order (ADR-0027). */
  availabilityBands: AvailabilityBand[];
  proposedDates: ProposedDateTallyItem[];
  homeProposedDates: VoteTallyItem[];
  awayProposedDates: VoteTallyItem[];
  clashCheckable: boolean;
  /** The last schedule check failed transiently; clash data may be out of date. */
  clashDataStale: boolean;
  venues: Venue[];
  /** Storage key the generator's "slate memory" uses; absent when the organizer team has no click-tt identity. */
  generatorMemoryKey?: string;
};

/** The edit view interface: the data builder's output plus the view/extra fields the page and its partials take. */
export interface EditGridProps extends EditPartialsData {
  t: TranslateFn;
  locale: AppLocale;
  inputFormat: string;
  /** Origin used to build the absolute calendar-export link. */
  baseUrl: string;
  /** Original match datetime in the locale's input token format (add-date prefill). */
  proposedDateTime?: string;
  error?: string;
  success?: boolean;
  times?: readonly string[];
  venueOccupancyLimits?: readonly string[];
  generatorInvalidRow?: number;
  generatorError?: string;
  generatorSuccessCount?: number;
  generatorFromError?: string;
  generatorToError?: string;
  refreshError?: boolean;
  confirmClashWarning?: boolean;
  fromDate?: string;
  toDate?: string;
  playerName?: string;
  teamId?: 'home' | 'away';
  playerError?: string;
  statusMessage?: string;
  /** Organizer-captain password, appended to every edit-mutation URL so the guard passes. */
  organizerPassword?: string;
  /** Render "Add dates" open: the response to an add-form submit keeps its result (and HTMX's focus target) visible. */
  addDatesOpen?: boolean;
}

/* ------------------------------------------------------------------ */
/* Vote dots (replaces the three vote tables)                          */

/* ------------------------------------------------------------------ */

function dotClass(vote: OwnTeamView['ownTeamResults'][number]['votes'][number]['vote']): string {
  if (vote === 'Yes') {
    return 'vote-dot--yes';
  }
  if (vote === 'No') {
    return 'vote-dot--no';
  }
  if (vote === 'IfNecessary') {
    return 'vote-dot--ifnecessary';
  }
  return 'vote-dot--none';
}

function VoteDots(props: {
  row: ProposedDateTallyItem;
  roster: readonly {
    id: string;
    name: string
  }[];
  ownTeamResults: EditGridProps['ownTeamResults'];
  t: TranslateFn
}): JSX.Element {
  const {t} = props;
  const result = props.ownTeamResults.find((r) => r.dateId === props.row.id);
  const voteFor = (playerId: string): OwnTeamView['ownTeamResults'][number]['votes'][number]['vote'] =>
    result?.votes.find((v) => v.playerId === playerId)?.vote ?? null;
  const voted = result?.voted ?? 0;
  const total = result?.total ?? 0;
  return (
    <div class="vote-dots">
      <span class="vote-dots-label">{t('own_team_votes')}</span>
      <div class="vote-dots-group" role="list">
        {props.roster.map((player) => {
          const vote = voteFor(player.id);
          const voteText = vote ? t(VOTE_KEYS[vote]) : t('no_vote');
          return (
            <span
              key={player.id}
              role="listitem"
              class={`vote-dot ${dotClass(vote)}`}
              aria-label={`${player.name}: ${voteText}`}
            />
          );
        })}
      </div>
      <span class="vote-dot-count">{t('voted_count', {voted: String(voted), total: String(total)})}</span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Date parts, check chips, Opponent Captain state                     */

/* ------------------------------------------------------------------ */

/** A date's weekday, day and month, time and year: the one date format of the Organizer page (rows and head). */
export function dateParts(iso: string, locale: AppLocale): { day: string; date: string; time: string; year: string } {
  const dt = parseIsoToPlainDateTime(iso);
  return {
    day: weekdayLabels[locale][dt.dayOfWeek - 1] ?? '',
    date: formatLocalizedDateTime(dt, locale, {month: 'long', day: 'numeric'}),
    time: formatLocalizedDateTime(dt, locale, {timeStyle: 'short'}),
    year: String(dt.year),
  };
}

/** A Proposed Date can be confirmed once both sides leave it open and the Opponent Captain accepted it. */
function confirmable(row: ProposedDateTallyItem): boolean {
  return row.votable && row.opponentVotable && row.accepted;
}

/**
 * Chips only for exceptions (a Clash, a busy venue) and for "not checked", so
 * a date without chips is checked and clear. Clash and Venue Occupancy stay
 * separate chips.
 */
function DateChips(props: {
  row: ProposedDateTallyItem;
  t: TranslateFn;
  locale: AppLocale
}): JSX.Element | null {
  const {row, t, locale} = props;
  const clashTime = (start: string): string =>
    formatLocalizedDateTime(parseIsoToPlainDateTime(start), locale, {timeStyle: 'short'});
  const chips: JSX.Element[] = [];
  if (row.clashes === undefined) {
    chips.push(<span class="chip">{t('clash_check_not_checked')}</span>);
  } else {
    for (const clash of row.clashes.home) {
      chips.push(<span class="chip chip--error">
        {t('clash_line_home', {time: clashTime(clash.start), opponent: clash.opponent})}
      </span>);
    }
    for (const clash of row.clashes.away) {
      chips.push(<span class="chip chip--error">
        {t('clash_line_away', {time: clashTime(clash.start), opponent: clash.opponent})}
      </span>);
    }
  }
  if (row.venueOccupancy === undefined) {
    chips.push(<span class="chip">{t('venue_occupancy_not_checked')}</span>);
  } else if (row.venueOccupancy.count > 0) {
    const occupancyClass = row.venueOccupancyLimit !== undefined
                           && row.venueOccupancy.count >= row.venueOccupancyLimit
                           ? 'chip--error'
                           : 'chip--warn';
    chips.push(
      <span class={`chip ${occupancyClass}`}>
        {row.venueOccupancy.count === 1
         ? t('venue_occupancy_line_one')
         : t('venue_occupancy_line', {count: String(row.venueOccupancy.count)})}
      </span>,
    );
  }
  return chips.length > 0 ? <div class="date-chips">{chips}</div> : null;
}

function opponentStateKey(row: ProposedDateTallyItem): TranslationKeys {
  if (!row.opponentVotable) {
    return 'opponent_state_hidden';
  }
  return row.accepted ? 'opponent_state_accepted' : 'opponent_state_open';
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
  confirmed: boolean;
  organizerPassword?: string
}): JSX.Element {
  const {row, sessionId, t, organizerPassword} = props;
  const visibilityKey = row.votable ? 'hide_date' : 'show_date';
  const canConfirm = confirmable(row);
  return (
    <div class="date-actions">
      <button
        type="button"
        id={`votable-${row.id}`}
        class="button transparent"
        hx-post={withOrganizerPassword(`/edit/${sessionId}/proposed-date-visibility?proposedDateId=${row.id}&votable=${!row.votable}`, organizerPassword)}
        hx-target="#edit-grid"
        aria-label={controlNameWithDate(t, visibilityKey, row.display)}
      >{t(visibilityKey)}</button>
      <button
        type="button"
        class="button transparent"
        data-open-dialog={`delete-proposed-date-${row.id}`}
        aria-label={controlNameWithDate(t, 'delete_proposed_date', row.display)}
      >{t('delete_proposed_date')}</button>
      {props.confirmed ? null : (
        <button
          type="button"
          class="button"
          hx-post={withOrganizerPassword(`/edit/${sessionId}/proposed-date-confirm?proposedDateId=${row.id}`, organizerPassword)}
          hx-target="#edit-grid"
          aria-label={controlNameWithDate(t, 'confirm_date', row.display)}
          disabled={!canConfirm}
          aria-describedby={canConfirm ? undefined : CONFIRM_UNAVAILABLE_ID}
        >{t('confirm_date')}</button>
      )}
      <dialog id={`delete-proposed-date-${row.id}`} class="padding small-round surface"
              aria-labelledby={`delete-proposed-date-title-${row.id}`}>
        <h4 id={`delete-proposed-date-title-${row.id}`}>{t('delete_proposed_date_confirm_title')}</h4>
        <p>{t('delete_proposed_date_confirm_message', {date: row.display})}</p>
        <div class="row">
          <button type="button" class="button border" data-dismiss-dialog>{t('cancel')}</button>
          <form
            hx-post={withOrganizerPassword(`/edit/${sessionId}/proposed-date-delete?proposedDateId=${row.id}`, organizerPassword)}
            hx-target="#edit-grid">
            <button type="submit" class="button">{t('delete_proposed_date')}</button>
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
  times?: readonly string[];
  invalidRow?: number;
  error?: string;
  successCount?: number;
  fromError?: string;
  toError?: string;
  fromDate?: string;
  toDate?: string;
  organizerPassword?: string;
  generatorMemoryKey?: string;
  venueOccupancyLimits?: readonly string[];
  /** Generate is the view's one filled button (Draft); otherwise bordered. */
  primary?: boolean;
}

export function GenerateForm(props: GenerateFormProps): JSX.Element {
  const {sessionId, t, locale, times, fromDate, toDate, fromError, toError} = props;
  const rowAction = withOrganizerPassword(`/edit/${sessionId}/proposed-dates`, props.organizerPassword);
  const timeFormat = localeConfig(locale).timeFormat;
  const dateFormat = localeConfig(locale).dateFormat;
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
      <input type="hidden" name="generate" value="tuple"/>
      <div class="generate-controls mt-2">
        <div class={`date-field field label border${fromError ? ' invalid' : ''}`}>
          <input
            id="fromDate"
            type="text"
            name="fromDate"
            value={fromValue}
            placeholder={dateFormat}
            lang={locale}
            autocomplete="off"
            inputmode="numeric"
            aria-invalid={fromError ? 'true' : undefined}
            aria-describedby={fromError ? 'fromDate-error' : undefined}
          />
          <label for="fromDate">{t('proposed_dates_generate_from_label')}</label>
          {fromError ? <span id="fromDate-error" class="error" role="alert">{fromError}</span> : null}
          <button type="button" id="fromDate-picker" class="button picker-btn"
                  aria-label={t('proposed_dates_generate_from_picker_label')}
                  title={t('proposed_dates_generate_from_picker_label')}>
            <i aria-hidden="true">calendar_today</i>
          </button>
        </div>
        <div class={`date-field field label border${toError ? ' invalid' : ''}`}>
          <input
            id="toDate"
            type="text"
            name="toDate"
            value={toValue}
            placeholder={dateFormat}
            lang={locale}
            autocomplete="off"
            inputmode="numeric"
            aria-invalid={toError ? 'true' : undefined}
            aria-describedby={toError ? 'toDate-error' : undefined}
          />
          <label for="toDate">{t('proposed_dates_generate_to_label')}</label>
          {toError ? <span id="toDate-error" class="error" role="alert">{toError}</span> : null}
          <button type="button" id="toDate-picker" class="button picker-btn"
                  aria-label={t('proposed_dates_generate_to_picker_label')}
                  title={t('proposed_dates_generate_to_picker_label')}>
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
        <span/>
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
              <span class="generate-weekday">{weekday}</span>
              <div class={`field small border${invalid ? ' invalid' : ''}`}>
                <input
                  id={`time-${index}`}
                  type="text"
                  name="time[]"
                  aria-label={t('proposed_dates_generate_time_row_label', {weekday})}
                  placeholder={timeFormat}
                  lang={locale}
                  autocomplete="off"
                  inputmode={timeInputMode}
                  value={value}
                  aria-invalid={invalid ? 'true' : undefined}
                  aria-describedby={invalid ? `time-${index}-error` : undefined}
                />
                <button type="button" id={`time-${index}-picker`} class="button picker-btn"
                        aria-label={t('proposed_dates_generate_time_picker_label', {weekday})}
                        title={t('proposed_dates_generate_time_picker_label', {weekday})}>
                  <i aria-hidden="true">schedule</i>
                </button>
              </div>
              <div class="field small border">
                <select id={`venueOccupancyLimit-${index}`} name="venueOccupancyLimit[]"
                        aria-label={t('proposed_dates_generate_venue_limit_label', {weekday})}>
                  <option value=""
                          selected={limitValue === ''}>{t('proposed_dates_generate_venue_limit_no_limit')}</option>
                  {(['1', '2', '3', '4'] as const).map((limit) => (
                    <option key={limit} value={limit} selected={limitValue === limit}>{limit}</option>
                  ))}
                </select>
              </div>
              {/* In flow under the row, so it never overlaps the next weekday. */}
              {invalid ? <p id={`time-${index}-error`} class="error-text generate-row-error"
                            role="alert">{t('proposed_dates_generate_time_invalid')}</p> : null}
            </li>
          );
        })}
      </ol>
      <div class="row mt-4">
        <button type="submit" class={props.primary ? undefined : 'button border'}>
          {t('proposed_dates_generate_button')}
        </button>
      </div>
      {props.error ? <p class="error mt-2" role="alert">{props.error}</p> : null}
      {typeof props.successCount === 'number' && props.successCount > 0 ? (
        <div class="mt-2">
          <i aria-hidden="true">check_circle</i>
          <div class="max">
            <p>{t('proposed_dates_generate_added', {count: String(props.successCount)})}</p>
          </div>
        </div>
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
      inputFormat={props.inputFormat}
      venueOptions={venueOptionElements(props.venues)}
      proposedDateTime={props.proposedDateTime}
      error={props.error}
      organizerPassword={props.organizerPassword}
    />
  );
}

/* ------------------------------------------------------------------ */
/* The rail: week-grouped dense date list + add-date form              */

/* ------------------------------------------------------------------ */

/** The venue `<option>`s both add forms offer: the scraped venues, or 1..FALLBACK_VENUE_COUNT without them. */
export function venueOptionElements(venues: readonly Venue[]): JSX.Element[] {
  return venues.length > 0
         ? venues.map((venue) => (
      <option key={venue.venueNumber} value={venue.venueNumber}>
        ({venue.venueNumber}) - {venue.shortName}
      </option>
    ))
         : Array.from({length: FALLBACK_VENUE_COUNT}, (_, index) => (
      <option key={index + 1} value={index + 1}>{index + 1}</option>
    ));
}

export function AddDateForm(props: {
  sessionId: string;
  t: TranslateFn;
  locale: AppLocale;
  inputFormat: string;
  venueOptions: JSX.Element[];
  proposedDateTime?: string;
  error?: string;
  organizerPassword?: string
}): JSX.Element {
  const {sessionId, t, locale, inputFormat, venueOptions} = props;
  return (
    <form hx-post={withOrganizerPassword(`/edit/${sessionId}/proposed-dates`, props.organizerPassword)}
          hx-target="#edit-grid" class="add-date-form mt-4">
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
            placeholder={inputFormat}
            lang={locale}
            autocomplete="off"
          />
          <label for="proposedDateTime">{t('proposed_date_time_label')}</label>
          {props.error ? <span id="proposedDateTime-error" class="error" role="alert">{props.error}</span> : null}
          <button type="button" id="proposedDateTimePicker" class="button picker-btn"
                  aria-label={t('proposed_date_time_picker_label')} title={t('proposed_date_time_picker_label')}>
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
        <button type="submit" id="add-proposed-date-submit" class="button border">{t('add_proposed_date')}</button>
      </div>
    </form>
  );
}

function tallyById(items: readonly VoteTallyItem[]): Map<string, VoteTallyItem> {
  return new Map(items.map((item) => [item.id, item]));
}

/**
 * Both teams' tallies for one date, e.g. `Thun: 3 (2/1/0)`:
 * availability (can play = yes + if-needed), then yes / if-needed / no.
 */
function TeamTallies(props: {
  row: ProposedDateTallyItem;
  homeTeam: string;
  guestTeam: string;
  homeTallies: Map<string, VoteTallyItem>;
  awayTallies: Map<string, VoteTallyItem>;
}): JSX.Element {
  const format = (team: string, item: VoteTallyItem | undefined): string =>
    item
    ? `${team}: ${item.yes + item.ifNecessary} (${item.yes}/${item.ifNecessary}/${item.no})`
    : `${team}: 0 (0/0/0)`;
  return (
    <div class="team-tallies">
      <span class="team-tally">{format(props.homeTeam, props.homeTallies.get(props.row.id))}</span>
      <span class="team-tally">{format(props.guestTeam, props.awayTallies.get(props.row.id))}</span>
    </div>
  );
}

export function ProposedDatesRail(props: EditGridProps): JSX.Element {
  const confirmed = props.status === 'Confirmed';
  const canCreateDates = canCreateProposedDates(props.status);
  const roster = props.organizerPlayers.map((p) => ({id: p.id, name: p.name}));
  // With no date left there is nothing to scroll past, so the forms stay open.
  const addDatesOpen = props.addDatesOpen === true || props.proposedDates.length === 0;
  const sort = props.sort;
  const rows = sortedRows(props.proposedDates);
  const homeTallies = tallyById(props.homeProposedDates);
  const awayTallies = tallyById(props.awayProposedDates);
  const groups = sort === 'availability'
                 ? groupByAvailabilityBands(rows, props.availabilityBands, props.t)
                 : groupByWeek(rows, props.locale, props.t);
  const homeTeam = props.homeTeam ?? props.t('home_team');
  const guestTeam = props.guestTeam ?? props.t('away_team');

  return (
    <section id="proposed-dates-management" class="edit-rail">
      <div class="rail-head">
        <h2>{props.t('proposed_dates_management')}</h2>
        {canCreateDates ? (
          <button type="button" class="button border add-dates-toggle" aria-expanded={String(addDatesOpen)}
                  aria-controls="add-dates-panel">
            <i aria-hidden="true">expand_more</i>
            {props.t('add_dates')}
          </button>
        ) : null}
      </div>
      {canCreateDates ? (
        <div id="add-dates-panel" class="add-dates-panel" hidden={!addDatesOpen}>
          <h3>{props.t('proposed_dates_generate_section')}</h3>
          <EditGenerateForm {...props}/>
          <h3>{props.t('add_one_date')}</h3>
          <EditAddDateForm {...props}/>
          {props.success ? (
            <p class="mt-2">{props.t('proposed_date_added')}</p>
          ) : null}
        </div>
      ) : null}
      <div class="row wrap mt-2">
        {props.proposedDates.some((pd) => pd.votable) ? (
          <a class="button border" href={`${props.baseUrl}/edit/${props.sessionId}/calendar.ics`} hx-boost="false"
             data-no-spinner>
            <i aria-hidden="true">download</i>
            {props.t('export_calendar')}
          </a>
        ) : null}
        {props.clashCheckable && props.proposedDates.length > 0 ? (
          <div class="refresh-check-tooltip">
            <button type="button" class="button border"
                    hx-post={withOrganizerPassword(`/edit/${props.sessionId}/refresh-clashes`, props.organizerPassword)}
                    hx-target="#edit-grid"
                    aria-describedby="edit-refresh-clash-tooltip">
              <i aria-hidden="true">refresh</i>
              {props.t('clash_check_refresh')}
            </button>
            <span class="tooltip" role="tooltip" id="edit-refresh-clash-tooltip">
              {props.t('clash_check_refresh_tooltip')}
            </span>
          </div>
        ) : null}
      </div>
      {props.refreshError ? <p class="error mt-2" role="alert">{props.t('clash_check_refresh_failed')}</p> : null}
      {props.clashDataStale && !props.refreshError ? <p class="error mt-2"
                                                        role="alert">{props.t('clash_data_stale')}</p> : null}
      {props.confirmClashWarning ? (
        <p class="confirm-clash-warning mt-2">
          <i aria-hidden="true">warning</i>
          {props.t('clash_check_confirm_warning')}
        </p>
      ) : null}

      {props.proposedDates.length > 1 ? <SortControl sort={sort} t={props.t}
                                                     selectUrl={withOrganizerPassword(`/edit/${props.sessionId}`, props.organizerPassword)}
                                                     target="#edit-grid"/> : null}

      {!confirmed && props.proposedDates.some((row) => !confirmable(row)) ? (
        <p id={CONFIRM_UNAVAILABLE_ID} class="confirm-unavailable">{props.t('confirm_not_accepted')}</p>
      ) : null}

      {groups.map((group) => {
        const rows = group.rows.map((row) => {
          const parts = dateParts(row.dateTimeRange.start, props.locale);
          const hasClashes = isDateClashing(row.clashes);
          const rowClass = `date-row${row.votable ? '' : ' date-row--hidden'}${hasClashes ? ' clash-row' : ''}`;
          return (
            <article key={row.id} class={rowClass} role={hasClashes ? 'group' : undefined}
                     aria-label={hasClashes ? props.t('team_schedule_clash_row_label', {date: row.display}) : undefined}>
              <div class="date-cell">
                <h4 class="visually-hidden">{row.display}</h4>
                <span class="date-day" aria-hidden="true">{parts.day}</span>
                <span class="date-num" aria-hidden="true">{parts.date}</span>
                <span class="date-time" aria-hidden="true">{parts.time}</span>
                <span class="date-year" aria-hidden="true">{parts.year}</span>
                {row.votable ? null : <span class="date-hidden-mark">{props.t('date_hidden')}</span>}
              </div>
              <div class="date-main">
                <div class="date-meta">
                  <VenueChip venueNumber={row.venueNumber} venues={props.venues} class="date-venue"/>
                  <span class="date-opponent">{props.t(opponentStateKey(row))}</span>
                </div>
                <DateChips row={row} t={props.t} locale={props.locale}/>
                <TeamTallies row={row} homeTeam={homeTeam} guestTeam={guestTeam} homeTallies={homeTallies}
                             awayTallies={awayTallies}/>
                <VoteDots row={row} roster={roster} ownTeamResults={props.ownTeamResults} t={props.t}/>
                <DateActions row={row} sessionId={props.sessionId} t={props.t} confirmed={confirmed}
                             organizerPassword={props.organizerPassword}/>
              </div>
            </article>
          );
        });
        // Long availability bands collapse so repeated tallies do not bury
        // stronger bands. Not-playable dates always stay behind a disclosure.
        // The default is deterministic (threshold + band kind, never user
        // memory), including after HTMX swaps. Week-grouped dates stay plain.
        const collapsible = sort === 'availability' && (group.key === 'notPlayable'
          || group.rows.length > BAND_COLLAPSE_THRESHOLD);
        return (
          <section key={group.key}>
            {collapsible ? (
              <details class="availability-band" open={group.key === 'fullStrength'}>
                <summary>
                  <RailGroupHeading group={group} t={props.t} matchFormat={props.matchFormat}/>
                </summary>
                {rows}
              </details>
            ) : (
               <>
                 <RailGroupHeading group={group} t={props.t} matchFormat={props.matchFormat}/>
                 {rows}
               </>
             )}
          </section>
        );
      })}

      {props.proposedDates.length === 0 ? (
        <p class="muted mt-2">{props.t('proposed_dates_none')}</p>
      ) : null}

      {props.proposedDates.length > 0 ? (
        <div class="edit-votes">
          <OwnTeamVotes organizerPlayers={props.organizerPlayers} ownTeamResults={props.ownTeamResults} t={props.t}/>
          <VoteTally
            proposedDates={props.homeProposedDates}
            t={props.t}
            headingLevel={3}
            titleId="vote-summary-home-title"
            title={props.t('vote_summary_home')}
            disclosure={true}
          />
          <VoteTally
            proposedDates={props.awayProposedDates}
            t={props.t}
            headingLevel={3}
            titleId="vote-summary-away-title"
            title={props.t('vote_summary_away')}
            disclosure={true}
          />
        </div>
      ) : null}
    </section>
  );
}
