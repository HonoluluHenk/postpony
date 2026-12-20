import type { App, ViewContext } from '../../../app';
import { generatorMemoryKey } from '../../../lib/generator-memory';
import type { Postponement } from '../../../lib/models';
import { PostponementRules, sortedProposedDates, type VoteTally } from '../../../lib/postponement';
import { Temporal } from '@js-temporal/polyfill';
import { MAX_FORWARD_WEEKS_FROM_ORIGINAL } from '../../../lib/proposed-dates-generator';
import {
  formatIsoToDateOnlyLocaleTokens,
  formatIsoToLocaleTokens,
  formatProposedDateDisplay,
  formatProposedDateDisplayShort,
  nowPlainDateTimeIso,
} from '../../../lib/temporal-utils';
import type { AppLocale } from '../../../locales';
import { ErrorContainer } from '../../partials/error-container';
import { currentSortParam, type DateSort } from '../../partials/sort-control';
import { StatusAnnouncement } from '../../partials/status-announcement';
import { OrganizerWorkflowInstructions } from '../../partials/workflow-instructions';
import { EditGrid, EditHead, EditPage, type EditPageProps } from './edit';
import { organizerPasswordFromRequest } from './edit-auth';
import { buildOwnTeamView } from './own-team-view';
import { datePartsLine, type EditGridProps, type EditPartialsData } from './proposed-dates-section';

/**
 * Locale-token defaults for the generator's From/To fields: today and
 * today+4w, or (when an anchor exists) the original match + 4 weeks. Mirrors
 * the edit-page GET prefill so every partial re-render of the generator keeps
 * a populated (never empty) range.
 */
function defaultGeneratorDateRange(
  locale: AppLocale,
  originalMatchDateTime: string | undefined,
): {
  fromDate: string;
  toDate: string
}
{
  const todayDate = Temporal.PlainDate.from(nowPlainDateTimeIso());
  const fromDate = formatIsoToDateOnlyLocaleTokens(todayDate.toString(), locale);
  const toDateRaw = originalMatchDateTime !== undefined
                    ? Temporal.PlainDate.from(originalMatchDateTime)
                      .add({weeks: MAX_FORWARD_WEEKS_FROM_ORIGINAL})
                    : todayDate.add({weeks: MAX_FORWARD_WEEKS_FROM_ORIGINAL});
  const toDate = formatIsoToDateOnlyLocaleTokens(toDateRaw.toString(), locale);
  return {fromDate, toDate};
}

/**
 * The add forms' start values: the single date at the original match time and
 * the generator range. The initial render and every partial use them, so a
 * swap never empties a field the page first showed filled.
 */
export function addFormDefaults(
  session: Postponement,
  locale: AppLocale,
): Pick<EditPageProps, 'proposedDateTime' | 'fromDate' | 'toDate'> {
  return {
    proposedDateTime: session.originalMatchDateTime ? formatIsoToLocaleTokens(session.originalMatchDateTime, locale) : '',
    ...defaultGeneratorDateRange(locale, session.originalMatchDateTime),
  };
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
  sort: DateSort = 'date',
): EditPartialsData {
  const rules = new PostponementRules();
  const tallies = rules.tally(session);
  const dates = sortedProposedDates(session.proposedDates);

  const proposedDates: EditPartialsData['proposedDates'] = dates.map((pd) => {
    // ponytail: tallies derive from these same proposedDates, so the lookup is
    // guaranteed; a cast keeps a dead default branch out.
    const counts = tallies[pd.id] as VoteTally;
    return {
      id: pd.id,
      dateTimeRange: pd.dateTimeRange,
      display: formatProposedDateDisplay(pd.dateTimeRange.start, locale),
      shortDisplay: formatProposedDateDisplayShort(pd.dateTimeRange.start, locale),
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
    availabilityBands: rules.availabilityRanking(session, session.organizerTeam)
      .map((group) => ({kind: group.kind, ids: group.dates.map((date) => date.id)})),
    proposedDates,
    clashCheckable: session.homeTeamIdentity !== undefined && session.guestTeamIdentity !== undefined,
    clashDataStale: session.clashDataStale === true,
    venues: session.venues,
    generatorMemoryKey: generatorMemoryKey(session),
    ...buildOwnTeamView(session, locale),
  };
}

/**
 * What a mutation may override when re-rendering the edit grid: every
 * `EditGridProps` field that is neither view context nor data-builder output,
 * plus the page-level `globalError`. Derived by exclusion, so a new form/error
 * field is declared once on `EditGridProps` and lands here automatically.
 */
export type EditPartialExtras = Pick<
  EditGridProps,
  Exclude<keyof EditGridProps, keyof ViewContext | keyof EditPartialsData>
> & Pick<EditPageProps, 'globalError'> & {
  /** Status-changing mutations re-render the OOB page head and workflow instructions. */
  statusChanged?: boolean;
};

/**
 * The `#edit-grid` swap target as a standalone HTMX fragment, plus the
 * out-of-band error container and status announcement, and on a status change
 * the page head and workflow instructions. The OOB elements live outside the
 * grid, so replacing the grid never destroys their targets.
 */
export function renderEditGridPartial(
  app: App,
  props: EditPageProps & Pick<EditPartialExtras, 'statusChanged'>,
): string {
  return app.render(
    <>
      <ErrorContainer globalError={props.globalError} isOob={true}/>
      <StatusAnnouncement message={props.statusMessage} isOob={true}/>
      {props.statusChanged ? <EditHead {...props} isOob={true}/> : null}
      {props.statusChanged ? (
        <OrganizerWorkflowInstructions
          t={props.t}
          status={props.session.status}
          isOob={true}
        />
      ) : null}
      <EditGrid {...props}/>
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
  const data = buildEditPartialsData(session, app.locale, currentSortParam(app));
  const props: EditPageProps = {
    ...app.view,
    ...data,
    ...addFormDefaults(session, app.locale),
    ...extra,
    session,
    title: app.t('edit_postponement_title', {name: session.name}),
    organizerPassword: organizerPasswordFromRequest(app),
    currentUrl: app.currentUrl(),
  };
  if (!app.isPartial) {
    return app.render(<EditPage {...props} />);
  }
  return renderEditGridPartial(app, props);
}
