import type { JSX } from 'hono/jsx/jsx-runtime';
import { raw } from 'hono/utils/html';
import type { ViewContext } from '../../app';
import type { Venue, VoteTallyItem, VoteType } from '../../lib/models';
import type { VenueOccupancy } from '../../lib/venue-occupancy';
import { defaultVenueNumber } from '../../lib/venues';
import type { TranslationKeys } from '../../locales/constants';
import { ErrorContainerPartial } from '../partials/error-container';
import { HxPartial } from '../partials/hx-partial';
import { groupByWeek, RailGroupHeading } from '../partials/sort-control';
import { SwitchParticipantLink } from '../partials/switch-participant';
import { VenueChip } from '../partials/venues';
import { VoteTally } from '../partials/vote-tally';
import { type JoinHeadSession, joinLayout } from './join';
import type { Team } from './join-utils';

export interface VotePageDate extends VoteTallyItem {
  dateTimeRange: {
    start: string;
  };
  currentVote: string;
  /** venue number the date applies to; absent means venue 1 (legacy dates predate venues). */
  venueNumber?: number | undefined;
  /** Venue Occupancy snapshot from the last check; absent when never checked, the scrape failed, or the session has no club id. */
  venueOccupancy?: VenueOccupancy | undefined;
}

export interface VotePageProps extends ViewContext {
  /** The join head (`joinLayout`): the match-up h1, original date and status; the tab title. */
  session: JoinHeadSession;
  sessionId: string;
  team: Team;
  token: string;
  playerId: string;
  /** The Participant the heading names: the stored roster name, not what the visitor typed. */
  playerName: string;
  planningWindowEnded: boolean;
  proposedDates: readonly VotePageDate[];
  venues: readonly Venue[];
  updated?: boolean;
}

interface VoteOption {
  /** Part of the option's element ids. */
  readonly slug: string;
  readonly label: TranslationKeys;
  readonly tooltip: TranslationKeys;
}

/** The options of a Vote, in the order the page shows them. */
const VOTE_OPTIONS = {
  Yes: { slug: 'yes', label: 'vote_yes', tooltip: 'vote_yes_tooltip' },
  IfNecessary: {
    slug: 'ifnecessary',
    label: 'vote_if_necessary',
    tooltip: 'vote_if_necessary_tooltip',
  },
  No: { slug: 'no', label: 'vote_no', tooltip: 'vote_no_tooltip' },
} as const satisfies Record<VoteType, VoteOption>;

/** The venue number all dates of a week share; undefined when they differ. */
function sharedVenueNumber(rows: readonly VotePageDate[]): number | undefined {
  const [first, ...others] = new Set(rows.map((row) => defaultVenueNumber(row.venueNumber)));
  return others.length === 0 ? first : undefined;
}

/** Whether a date has other home Matches at its venue. They differ per date, so its week cannot list them. */
function isBusy(date: VotePageDate): boolean {
  return date.venueOccupancy !== undefined && date.venueOccupancy.count > 0;
}

/** Where a week names its venue: once at the heading, on each date, or not at all. */
type WeekVenue = { at: 'heading'; venueNumber: number } | { at: 'dates' } | { at: 'nowhere' };

/**
 * The heading names a week's shared venue the first time it appears and wherever
 * it differs from the week before, so one venue isn't repeated on every week. A
 * week with different venues or a busy date names the venue on each date.
 */
function weekVenue(
  rows: readonly VotePageDate[],
  previousRows: readonly VotePageDate[] | undefined,
): WeekVenue {
  const venueNumber = sharedVenueNumber(rows);
  if (venueNumber === undefined || rows.some(isBusy)) {
    return { at: 'dates' };
  }
  return previousRows !== undefined && sharedVenueNumber(previousRows) === venueNumber
    ? { at: 'nowhere' }
    : { at: 'heading', venueNumber };
}

/**
 * The swap target of an HTMX vote save: the calendar export link, the two vote forms and
 * the shared tally. Rendered inside `VotePage` on a full load and on its own for the
 * partial swap, so an AJAX save replaces exactly what changes without touching the page
 * heading.
 */
export function VoteRegion(props: VotePageProps): JSX.Element {
  const action = `/join/${props.sessionId}/${props.team}/vote?playerId=${props.playerId}&token=${props.token}`;
  const saveAttributes = {
    method: 'post',
    action,
    'hx-post': action,
    'hx-target': '#vote-region',
    'hx-swap': 'outerHTML',
    // Both forms share the region's queue: the newest save replaces a running one,
    // so the last action is the one that is saved and shown.
    'hx-sync': '#vote-region:replace',
    // The options stay usable during a save, so no spinner over the page.
    'hx-indicator': '#vote-saving',
  } as const;
  const groups = groupByWeek(props.proposedDates, props.locale, props.t);

  return (
    <div id="vote-region">
      {props.proposedDates.length > 0 ? (
        <a
          id="export-calendar"
          class="button border no-margin"
          href={`${props.baseUrl}/join/${props.sessionId}/${props.team}/calendar.ics?token=${props.token}&playerId=${props.playerId}`}
          hx-boost="false"
          data-no-spinner
        >
          <i aria-hidden="true">download</i>
          {props.t('export_calendar')}
        </a>
      ) : null}

      {props.proposedDates.length === 0 ? (
        <p>{props.t('vote_no_dates')}</p>
      ) : (
        <>
          {/* Bounds the sticky "Set all" bar: it stays in view over the dates and leaves
              with them, before the vote summary. */}
          <div>
            {/* A form of its own: as submit buttons of the vote form, Enter on a vote
              option would press the first one and overwrite every date. */}
            <form
              id="set-all-form"
              {...saveAttributes}
              // No choice can be made during "Set all"; ui.js drops one that still waits.
              hx-disable="#vote-form input"
            >
              {props.proposedDates.map((pd) => (
                <input type="hidden" name="listedDate" value={pd.id} key={pd.id} />
              ))}
              <fieldset class="vote-set-all">
                <legend>{props.t('vote_set_all')}</legend>
                <div class="row wrap">
                  {Object.entries(VOTE_OPTIONS).map(([vote, { slug, label, tooltip }]) => (
                    <div class="vote-option" key={vote}>
                      <button
                        type="submit"
                        class="button border"
                        id={`set-all-${slug}`}
                        name="setAll"
                        value={vote}
                        aria-label={props.t('vote_set_all_aria_label', { vote: props.t(label) })}
                        aria-describedby={`set-all-${slug}-tooltip`}
                      >
                        {props.t(label)}
                      </button>
                      <span class="tooltip" role="tooltip" id={`set-all-${slug}-tooltip`}>
                        {props.t(tooltip)}
                      </span>
                    </div>
                  ))}
                </div>
              </fieldset>
            </form>

            <form
              id="vote-form"
              {...saveAttributes}
              // The browser finishes a running save when the page goes away; ui.js then sends no second one.
              hx-config='{"keepalive": true}'
              // Moving through the options with the arrow keys saves once, on settling.
              // The same delay: --saving-hide-delay (design-tokens.css).
              hx-trigger="change delay:400ms, submit"
              // A choice restored on reload would look unsaved to ui.js and be saved again.
              autocomplete="off"
              aria-label={props.t('vote_title')}
            >
              {groups.map((group, index) => {
                const venue = weekVenue(group.rows, groups[index - 1]?.rows);
                return (
                  <section class="vote-week" key={group.key}>
                    <RailGroupHeading
                      group={group}
                      t={props.t}
                      trailing={
                        venue.at === 'heading' ? (
                          <VenueChip
                            id={`venue-week-${group.key}`}
                            rowLabel={group.label}
                            venueNumber={venue.venueNumber}
                            venues={props.venues}
                            t={props.t}
                            locale={props.locale}
                          />
                        ) : undefined
                      }
                    />
                    {group.rows.map((pd) => (
                      <fieldset class="field border radio-group vote-radio-group" key={pd.id}>
                        <legend>{pd.display}</legend>
                        {venue.at === 'dates' ? (
                          <div class="vote-venue">
                            <VenueChip
                              id={`venue-${pd.id}`}
                              rowLabel={pd.display}
                              venueNumber={pd.venueNumber}
                              venues={props.venues}
                              occupancy={pd.venueOccupancy}
                              t={props.t}
                              locale={props.locale}
                            />
                          </div>
                        ) : null}
                        {Object.entries(VOTE_OPTIONS).map(([vote, { slug, label, tooltip }]) => (
                          <div class="vote-option" key={vote}>
                            <label class="radio">
                              <input
                                type="radio"
                                id={`vote-${slug}-${pd.id}`}
                                name={`vote-${pd.id}`}
                                value={vote}
                                checked={pd.currentVote === vote}
                                aria-describedby={`vote-${slug}-${pd.id}-tooltip`}
                              />
                              <span>{props.t(label)}</span>
                            </label>
                            <span
                              class="tooltip"
                              role="tooltip"
                              id={`vote-${slug}-${pd.id}-tooltip`}
                            >
                              {props.t(tooltip)}
                            </span>
                          </div>
                        ))}
                      </fieldset>
                    ))}
                  </section>
                );
              })}

              {/* ponytail: the fallback submit device lives only inside
              <noscript>, so a scriptless page gets a native POST path while
              a JS page has no submit control and the htmx auto-save can never
              race a fallback request. */}
              <noscript>
                <div class="vote-save-actions">
                  <button type="submit" class="button no-margin">
                    {props.t('vote_save')}
                  </button>
                </div>
              </noscript>
            </form>
          </div>

          <section aria-labelledby="vote-summary-title" class="vote-summary">
            <VoteTally
              proposedDates={props.proposedDates}
              t={props.t}
              headingLevel={3}
              titleId="vote-summary-title"
            />
          </section>
        </>
      )}
    </div>
  );
}

function VoteStatusMessage(props: Pick<VotePageProps, 't' | 'updated'>): JSX.Element | null {
  return props.updated ? <p>{props.t('vote_updated')}</p> : null;
}

/**
 * The answer to an HTMX vote save. The status element stays in the page and gets
 * new content: a live region that is itself replaced may not be announced.
 */
export function VoteSaveAnswer(props: VotePageProps): JSX.Element {
  return (
    <>
      <VoteRegion {...props} />
      <HxPartial target="vote-status" swap="innerHTML">
        <VoteStatusMessage {...props} />
      </HxPartial>
      <ErrorContainerPartial />
    </>
  );
}

export function VotePage(props: VotePageProps): JSX.Element {
  const content = (
    <>
      <div class="rail-head vote-head">
        <h2>{props.t('vote_availability_heading', { name: props.playerName })}</h2>
        <SwitchParticipantLink
          sessionId={props.sessionId}
          team={props.team}
          token={props.token}
          t={props.t}
        />
      </div>

      <VoteRegion {...props} />

      {/* Outside #vote-region, so a save does not replace it; ui.js empties it when a save starts. */}
      <div id="vote-status" class="vote-status" role="status">
        <VoteStatusMessage {...props} />
      </div>
      {/* Beside the status, not in it: a screen reader hears the result of a save, not its start. */}
      <div id="vote-saving" class="vote-status vote-saving" aria-hidden="true">
        <p>
          <span class="vote-saving__circle"></span>
          {props.t('vote_saving')}
        </p>
      </div>

      {/* ponytail: sessionId/team/playerId are generated or validated server-side, so
       raw() interpolation cannot carry user-typed markup; upgrade to a data
       attribute if that invariant ever changes. */}
      {raw(`<script>
  window.localStorage.setItem('postpony-player-${props.sessionId}-${props.team}', '${props.playerId}');
</script>`)}
    </>
  );

  return joinLayout(props, content, {
    planningWindowEnded: props.planningWindowEnded,
    dateOffered: props.proposedDates.length > 0,
  });
}
