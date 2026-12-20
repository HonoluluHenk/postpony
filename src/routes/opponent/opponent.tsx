import type { JSX } from 'hono/jsx/jsx-runtime';
import type { ViewContext } from '../../app';
import type { Clash } from '../../lib/clashes';
import type { Player, Postponement, ProposedDate } from '../../lib/models';
import { canChangeDatesAndPlayers, matchUpLine, opponentTeam, storedTeamName } from '../../lib/postponement';
import { formatLocalizedDateTime, parseIsoToPlainDateTime } from '../../lib/temporal-utils';
import type { AppLocale, TranslateFn } from '../../locales';
import { dateParts, datePartsLine } from '../edit/id/proposed-dates-section';
import { StatusChip } from '../edit/id/status-chip';
import { HEADING_IN_CONTENT, pageLayout } from '../layouts/main';
import { AddPlayerForm } from '../partials/add-player-form';
import { ConfirmedHistory } from '../partials/confirmed-history';
import {
  type AvailabilityBand,
  type DateSort,
  groupByAvailabilityBands,
  groupByWeek,
  RailGroupHeading,
  reducedStrengthPlayerRange,
  SortControl,
  sortedRows,
} from '../partials/sort-control';
import { StatusAnnouncement } from '../partials/status-announcement';
import { WorkflowInstructions } from '../partials/workflow-instructions';
import { withOpponentPassword } from './opponent-utils';

export interface OpponentDateItem {
  id: string;
  display: string;
  /** ISO start/end range backing the four-part date cell. */
  dateTimeRange: {
    start: string;
    end: string
  };
  /**
   * The opponent side's own clash lines only: undefined when never checked
   * (the date renders no clash UI at all), empty when checked clean.
   */
  ownClashes?: Clash[];
  opponentVotable: boolean;
  accepted: boolean;
  yes: number;
  no: number;
  ifNecessary: number;
}

export interface OpponentViewData {
  opponentTeamName: string;
  players: Player[];
  dates: OpponentDateItem[];
  /** List ordering; `date` is week-grouped, `availability` renders the domain bands. */
  sort: DateSort;
  /** The opponent team's ranked availability bands, in the domain's order (ADR-0027). */
  availabilityBands: AvailabilityBand[];
  /**
   * Whether the opponent side carries a click-tt team identity, i.e. the
   * re-check button can run. Without an identity the page offers no check.
   */
  refreshCheckable: boolean;
}

export interface OpponentPageProps extends ViewContext, OpponentViewData {
  title?: string;
  session: Postponement;
  opponentCaptainPassword?: string;
  playerName?: string;
  playerError?: string;
  statusMessage?: string;
  /** Failed re-check with a previous snapshot: keep the chips, show the warning. */
  refreshError?: boolean;
  globalError?: string;
}

/**
 * The opponent page's per-date chip row: the opponent side's own clash lines,
 * or the clean chip when that side is checked and clean. A date with no clash
 * data renders no clash UI at all — deliberately no venue, accepted/opponent-votable,
 * not-checked, or occupancy chips, and never the organizer side's lines.
 */
function OpponentDateChips(props: {
  date: OpponentDateItem;
  t: TranslateFn;
  locale: AppLocale
}): JSX.Element | null {
  const {date, t, locale} = props;
  if (date.ownClashes === undefined) {
    return null;
  }
  if (date.ownClashes.length === 0) {
    return (
      <div class="date-chips">
        <span class="chip chip--clean">{t('clash_check_clean')}</span>
      </div>
    );
  }
  return (
    <div class="date-chips">
      {date.ownClashes.map((clash) => (
        <span class="chip chip--error" key={`${clash.start}-${clash.opponent}`}>
          {t('clash_line', {
            time: formatLocalizedDateTime(parseIsoToPlainDateTime(clash.start), locale, {timeStyle: 'short'}),
            opponent: clash.opponent,
          })}
        </span>
      ))}
    </div>
  );
}

/** The opponent team's tally for one date: available (yes + if necessary), then yes/if necessary/no. */
function TeamTally(props: { date: OpponentDateItem; teamName: string; t: TranslateFn }): JSX.Element {
  const {date} = props;
  return (
    <span class="team-tally">
      {props.t('opponent_team_votes', {team: props.teamName})}: {date.yes + date.ifNecessary} ({date.yes}/{date.ifNecessary}/{date.no})
    </span>
  );
}

function DateActions(props: {
  session: Postponement;
  date: OpponentDateItem;
  t: TranslateFn;
  opponentCaptainPassword?: string;
}): JSX.Element {
  const {session, date, t, opponentCaptainPassword} = props;
  return (
    <div class="date-actions">
      <label class="action action--votable action--opponent-votable" title={t('opponent_votable_toggle')}>
        <input
          type="checkbox"
          id={`opponent-votable-${date.id}`}
          hx-post={withOpponentPassword(`/opponent/${session.id}/votable?proposedDateId=${date.id}&opponentVotable=${!date.opponentVotable}`, opponentCaptainPassword)}
          hx-target="#opponent-view"
          checked={date.opponentVotable}
          aria-label={t('opponent_votable_toggle_aria', {date: date.display})}
        />
        {t('opponent_votable')}
      </label>
      <label class="action action--votable action--accepted" title={t('opponent_accepted_toggle')}>
        <input
          type="checkbox"
          id={`opponent-accepted-${date.id}`}
          hx-post={withOpponentPassword(`/opponent/${session.id}/accepted?proposedDateId=${date.id}&accepted=${!date.accepted}`, opponentCaptainPassword)}
          hx-target="#opponent-view"
          checked={date.accepted}
          aria-label={t('opponent_accepted_toggle_aria', {date: date.display})}
        />
        {t('opponent_accepted')}
      </label>
    </div>
  );
}

/** The confirmed date while Confirmed; undefined otherwise (a reopen keeps the id as history). */
function confirmedDate(session: Postponement): ProposedDate | undefined {
  return session.status === 'Confirmed'
         ? session.proposedDates.find((date) => date.id === session.confirmedProposedDateId)
         : undefined;
}

/**
 * The header's title: the opponent team name, or an empty slot in Confirmed,
 * where the confirmed date is the h1 in `#opponent-view`. Partials re-send it
 * out of band, so a status change by the Organizer never leaves a stale head.
 */
export function opponentHeadingTitle(props: Pick<OpponentPageProps, 'session' | 'opponentTeamName'>): string | typeof HEADING_IN_CONTENT {
  return confirmedDate(props.session) ? HEADING_IN_CONTENT : props.opponentTeamName;
}

/**
 * Confirmed leads with the result, as on the Organizer page: the confirmed date
 * is the h1, the match-up the line beneath. Outside `#opponent-view`, so
 * partials re-send it out of band; otherwise an empty slot with the same id.
 */
export function OpponentHead(props: Pick<OpponentPageProps, 'session' | 'locale' | 't' | 'opponentTeamName' | 'dates'> & { isOob?: boolean }): JSX.Element {
  const date = confirmedDate(props.session);
  const oob = props.isOob ? 'true' : undefined;
  // The confirmed date's row left the list (history), so its tally sits with the result, as the Organizer's vote dots do.
  const tallied = props.dates.find((item) => item.id === date?.id);
  return date ? (
    <header id="opponent-head" class="edit-head opponent-head" hx-swap-oob={oob}>
      <h1>{datePartsLine(date.dateTimeRange.start, props.locale)}</h1>
      <p class="edit-head-matchup">{matchUpLine(props.session.homeTeam ?? '', props.session.guestTeam ?? '')}</p>
      {tallied ? <TeamTally date={tallied} teamName={props.opponentTeamName} t={props.t}/> : null}
    </header>
  ) : <span id="opponent-head" hidden hx-swap-oob={oob}/>;
}

/**
 * The Opponent Captain's "How it works": open with the steps while voting,
 * closed on the confirmed note once Confirmed. Partials re-send it out of band
 * (ui.js re-applies a stored open/closed choice), so a confirm by the Organizer
 * in another tab never leaves the Voting steps listed.
 */
export function OpponentWorkflowInstructions(props: { session: Postponement; t: TranslateFn; isOob?: boolean }): JSX.Element {
  const confirmed = props.session.status === 'Confirmed';
  return (
    <WorkflowInstructions
      id="opponent-workflow"
      storageKey="postpony-workflow-opponent"
      open={!confirmed}
      heading={props.t('workflow_heading')}
      steps={[
        props.t('workflow_opponent_step1'),
        props.t('workflow_opponent_step2'),
        props.t('workflow_opponent_step3'),
        props.t('workflow_opponent_step4'),
      ]}
      tip={props.t('workflow_sort_tip', {
        playerRange: reducedStrengthPlayerRange(props.session.matchFormat, props.t),
      })}
      confirmedNote={confirmed ? props.t('workflow_opponent_confirmed') : undefined}
      isOob={props.isOob}
    />
  );
}

export function OpponentPage(props: OpponentPageProps): JSX.Element {
  const title = props.title ?? props.t('opponent_title');

  const content = (
    <>
      <OpponentHead {...props}/>
      <StatusAnnouncement message={props.statusMessage} isOob={props.isPartial}/>
      <OpponentWorkflowInstructions session={props.session} t={props.t}/>
      <OpponentView {...props}/>
    </>
  );

  return pageLayout(props, content, title, props.globalError, opponentHeadingTitle(props));
}

/**
 * The opponent page's in-scope content (`#opponent-view`): the swap target for
 * every opponent mutation, rendered standalone so the partial root matches the
 * target and never nests.
 */
export function OpponentView(props: OpponentPageProps): JSX.Element {
  const team = opponentTeam(props.session);
  const teamName = storedTeamName(props.session, team);
  const inviteHref = `${props.baseUrl}/join/${props.session.id}/${team}?token=${
    team === 'home' ? props.session.homePlayerPassword : props.session.awayPlayerPassword
  }`;
  const inviteLabel = teamName === undefined
                      ? props.t('invite_link_own_label')
                      : props.t('invite_link_own_label_named', {teamName});
  // Confirmed locks the roster and the date toggles on the server, so none of their controls is offered.
  const changesOpen = canChangeDatesAndPlayers(props.session.status);

  return (
    // Confirmed: the Organizer page's column rhythm between the blocks (its grid gap).
    <div id="opponent-view" class={changesOpen ? undefined : 'edit-grid opponent-grid'}>
      <div class="side-block">
        <StatusChip status={props.session.status} t={props.t}/>
      </div>

      {/* Confirmed: the Organizer page's section heading size, so the date h1 leads the page as it does there. */}
      <section id="opponent-roster" class={changesOpen ? undefined : 'edit-section'}>
        <h2>{props.t('opponent_roster_heading')}</h2>
        <ul class="list" aria-label={props.t('opponent_roster_heading')}>
          {props.players.map((player) => (
            <li key={player.id}>
              <i aria-hidden="true">person</i>
              <div class="max">{player.name}</div>
              {changesOpen ? (
                <form
                  hx-post={withOpponentPassword(`/opponent/${props.session.id}/players`, props.opponentCaptainPassword)}
                  hx-target="#opponent-view"
                >
                  <input type="hidden" name="playerId" value={player.id}/>
                  <button
                    type="submit"
                    class="button small transparent"
                    aria-label={props.t('remove_player_aria_label', {name: player.name})}
                  >
                    {props.t('remove_player')}
                  </button>
                </form>
              ) : null}
            </li>
          ))}
        </ul>
        <div class="invite mt-4">
          <span>
            <a href={inviteHref}>{inviteLabel}</a>
            <button
              class="copy-btn"
              data-copy={inviteHref}
              data-copied-label={props.t('copied_to_clipboard')}
              aria-label={props.t('copy_to_clipboard')}
              type="button"
            >
              <i aria-hidden="true">content_copy</i>
            </button>
          </span>
        </div>
        {changesOpen ? (
          <AddPlayerForm
            action={withOpponentPassword(`/opponent/${props.session.id}/players`, props.opponentCaptainPassword)}
            target="#opponent-view"
            inputId="playerName"
            value={props.playerName}
            error={props.playerError}
            t={props.t}
          />
        ) : null}
      </section>

      {changesOpen ? (
        <section id="opponent-dates">
          <h2>{props.t('proposed_dates_management')}</h2>
          <div class="row wrap mt-2">
            {props.refreshCheckable && props.dates.length > 0 ? (
              <div class="refresh-check-tooltip">
                <button
                  type="button"
                  class="button border no-margin"
                  hx-post={withOpponentPassword(`/opponent/${props.session.id}/refresh-clashes`, props.opponentCaptainPassword)}
                  hx-target="#opponent-view"
                  aria-describedby="opponent-refresh-clash-tooltip"
                >
                  <i aria-hidden="true">refresh</i>
                  {props.t('clash_check_refresh')}
                </button>
                <span class="tooltip" role="tooltip" id="opponent-refresh-clash-tooltip">
                  {props.t('clash_check_refresh_tooltip')}
                </span>
              </div>
            ) : null}
          </div>
          {props.refreshError ? <p class="error mt-2" role="alert">{props.t('clash_check_refresh_failed')}</p> : null}
          {props.dates.length > 1 ? <SortControl sort={props.sort} t={props.t}
                                                 selectUrl={withOpponentPassword(`/opponent/${props.session.id}`, props.opponentCaptainPassword)}
                                                 target="#opponent-view"/> : null}
          {props.dates.length === 0
           ? <p class="muted mt-2">{props.t('proposed_dates_none')}</p>
           : <OpponentDateGroups {...props} rows={props.dates} sort={props.sort} changesOpen={changesOpen}/>}
        </section>
      ) : (
        // Confirmed: the Organizer page's history (no refresh, no sort, no toggles).
        <ConfirmedHistory id="opponent-dates" t={props.t} rows={props.dates}
                          confirmedId={props.session.confirmedProposedDateId}
                          renderRows={(rows) => <OpponentDateGroups {...props} rows={rows} sort="date" changesOpen={false}/>}/>
      )}
    </div>
  );
}

/** The dates grouped by week or availability band, one row each; toggles only while changes are open. */
function OpponentDateGroups(props: OpponentPageProps & { rows: OpponentDateItem[]; sort: DateSort; changesOpen: boolean }): JSX.Element {
  const rows = sortedRows(props.rows);
  const groups = props.sort === 'availability'
                 ? groupByAvailabilityBands(rows, props.availabilityBands, props.t)
                 : groupByWeek(rows, props.locale, props.t);
  return (
    <>
      {groups.map((group) => (
        <section key={group.key}>
          <RailGroupHeading group={group} t={props.t} matchFormat={props.session.matchFormat}/>
          {group.rows.map((date) => {
            const parts = dateParts(date.dateTimeRange.start, props.locale);
            const hasClashes = date.ownClashes !== undefined && date.ownClashes.length > 0;
            const isClean = date.ownClashes !== undefined && !hasClashes;
            const ariaLabel = hasClashes ? props.t('clash_row_label', {date: date.display}) : isClean
                                                                                              ? props.t('clash_row_clean_label', {date: date.display})
                                                                                              : undefined;
            return (
              <article key={date.id} class={`date-row${hasClashes ? ' clash-row' : ''}`}
                       role={ariaLabel ? 'group' : undefined} aria-label={ariaLabel}>
                <div class="date-cell">
                  <span class="date-day">{parts.day}</span>
                  <span class="date-num">{parts.date}</span>
                  <span class="date-time">{parts.time}</span>
                  <span class="date-year">{parts.year}</span>
                </div>
                <div class="date-main">
                  <OpponentDateChips date={date} t={props.t} locale={props.locale}/>
                  <TeamTally date={date} teamName={props.opponentTeamName} t={props.t}/>
                  {props.changesOpen ? (
                    <DateActions
                      session={props.session}
                      date={date}
                      t={props.t}
                      opponentCaptainPassword={props.opponentCaptainPassword}
                    />
                  ) : null}
                </div>
              </article>
            );
          })}
        </section>
      ))}
    </>
  );
}
