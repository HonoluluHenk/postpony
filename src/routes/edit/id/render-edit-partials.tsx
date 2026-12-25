import type { Temporal } from '@js-temporal/polyfill';
import type { App, ViewContext } from '../../../app';
import { canCheckVenueOccupancy } from '../../../lib/schedule-check';
import { oldestCheckTime } from '../../../lib/clashes';
import { swissWallClockIso } from '../../../lib/clock';
import { generatorMemoryKey } from '../../../lib/generator-memory';
import { planningWindowOf } from '../../../lib/league-rules';
import type { CheckTimes, Postponement } from '../../../lib/models';
import { PostponementRules, sortedProposedDates } from '../../../lib/postponement';
import {
  formatIsoToDateOnlyLocaleTokens,
  formatIsoToLocaleTokens,
  formatProposedDateDisplay,
  isoHasTime,
} from '../../../lib/temporal-utils';
import type { AppLocale } from '../../../locales';
import { captainPassword } from '../../captain/open-as-captain';
import type { CaptainRole } from '../../captain/run-captain-command';
import { ErrorContainer } from '../../partials/error-container';
import { HxPartial } from '../../partials/hx-partial';
import { currentSortParam, type DateSort } from '../../partials/sort-control';
import { StatusAnnouncementPartial } from '../../partials/status-announcement';
import { OrganizerWorkflowInstructions } from '../../partials/workflow-instructions';
import { EditGrid, EditHead, EditPage, type EditPageProps } from './edit';
import { datePartsLine, type EditGridProps, type EditPartialsData } from './proposed-dates-section';
import { buildTeamVotesView } from './team-votes-view';

/**
 * Locale-token defaults for the generator's From/To fields: the Planning
 * Window's first and last day. Shared by the edit page GET and every partial
 * re-render of the generator. Once the window has ended To is not after From,
 * but then the generator is not rendered.
 */
function defaultGeneratorDateRange(
  locale: AppLocale,
  session: Postponement,
  today: Temporal.PlainDate,
): {
  fromDate: string;
  toDate: string;
} {
  const window = planningWindowOf(session, today);
  return {
    fromDate: formatIsoToDateOnlyLocaleTokens(window.first.day.toString(), locale),
    toDate: formatIsoToDateOnlyLocaleTokens(window.last.day.toString(), locale),
  };
}

/**
 * The add forms' start values: the single date at the original match time and
 * the generator range, as in the initial render. An original match without a
 * time (click-tt has none yet) leaves the single date empty, so its
 * placeholder shows the input format and no made-up midnight is offered.
 */
export function addFormDefaults(
  session: Postponement,
  locale: AppLocale,
  today: Temporal.PlainDate,
): Pick<EditPageProps, 'proposedDateTime' | 'fromDate' | 'toDate'> {
  return {
    proposedDateTime:
      session.originalMatchDateTime !== undefined && isoHasTime(session.originalMatchDateTime)
        ? formatIsoToLocaleTokens(session.originalMatchDateTime, locale)
        : '',
    ...defaultGeneratorDateRange(locale, session, today),
  };
}

/**
 * The oldest Check Time in the page's date format. With one team's schedule never
 * fetched there is none: the other team's time would claim a check that did not happen.
 */
function lastCheckedDisplay(checkTimes: CheckTimes, locale: AppLocale): string | undefined {
  if (checkTimes.home === undefined || checkTimes.away === undefined) {
    return undefined;
  }
  const oldest = oldestCheckTime(checkTimes);
  return oldest === undefined ? undefined : datePartsLine(swissWallClockIso(oldest), locale);
}

/**
 * Shared shape for the edit page and the HTMX partials: the session-derived display
 * fields, the proposed-date list items (with the votable flag and ISO range) and
 * both teams' per-player votes. Used by edit-id-get and every post handler that
 * re-renders the page.
 */
export function buildEditPartialsData(
  session: Postponement,
  locale: AppLocale,
  today: Temporal.PlainDate,
  sort: DateSort = 'date',
): EditPartialsData {
  const rules = new PostponementRules();
  const dates = sortedProposedDates(session.proposedDates);
  const planningWindow = planningWindowOf(session, today);

  const proposedDates: EditPartialsData['proposedDates'] = dates.map((pd) => {
    const counts = rules.tallyFor(session, pd);
    return {
      id: pd.id,
      dateTimeRange: pd.dateTimeRange,
      display: formatProposedDateDisplay(pd.dateTimeRange.start, locale),
      votable: pd.votable,
      opponentVotable: pd.opponentVotable,
      accepted: pd.accepted,
      yes: counts.yes,
      no: counts.no,
      ifNecessary: counts.ifNecessary,
      clashes: pd.clashes,
      venueNumber: pd.venueNumber,
      venueOccupancyLimit: pd.venueOccupancyLimit,
      venueOccupancy: pd.venueOccupancy,
    };
  });

  return {
    sessionId: session.id,
    matchFormat: session.matchFormat,
    status: session.status,
    reopenCount: session.reopenCount,
    organizerTeam: session.organizerTeam,
    homeTeam: session.homeTeam,
    guestTeam: session.guestTeam,
    confirmedProposedDateId: session.confirmedProposedDateId,
    originalMatchDateTimeDisplay: session.originalMatchDateTime
      ? datePartsLine(session.originalMatchDateTime, locale)
      : '',
    sort,
    availabilityBands: rules
      .availabilityRanking(session, session.organizerTeam)
      .map((group) => ({ kind: group.kind, ids: group.dates.map((date) => date.id) })),
    proposedDates,
    clashCheckable:
      session.homeTeamIdentity !== undefined && session.guestTeamIdentity !== undefined,
    venueOccupancyCheckable: canCheckVenueOccupancy(session),
    lastChecked: lastCheckedDisplay(session.checkTimes, locale),
    venues: session.venues,
    generatorMemoryKey: generatorMemoryKey(session),
    planningWindowEnded: planningWindow.ended,
    planningWindowLast: planningWindow.last,
    planningWindowFirstDay: planningWindow.first.day.toString(),
    ...buildTeamVotesView(session, locale),
  };
}

/**
 * What a mutation may override when re-rendering the edit grid: every
 * `EditGridProps` field that is neither view context nor data-builder output,
 * plus the page-level `globalError`. Derived by exclusion, so a new form/error
 * field is declared once on `EditGridProps` and lands here automatically.
 */
type EditPartialExtras = Pick<
  EditGridProps,
  Exclude<keyof EditGridProps, keyof ViewContext | keyof EditPartialsData>
>
  & Pick<EditPageProps, 'globalError'> & {
    /** Status-changing mutations re-send the page head and workflow instructions. */
    statusChanged?: boolean;
    /** The first date was shown or the last one hidden: the head's next steps change. */
    dateOfferedChanged?: boolean;
  };

/** What a change can add to the Organizer's page; the message and the changed flags come from the role. */
export type OrganizerExtras = Omit<
  EditPartialExtras,
  'statusMessage' | 'statusChanged' | 'dateOfferedChanged'
>;

/** The Organizer: the organizerCaptain password, which gives full edit access. */
export const organizerCaptain: CaptainRole<OrganizerExtras> = {
  passwordParam: 'organizerPassword',
  passwordHash: (session) => session.organizerCaptainPasswordHash,
  wrongPassword: 'invalid_organizer_password',
  confirmedLock: 'confirmed_changes_closed',
  render: (app, { loaded, saved, message, extras }) =>
    renderEditPartials(app, saved, {
      ...extras,
      statusMessage: message,
      // Only status changes alter the workflow instructions;
      // shipping the instructions on every swap would pop a collapsed block open again.
      statusChanged: loaded.status !== saved.status,
      dateOfferedChanged: offersDate(loaded) !== offersDate(saved),
    }),
};

function offersDate(session: Postponement): boolean {
  return new PostponementRules().votableDates(session).length > 0;
}

/**
 * The `#edit-grid` swap target as a standalone HTMX fragment, plus the
 * error container and status announcement as partials, the page head when the
 * Status or its next steps change, and on a status change the workflow
 * instructions. The partials' targets live outside the grid, so replacing the
 * grid never destroys them.
 */
export function renderEditGridPartial(
  app: App,
  props: EditPageProps & Pick<EditPartialExtras, 'statusChanged' | 'dateOfferedChanged'>,
): string {
  return app.render(
    <>
      <HxPartial target="error-container">
        <ErrorContainer globalError={props.globalError} />
      </HxPartial>
      <StatusAnnouncementPartial message={props.statusMessage} />
      {props.statusChanged === true || props.dateOfferedChanged === true ? (
        <HxPartial target="edit-head">
          <EditHead {...props} />
        </HxPartial>
      ) : null}
      {props.statusChanged ? (
        <HxPartial target="organizer-workflow">
          <OrganizerWorkflowInstructions
            t={props.t}
            status={props.session.status}
            planningWindowEnded={props.planningWindowEnded}
          />
        </HxPartial>
      ) : null}
      <EditGrid {...props} />
    </>,
  );
}

/**
 * Renders a mutation result: the full page for a plain request, the
 * `#edit-grid` fragment for an HTMX one so the swap target matches the
 * response root.
 */
export function renderEditPartials(
  app: App,
  session: Postponement,
  extra: EditPartialExtras = {},
): string {
  const data = buildEditPartialsData(
    session,
    app.locale,
    app.clock().today(),
    currentSortParam(app),
  );
  const props: EditPageProps = {
    ...app.view,
    ...data,
    ...extra,
    session,
    title: app.t('edit_postponement_title', { name: session.name }),
    organizerPassword: captainPassword(app, organizerCaptain),
    currentUrl: app.currentUrl(),
  };
  if (!app.isPartial) {
    return app.render(<EditPage {...props} />);
  }
  return renderEditGridPartial(app, props);
}
