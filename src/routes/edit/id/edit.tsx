import type { JSX } from 'hono/jsx/jsx-runtime';
import type { ViewContext } from '../../../app';
import type { Postponement, Team } from '../../../lib/models';
import { canCreateProposedDates, matchUpLine } from '../../../lib/postponement';
import { HEADING_IN_CONTENT, pageLayout } from '../../layouts/main';
import { reducedStrengthPlayerRange } from '../../partials/sort-control';
import { StatusAnnouncement } from '../../partials/status-announcement';
import { OrganizerWorkflowInstructions } from '../../partials/workflow-instructions';
import { withOrganizerPassword } from './edit-auth';
import { inviteLinkLabels } from './invite-link-labels';
import {
  AddDateForm,
  type EditGridProps,
  GenerateForm,
  ProposedDatesRail,
  venueOptionElements,
} from './proposed-dates-section';
import { StatusChip } from './status-chip';
import { TeamSection } from './team-section';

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
            aria-label={props.t('copy_to_clipboard')}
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
  return (
    <header id="edit-head" class="edit-head" hx-swap-oob={props.isOob ? 'true' : undefined}>
      <h1>{matchUpLine(props.session.homeTeam ?? '', props.session.guestTeam ?? '')}</h1>
      <div class="edit-head-meta">
        {props.originalMatchDateTimeDisplay ? <span>{props.originalMatchDateTimeDisplay}</span> : null}
        <StatusChip status={props.status} t={props.t}/>
        {props.reopenCount > 0
         ? <span class="muted">{props.t('reopened_count', {count: String(props.reopenCount)})}</span>
         : null}
      </div>
    </header>
  );
}

export function EditGrid(props: EditPageProps): JSX.Element {
  const canCreateDates = canCreateProposedDates(props.status);
  const venueOptions = venueOptionElements(props.venues);
  const generateForm = (
    <GenerateForm
      primary={props.status === 'Draft'}
      sessionId={props.sessionId}
      t={props.t}
      locale={props.locale}
      venueOptions={venueOptions}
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

  // Draft has no Proposed Date yet, so the page has one job: propose dates.
  // Nothing that needs a date (sharing, players, votes, list actions) is rendered.
  if (props.status === 'Draft') {
    return (
      <div id="edit-grid" class="edit-grid">
        <section class="edit-section">
          <h2>{props.t('proposed_dates_generate_section')}</h2>
          {generateForm}
        </section>
        <section class="edit-section">
          <h2>{props.t('add_one_date')}</h2>
          <AddDateForm
            sessionId={props.sessionId}
            t={props.t}
            locale={props.locale}
            inputFormat={props.inputFormat}
            venueOptions={venueOptions}
            proposedDateTime={props.proposedDateTime}
            error={props.error}
            organizerPassword={props.organizerPassword}
          />
        </section>
      </div>
    );
  }

  return (
    <div id="edit-grid" class="edit-grid">
      {props.status === 'Confirmed' ? (
        <form hx-post={withOrganizerPassword(`/edit/${props.sessionId}/reopen`, props.organizerPassword)}
              hx-target="#edit-grid">
          <button type="submit" class="button border">{props.t('reopen')}</button>
        </form>
      ) : null}
      {canCreateDates ? (
        <div class="organizer-actions">
          <button
            type="button"
            class="button border"
            data-open-dialog="organizer-actions-dialog"
            aria-haspopup="dialog"
            aria-controls="organizer-actions-dialog"
          >
            {props.t('organizer_actions')}
          </button>
        </div>
      ) : null}
      <section class="edit-section">
        <h2 id="sharing-links-heading" tabindex={-1}>{props.t('sharing_links')}</h2>
        <InviteLinks baseUrl={props.baseUrl} session={props.session} t={props.t}/>
        <p class="muted">{props.t('organizer_join_note')}</p>
      </section>
      <ProposedDatesRail {...props} />
      {canCreateDates ? (
        <details class="edit-section side-details" open>
          <summary id="proposed-dates-generator-summary"><h2>{props.t('proposed_dates_generate_section')}</h2></summary>
          {generateForm}
        </details>
      ) : null}
      <details class="edit-section side-details" open>
        <summary><h2>{props.t('players')}</h2></summary>
        <TeamSection
          sessionId={props.sessionId}
          players={props.session.players}
          organizerPlayers={props.organizerPlayers}
          ownTeamResults={props.ownTeamResults}
          t={props.t}
          playerName={props.playerName}
          teamId={props.teamId}
          error={props.playerError}
          organizerPassword={props.organizerPassword}
        />
      </details>
      {canCreateDates ? (
        <dialog
          id="organizer-actions-dialog"
          class="organizer-actions-dialog padding small-round surface"
          aria-labelledby="organizer-actions-dialog-title"
        >
          <h2 id="organizer-actions-dialog-title">{props.t('organizer_actions')}</h2>
          <a class="button border" href="#proposedDateTime" data-organizer-action>
            {props.t('add_proposed_date')}
          </a>
          <a class="button border" href="#proposed-dates-generator-summary" data-organizer-action>
            {props.t('proposed_dates_generate_section')}
          </a>
          <a class="button border" href="#sharing-links-heading" data-organizer-action>
            {props.t('sharing_links')}
          </a>
          <div class="row mt-4">
            <button type="button" class="button border" data-dismiss-dialog>{props.t('cancel')}</button>
          </div>
        </dialog>
      ) : null}
    </div>
  );
}

export function EditPage(props: EditPageProps): JSX.Element {
  const title = props.title ?? props.t('app_title');

  const content = (
    <div class="edit-redesign">
      <EditHead {...props}/>
      {/* Initial render only: a partial's request URL is not the page to bookmark. */}
      {!props.isPartial ? (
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
        confirmed={props.session.status === 'Confirmed'}
        tip={props.t('workflow_sort_tip', {
          playerRange: reducedStrengthPlayerRange(props.session.matchFormat, props.t),
        })}
      />

      <EditGrid {...props} />
    </div>
  );

  return pageLayout(props, content, title, props.globalError, HEADING_IN_CONTENT);
}
