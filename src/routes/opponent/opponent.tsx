import type { JSX } from 'hono/jsx/jsx-runtime';
import type { ViewContext } from '../../app';
import type { Clash } from '../../lib/clashes';
import type { Player, Postponement, Team } from '../../lib/models';
import {
  canChangeDatesAndPlayers,
  confirmedDate,
  joinPageUrl,
  opponentTeam,
  type OwnTeamDateResults,
  storedTeamName,
} from '../../lib/postponement';
import type { AppLocale, TranslateFn } from '../../locales';
import {
  ClashCheckCleanChip,
  ClashChip,
  dateParts,
  datePartsLine,
  ExportCalendarLink,
} from '../edit/id/proposed-dates-section';
import { StatusChip } from '../edit/id/status-chip';
import { HEADING_IN_CONTENT, pageLayout } from '../layouts/main';
import { AddPlayerForm } from '../partials/add-player-form';
import { CheckNoticeAlert, type FailedRecheckNotice } from '../partials/check-notice';
import { ConfirmedHistory } from '../partials/confirmed-history';
import { HeadMeta, HeadTitle, HeadVenue, HeadVotes } from '../partials/match-head';
import { type SharingLink, SharingLinks } from '../partials/sharing-links';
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
    end: string;
  };
  /**
   * The opponent side's own clash lines only: undefined when never checked
   * (the date renders no clash UI at all), empty when checked clean.
   */
  ownClashes?: Clash[] | undefined;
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
  /** The opponent team's votes on the confirmed date by name, for the confirmed head; undefined outside Confirmed. */
  confirmedDateVotes: OwnTeamDateResults | undefined;
  /** List ordering; `date` is week-grouped, `availability` renders the domain bands. */
  sort: DateSort;
  /** The opponent team's ranked availability bands, in the domain's order (ADR-0027). */
  availabilityBands: AvailabilityBand[];
  /**
   * Whether the opponent side carries a click-tt team identity, i.e. the
   * re-check button can run. Without an identity the page offers no check.
   */
  refreshCheckable: boolean;
  /** The own side's Check Time as shown in the re-check tooltip; absent when never fetched. */
  lastChecked: string | undefined;
}

export interface OpponentPageProps extends ViewContext, OpponentViewData {
  title?: string;
  session: Postponement;
  /** Draft only: no date can be proposed any more, so the Status has no next step. */
  planningWindowEnded: boolean;
  opponentCaptainPassword?: string;
  playerName?: string;
  playerError?: string | undefined;
  statusMessage?: string;
  /** Shown once, in the response to a re-check that failed. */
  checkNotice?: FailedRecheckNotice | undefined;
  globalError?: string | undefined;
}

/**
 * The opponent page's per-date chip row: the opponent side's own Clash chips
 * (the Organizer page's, naming that side), or the clean chip when that side is checked and clean. A date with no clash
 * data renders no clash UI at all — deliberately no venue, accepted/opponent-votable,
 * not-checked, or occupancy chips, and never the organizer side's lines.
 */
function OpponentDateChips(props: {
  date: OpponentDateItem;
  team: Team;
  t: TranslateFn;
  locale: AppLocale;
}): JSX.Element | null {
  const { date, team, t, locale } = props;
  if (date.ownClashes === undefined) {
    return null;
  }
  if (date.ownClashes.length === 0) {
    return (
      <div class="date-chips">
        <ClashCheckCleanChip t={t} />
      </div>
    );
  }
  return (
    <div class="date-chips">
      {date.ownClashes.map((clash) => (
        <ClashChip
          key={`${clash.start}-${clash.opponent}`}
          team={team}
          clash={clash}
          t={t}
          locale={locale}
        />
      ))}
    </div>
  );
}

/** The opponent team's tally for one date: available (yes + if necessary), then yes/if necessary/no. */
function TeamTally(props: {
  date: OpponentDateItem;
  teamName: string;
  t: TranslateFn;
}): JSX.Element {
  const { date } = props;
  return (
    <span class="team-tally">
      {props.t('opponent_team_votes', { team: props.teamName })}: {date.yes + date.ifNecessary} (
      {date.yes}/{date.ifNecessary}/{date.no})
    </span>
  );
}

function DateActions(props: {
  session: Postponement;
  date: OpponentDateItem;
  t: TranslateFn;
  opponentCaptainPassword?: string | undefined;
}): JSX.Element {
  const { session, date, t, opponentCaptainPassword } = props;
  return (
    <div class="date-actions">
      <label
        class="action action--votable action--opponent-votable"
        title={t('opponent_votable_toggle')}
      >
        <input
          type="checkbox"
          id={`opponent-votable-${date.id}`}
          hx-post={withOpponentPassword(
            `/opponent/${session.id}/votable?proposedDateId=${date.id}&opponentVotable=${!date.opponentVotable}`,
            opponentCaptainPassword,
          )}
          hx-target="#opponent-view"
          checked={date.opponentVotable}
          aria-label={t('opponent_votable_toggle_aria', { date: date.display })}
        />
        {t('opponent_votable')}
      </label>
      <label class="action action--votable action--accepted" title={t('opponent_accepted_toggle')}>
        <input
          type="checkbox"
          id={`opponent-accepted-${date.id}`}
          hx-post={withOpponentPassword(
            `/opponent/${session.id}/accepted?proposedDateId=${date.id}&accepted=${!date.accepted}`,
            opponentCaptainPassword,
          )}
          hx-target="#opponent-view"
          checked={date.accepted}
          aria-label={t('opponent_accepted_toggle_aria', { date: date.display })}
        />
        {t('opponent_accepted')}
      </label>
    </div>
  );
}

/**
 * The header's title: the opponent team name, or an empty slot in Confirmed,
 * where the confirmed date is the h1 in `#opponent-view`. Partials re-send it
 * out of band, so a status change by the Organizer never leaves a stale head.
 */
export function opponentHeadingTitle(
  props: Pick<OpponentPageProps, 'session' | 'opponentTeamName'>,
): string | typeof HEADING_IN_CONTENT {
  return confirmedDate(props.session) ? HEADING_IN_CONTENT : props.opponentTeamName;
}

/**
 * Confirmed leads with the result, with the Organizer page's head: the confirmed
 * date is the h1, then the match-up, the venue, the team's votes by name and
 * the meta line with the status. Outside `#opponent-view`, so partials re-send
 * it out of band; otherwise an empty slot with the same id.
 */
export function OpponentHead(
  props: Pick<
    OpponentPageProps,
    'session' | 'locale' | 't' | 'opponentTeamName' | 'confirmedDateVotes'
  > & {
    isOob?: boolean;
  },
): JSX.Element {
  const { session, t } = props;
  const date = confirmedDate(session);
  const oob = props.isOob ? 'true' : undefined;
  return date ? (
    <header id="opponent-head" class="edit-head opponent-head" hx-swap-oob={oob}>
      <HeadTitle
        session={session}
        confirmedStart={date.dateTimeRange.start}
        locale={props.locale}
      />
      <HeadVenue venueNumber={date.venueNumber} venues={session.venues} />
      <HeadVotes
        result={props.confirmedDateVotes}
        label={t('opponent_team_votes', { team: props.opponentTeamName })}
        t={t}
      />
      <HeadMeta
        originalDisplay={
          session.originalMatchDateTime
            ? datePartsLine(session.originalMatchDateTime, props.locale)
            : undefined
        }
        confirmed
        statusChip={{
          role: 'opponent',
          status: session.status,
          planningWindowEnded: false,
          dateOffered: date.votable,
        }}
        reopenCount={session.reopenCount}
        t={t}
      />
    </header>
  ) : (
    <span id="opponent-head" hidden hx-swap-oob={oob} />
  );
}

/**
 * The Opponent Captain's "How it works": open with the steps while voting,
 * closed on the confirmed note once Confirmed. Partials re-send it out of band
 * (ui.js re-applies a stored open/closed choice), so a confirm by the Organizer
 * in another tab never leaves the Voting steps listed.
 */
export function OpponentWorkflowInstructions(props: {
  session: Postponement;
  t: TranslateFn;
  isOob?: boolean;
}): JSX.Element {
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
    // The Organizer page's surface (condensed tabular date numerals, body size), in every status.
    <div class="organizer-page">
      <OpponentHead {...props} />
      <StatusAnnouncement message={props.statusMessage} isOob={props.isPartial} />
      <OpponentWorkflowInstructions session={props.session} t={props.t} />
      <OpponentView {...props} />
    </div>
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
  const invite: SharingLink = {
    href: joinPageUrl(props.baseUrl, props.session, team),
    label:
      teamName === undefined
        ? props.t('invite_link_own_label')
        : props.t('invite_link_own_label_named', { teamName }),
  };
  // Confirmed locks the roster and the date toggles on the server, so none of their controls is offered.
  const changesOpen = canChangeDatesAndPlayers(props.session.status);
  const confirmed = confirmedDate(props.session);

  return (
    // The Organizer page's column rhythm between the blocks (its grid gap).
    <div id="opponent-view" class="edit-grid opponent-grid">
      {/* The confirmed head carries the status in its meta line. */}
      {confirmed ? null : (
        <div class="side-block">
          <StatusChip
            role="opponent"
            status={props.session.status}
            planningWindowEnded={props.planningWindowEnded}
            dateOffered={props.dates.length > 0}
            t={props.t}
          />
        </div>
      )}

      {changesOpen ? (
        <Roster {...props} invite={invite} />
      ) : (
        <>
          {/* The result's one action, as on the Organizer page: offered while the file would hold the confirmed date. */}
          {confirmed?.votable ? (
            <div class="row wrap confirmed-actions">
              <ExportCalendarLink
                href={withOpponentPassword(
                  `${props.baseUrl}/opponent/${props.session.id}/calendar.ics`,
                  props.opponentCaptainPassword,
                )}
                t={props.t}
                primary
              />
            </div>
          ) : null}
          {/* The confirmed head names the team's votes; what the roster section still had to offer is its link. */}
          <section class="edit-section">
            <h2>{props.t('sharing_links')}</h2>
            <SharingLinks links={[invite]} t={props.t} />
          </section>
        </>
      )}

      {changesOpen ? (
        <section id="opponent-dates" class="edit-section dates-list">
          <h2>{props.t('proposed_dates_management')}</h2>
          <div class="row wrap mt-2">
            {props.refreshCheckable && props.dates.length > 0 ? (
              <div class="refresh-check-tooltip">
                <button
                  type="button"
                  class="button border no-margin"
                  hx-post={withOpponentPassword(
                    `/opponent/${props.session.id}/refresh-clashes`,
                    props.opponentCaptainPassword,
                  )}
                  hx-target="#opponent-view"
                  id="opponent-refresh-clashes"
                  aria-describedby="opponent-refresh-clash-tooltip"
                >
                  <i aria-hidden="true">refresh</i>
                  {props.t('clash_check_refresh')}
                </button>
                <span class="tooltip" role="tooltip" id="opponent-refresh-clash-tooltip">
                  {props.t('clash_check_refresh_own_tooltip')}
                  {props.lastChecked === undefined
                    ? null
                    : ` ${props.t('clash_check_last_checked', { time: props.lastChecked })}`}
                </span>
              </div>
            ) : null}
          </div>
          <CheckNoticeAlert notice={props.checkNotice} t={props.t} />
          {props.dates.length > 1 ? (
            <SortControl
              sort={props.sort}
              t={props.t}
              selectUrl={withOpponentPassword(
                `/opponent/${props.session.id}`,
                props.opponentCaptainPassword,
              )}
              target="#opponent-view"
            />
          ) : null}
          {props.dates.length === 0 ? (
            <p class="muted mt-2">{props.t('proposed_dates_none')}</p>
          ) : (
            <OpponentDateGroups
              {...props}
              rows={props.dates}
              sort={props.sort}
              changesOpen={changesOpen}
            />
          )}
        </section>
      ) : (
        // Confirmed: the Organizer page's history (no refresh, no sort, no toggles).
        <ConfirmedHistory
          id="opponent-dates"
          t={props.t}
          rows={props.dates}
          confirmedId={props.session.confirmedProposedDateId}
          renderRows={(rows) => (
            <OpponentDateGroups {...props} rows={rows} sort="date" changesOpen={false} />
          )}
        />
      )}
    </div>
  );
}

/** Voting: the Opponent Captain's roster with its add and remove controls, and the team's invite link. */
function Roster(
  props: OpponentPageProps & {
    invite: SharingLink;
  },
): JSX.Element {
  const playersUrl = withOpponentPassword(
    `/opponent/${props.session.id}/players`,
    props.opponentCaptainPassword,
  );
  return (
    <section id="opponent-roster" class="edit-section">
      <h2>{props.t('opponent_roster_heading')}</h2>
      <ul class="list" aria-label={props.t('opponent_roster_heading')}>
        {props.players.map((player) => (
          <li key={player.id}>
            <i aria-hidden="true">person</i>
            <div class="max">{player.name}</div>
            <form hx-post={playersUrl} hx-target="#opponent-view">
              <input type="hidden" name="playerId" value={player.id} />
              <button
                type="submit"
                class="button small transparent"
                aria-label={props.t('remove_player_aria_label', { name: player.name })}
              >
                {props.t('remove_player')}
              </button>
            </form>
          </li>
        ))}
      </ul>
      <div class="invite mt-4">
        <span>
          <a href={props.invite.href}>{props.invite.label}</a>
          <button
            class="copy-btn"
            data-copy={props.invite.href}
            data-copied-label={props.t('copied_to_clipboard')}
            aria-label={props.t('copy_to_clipboard')}
            type="button"
          >
            <i aria-hidden="true">content_copy</i>
          </button>
        </span>
      </div>
      <AddPlayerForm
        action={playersUrl}
        target="#opponent-view"
        inputId="playerName"
        value={props.playerName}
        error={props.playerError}
        t={props.t}
      />
    </section>
  );
}

/** The dates grouped by week or availability band, one row each; toggles only while changes are open. */
function OpponentDateGroups(
  props: OpponentPageProps & {
    rows: OpponentDateItem[];
    sort: DateSort;
    changesOpen: boolean;
  },
): JSX.Element {
  const rows = sortedRows(props.rows);
  const groups =
    props.sort === 'availability'
      ? groupByAvailabilityBands(rows, props.availabilityBands, props.t)
      : groupByWeek(rows, props.locale, props.t);
  return (
    <>
      {groups.map((group) => (
        <section key={group.key}>
          <RailGroupHeading group={group} t={props.t} matchFormat={props.session.matchFormat} />
          {group.rows.map((date) => {
            const parts = dateParts(date.dateTimeRange.start, props.locale);
            const hasClashes = date.ownClashes !== undefined && date.ownClashes.length > 0;
            const isClean = date.ownClashes !== undefined && !hasClashes;
            const ariaLabel = hasClashes
              ? props.t('clash_row_label', { date: date.display })
              : isClean
                ? props.t('clash_row_clean_label', { date: date.display })
                : undefined;
            return (
              <article
                key={date.id}
                class={`date-row${hasClashes ? ' clash-row' : ''}`}
                role={ariaLabel ? 'group' : undefined}
                aria-label={ariaLabel}
              >
                <div class="date-cell">
                  <span class="date-day">{parts.day}</span>
                  <span class="date-num">{parts.date}</span>
                  <span class="date-time">{parts.time}</span>
                  <span class="date-year">{parts.year}</span>
                </div>
                <div class="date-main">
                  <OpponentDateChips
                    date={date}
                    team={opponentTeam(props.session)}
                    t={props.t}
                    locale={props.locale}
                  />
                  <TeamTally date={date} teamName={props.opponentTeamName} t={props.t} />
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
