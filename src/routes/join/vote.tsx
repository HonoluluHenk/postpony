import type { JSX } from 'hono/jsx/jsx-runtime';
import { raw } from 'hono/utils/html';
import type { ViewContext } from '../../app';
import type { Venue, VoteTallyItem } from '../../lib/models';
import type { VenueOccupancy } from '../../lib/venue-occupancy';
import { defaultVenueNumber } from '../../lib/venues';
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
  planningWindowEnded: boolean;
  proposedDates: readonly VotePageDate[];
  venues: readonly Venue[];
  updated?: boolean;
  globalError?: string;
}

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
 * The swap target of an HTMX vote save: the saved-toast, the calendar export
 * link, the two vote forms and the shared tally. Rendered inside `VotePage` on a full
 * load and on its own for the partial swap, so an AJAX save replaces exactly
 * what changes without touching the page heading.
 */
export function VoteRegion(props: VotePageProps): JSX.Element {
  const action = `/join/${props.sessionId}/${props.team}/vote?playerId=${props.playerId}&token=${props.token}`;
  const groups = groupByWeek(props.proposedDates, props.locale, props.t);

  return (
    <div id="vote-region">
      {props.updated ? (
        <div role="status">
          <p>{props.t('vote_updated')}</p>
        </div>
      ) : null}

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
          <div>
            {/* A form of its own: as submit buttons of the vote form, Enter on a vote
              option would press the first one and overwrite every date. */}
            <form
              id="set-all-form"
              method="post"
              action={action}
              hx-post={action}
              hx-target="#vote-region"
              hx-swap="outerHTML"
              // Both forms share the region's queue: the newest save replaces a running one,
              // so the last action is the one that is saved and shown.
              hx-sync="#vote-region:replace"
              // A choice made or still waiting during "Set all" must not overtake it (ui.js).
              hx-disable="#vote-form input"
            >
              {props.proposedDates.map((pd) => (
                <input type="hidden" name="listedDate" value={pd.id} key={pd.id} />
              ))}
              <fieldset class="vote-set-all">
                <legend>{props.t('vote_set_all')}</legend>
                <div class="row wrap">
                  <div class="vote-option">
                    <button
                      type="submit"
                      class="button border"
                      id="set-all-yes"
                      name="setAll"
                      value="Yes"
                      aria-label={props.t('vote_set_all_aria_label', { vote: props.t('vote_yes') })}
                      aria-describedby="set-all-yes-tooltip"
                    >
                      {props.t('vote_yes')}
                    </button>
                    <span class="tooltip" role="tooltip" id="set-all-yes-tooltip">
                      {props.t('vote_yes_tooltip')}
                    </span>
                  </div>
                  <div class="vote-option">
                    <button
                      type="submit"
                      class="button border"
                      id="set-all-ifnecessary"
                      name="setAll"
                      value="IfNecessary"
                      aria-label={props.t('vote_set_all_aria_label', {
                        vote: props.t('vote_if_necessary'),
                      })}
                      aria-describedby="set-all-ifnecessary-tooltip"
                    >
                      {props.t('vote_if_necessary')}
                    </button>
                    <span class="tooltip" role="tooltip" id="set-all-ifnecessary-tooltip">
                      {props.t('vote_if_necessary_tooltip')}
                    </span>
                  </div>
                  <div class="vote-option">
                    <button
                      type="submit"
                      class="button border"
                      id="set-all-no"
                      name="setAll"
                      value="No"
                      aria-label={props.t('vote_set_all_aria_label', { vote: props.t('vote_no') })}
                      aria-describedby="set-all-no-tooltip"
                    >
                      {props.t('vote_no')}
                    </button>
                    <span class="tooltip" role="tooltip" id="set-all-no-tooltip">
                      {props.t('vote_no_tooltip')}
                    </span>
                  </div>
                </div>
              </fieldset>
            </form>

            <form
              id="vote-form"
              method="post"
              action={action}
              hx-post={action}
              hx-target="#vote-region"
              hx-swap="outerHTML"
              // The browser finishes a running save when the page goes away; ui.js then sends no second one.
              hx-config='{"keepalive": true}'
              // Moving through the options with the arrow keys saves once, on settling.
              hx-trigger="change delay:400ms, submit"
              hx-sync="#vote-region:replace"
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
                        <div class="vote-option">
                          <label class="radio">
                            <input
                              type="radio"
                              id={`vote-yes-${pd.id}`}
                              name={`vote-${pd.id}`}
                              value="Yes"
                              checked={pd.currentVote === 'Yes'}
                              aria-describedby={`vote-yes-${pd.id}-tooltip`}
                            />
                            <span>{props.t('vote_yes')}</span>
                          </label>
                          <span class="tooltip" role="tooltip" id={`vote-yes-${pd.id}-tooltip`}>
                            {props.t('vote_yes_tooltip')}
                          </span>
                        </div>
                        <div class="vote-option">
                          <label class="radio">
                            <input
                              type="radio"
                              id={`vote-ifnecessary-${pd.id}`}
                              name={`vote-${pd.id}`}
                              value="IfNecessary"
                              checked={pd.currentVote === 'IfNecessary'}
                              aria-describedby={`vote-ifnecessary-${pd.id}-tooltip`}
                            />
                            <span>{props.t('vote_if_necessary')}</span>
                          </label>
                          <span
                            class="tooltip"
                            role="tooltip"
                            id={`vote-ifnecessary-${pd.id}-tooltip`}
                          >
                            {props.t('vote_if_necessary_tooltip')}
                          </span>
                        </div>
                        <div class="vote-option">
                          <label class="radio">
                            <input
                              type="radio"
                              id={`vote-no-${pd.id}`}
                              name={`vote-${pd.id}`}
                              value="No"
                              checked={pd.currentVote === 'No'}
                              aria-describedby={`vote-no-${pd.id}-tooltip`}
                            />
                            <span>{props.t('vote_no')}</span>
                          </label>
                          <span class="tooltip" role="tooltip" id={`vote-no-${pd.id}-tooltip`}>
                            {props.t('vote_no_tooltip')}
                          </span>
                        </div>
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
                  <button type="submit" class="button">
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

export function VotePage(props: VotePageProps): JSX.Element {
  const content = (
    <>
      <header>
        <h2>{props.t('vote_availability_heading')}</h2>
      </header>

      <VoteRegion {...props} />

      <SwitchParticipantLink
        sessionId={props.sessionId}
        team={props.team}
        token={props.token}
        t={props.t}
      />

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
