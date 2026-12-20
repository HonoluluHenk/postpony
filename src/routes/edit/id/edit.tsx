import type { JSX } from 'hono/jsx/jsx-runtime';
import type { ViewContext } from '../../../app';
import type { Postponement, Team } from '../../../lib/models';
import { matchUpLine } from '../../../lib/postponement';
import { HEADING_IN_CONTENT, pageLayout } from '../../layouts/main';
import { controlNameWithDate } from '../../partials/control-with-date';
import { StatusAnnouncement } from '../../partials/status-announcement';
import { OrganizerWorkflowInstructions } from '../../partials/workflow-instructions';
import { withOrganizerPassword } from './edit-auth';
import { inviteLinkLabels } from './invite-link-labels';
import {
  confirmedRow,
  datePartsLine,
  EditAddDateForm,
  EditGenerateForm,
  PlanningWindowEndedNote,
  type EditGridProps,
  ExportCalendarLink,
  ProposedDates,
  VoteDots,
} from './proposed-dates-section';
import { StatusChip } from './status-chip';
import { TeamSection } from './team-section';
import { VotesByPlayer } from './votes-by-player';

export interface EditPageProps extends ViewContext, EditGridProps {
  title?: string;
  session: Postponement;
  /** The URL the organizer should bookmark to get back to this page. */
  currentUrl?: string;
  globalError?: string;
}

interface InviteLinksProps {
  baseUrl: string;
  session: Postponement;
  t: ViewContext['t'];
}

function InviteLinks(props: InviteLinksProps): JSX.Element {
  const {session, baseUrl, t} = props;
  const labels = inviteLinkLabels(session, t);

  const joinLink = (side: Team): string =>
    `${baseUrl}/join/${session.id}/${side}?token=${side === 'home'
                                                   ? session.homePlayerPassword
                                                   : session.awayPlayerPassword}`;

  const links: {
    href: string;
    label: string
  }[] = [
    {href: joinLink(session.organizerTeam), label: labels.own},
    {
      href: `${baseUrl}/opponent/${session.id}?opponentCaptainPassword=${session.opponentCaptainPassword}`,
      label: labels.opponentCaptain,
    },
  ];

  return (
    // Not boosted: the target pages have their own head, which a boosted swap of <main> would not bring along.
    <div class="invite" hx-boost="false">
      {links.map((link) => (
        <span key={link.href}>
          <a href={link.href}>{link.label}</a>
          <button
            class="copy-btn"
            data-copy={link.href}
            data-copied-label={props.t('copied_to_clipboard')}
            aria-label={controlNameWithDate(t, 'copy_to_clipboard', link.label)}
            type="button"
          >
            <i aria-hidden="true">content_copy</i>
          </button>
        </span>
      ))}
    </div>
  );
}

/**
 * The page head: the match-up as the page's only `h1`, the original match date
 * and the status beneath it. Outside `#edit-grid`, so status-changing swaps
 * re-render it out of band (`statusChanged`).
 */
export function EditHead(props: EditPageProps & { isOob?: boolean }): JSX.Element {
  const matchUp = matchUpLine(props.session.homeTeam ?? '', props.session.guestTeam ?? '');
  // Confirmed leads with the result: the confirmed date is the h1, the match-up the line beneath.
  const confirmedDate = confirmedRow(props);
  return (
    <header id="edit-head" class="edit-head" hx-swap-oob={props.isOob ? 'true' : undefined}>
      {confirmedDate ? (
        <>
          <h1>{datePartsLine(confirmedDate.dateTimeRange.start, props.locale)}</h1>
          <p class="edit-head-matchup">{matchUp}</p>
          <VoteDots row={confirmedDate} ownTeamResults={props.ownTeamResults} t={props.t}/>
        </>
      ) : <h1>{matchUp}</h1>}
      <div class="edit-head-meta">
        {/* Two dates in one format: in Confirmed the original one needs its label. */}
        {props.originalMatchDateTimeDisplay ? (
          <span>{confirmedDate
                 ? props.t('originally', {date: props.originalMatchDateTimeDisplay})
                 : props.originalMatchDateTimeDisplay}</span>
        ) : null}
        <StatusChip status={props.status} t={props.t}/>
        {props.reopenCount > 0
         ? <span class="muted">{props.t('reopened_count', {count: String(props.reopenCount)})}</span>
         : null}
      </div>
    </header>
  );
}

export function EditGrid(props: EditPageProps): JSX.Element {
  // Draft has no Proposed Date yet, so the page has one job: propose dates.
  // Nothing that needs a date (sharing, players, votes, list actions) is rendered.
  if (props.status === 'Draft') {
    if (props.planningWindowEnded) {
      return (
        // The forms a stale tab used are gone: focus falls back to the h1.
        <div id="edit-grid" class="edit-grid" data-focus-heading="#edit-head h1">
          <PlanningWindowEndedNote t={props.t} locale={props.locale} lastDay={props.planningWindowLastDay}/>
        </div>
      );
    }
    return (
      <div id="edit-grid" class="edit-grid">
        <section class="edit-section">
          <h2>{props.t('proposed_dates_generate_section')}</h2>
          <EditGenerateForm {...props}/>
        </section>
        <section class="edit-section">
          <h2>{props.t('add_one_date')}</h2>
          <EditAddDateForm {...props}/>
        </section>
      </div>
    );
  }

  const confirmed = props.status === 'Confirmed';
  return (
    <div id="edit-grid" class="edit-grid" data-focus-heading={confirmed ? '#edit-head h1' : '#proposed-dates-management h2'}>
      {confirmed ? (
        // The result's actions: put it in the calendar (the one filled button), or go back to Voting.
        <div class="row wrap confirmed-actions">
          {confirmedRow(props)?.votable ? <ExportCalendarLink {...props} primary/> : null}
          <form hx-post={withOrganizerPassword(`/edit/${props.sessionId}/reopen`, props.organizerPassword)}
                hx-target="#edit-grid">
            <button type="submit" class="button border">{props.t('reopen')}</button>
          </form>
        </div>
      ) : null}
      {props.confirmClashWarning ? (
        <p class="confirm-clash-warning">
          <i aria-hidden="true">warning</i>
          {props.t('clash_check_confirm_warning')}
        </p>
      ) : null}
      <section class="edit-section">
        <h2>{props.t('sharing_links')}</h2>
        <InviteLinks baseUrl={props.baseUrl} session={props.session} t={props.t}/>
      </section>
      <ProposedDates {...props} />
      <VotesByPlayer {...props}/>
      {/* Confirmed: "Votes by player" already names everyone, and players can no longer be added. */}
      {confirmed ? null : (
        <details id="players" class="edit-section" open={props.playersOpen === true}>
          <summary><h2>{props.t('players')}</h2></summary>
          <TeamSection
            sessionId={props.sessionId}
            players={props.session.players}
            organizerTeam={props.organizerTeam}
            homeTeam={props.homeTeam}
            guestTeam={props.guestTeam}
            t={props.t}
            playerName={props.playerName}
            teamId={props.teamId}
            error={props.playerError}
            organizerPassword={props.organizerPassword}
          />
        </details>
      )}
    </div>
  );
}

export function EditPage(props: EditPageProps): JSX.Element {
  const title = props.title ?? props.t('app_title');

  const content = (
    <div class="organizer-page">
      <EditHead {...props}/>
      {/* Initial render only: a partial's request URL is not the page to bookmark.
          An ended Draft has nothing left to come back for. */}
      {!props.isPartial && !(props.status === 'Draft' && props.planningWindowEnded) ? (
        <p class="bookmark-line">
          {props.t('bookmark_edit_hint')}
          <button
            class="copy-btn"
            data-copy={props.currentUrl ?? props.baseUrl}
            data-copied-label={props.t('copied_to_clipboard')}
            aria-label={props.t('copy_edit_url')}
            type="button"
          >
            <i aria-hidden="true">content_copy</i>
          </button>
        </p>
      ) : null}

      <StatusAnnouncement message={props.statusMessage} isOob={props.isPartial}/>

      <OrganizerWorkflowInstructions
        t={props.t}
        status={props.session.status}
        planningWindowEnded={props.planningWindowEnded}
      />

      <EditGrid {...props} />
    </div>
  );

  return pageLayout(props, content, title, props.globalError, HEADING_IN_CONTENT);
}
