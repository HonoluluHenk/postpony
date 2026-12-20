import type { JSX } from 'hono/jsx/jsx-runtime';
import type { AppLocale, TranslateFn } from '../../locales';
import type { Postponement, PostponementStatus, ProposedDate, Venue } from '../../lib/models';
import { matchUpLine, type OwnTeamDateResults } from '../../lib/postponement';
import { resolveVenue, venueLine } from '../../lib/venues';
import { datePartsLine, VoteNames } from '../edit/id/proposed-dates-section';
import { StatusChip } from '../edit/id/status-chip';

/** The confirmed date while Confirmed; undefined otherwise (a reopen keeps the id as history). */
export function confirmedDate(session: Pick<Postponement, 'status' | 'proposedDates' | 'confirmedProposedDateId'>): ProposedDate | undefined {
  return session.status === 'Confirmed'
         ? session.proposedDates.find((date) => date.id === session.confirmedProposedDateId)
         : undefined;
}

/**
 * The page head's `h1`, shared by the Organizer, Opponent and join pages (Head
 * pattern, docs/ux-guidelines.md): the match-up; in Confirmed the confirmed
 * date (`confirmedStart`), with the match-up on the line beneath.
 */
export function HeadTitle(props: {
  session: Pick<Postponement, 'homeTeam' | 'guestTeam'>;
  confirmedStart?: string | undefined;
  locale: AppLocale;
}): JSX.Element {
  const matchUp = matchUpLine(props.session.homeTeam, props.session.guestTeam);
  return props.confirmedStart ? (
    <>
      <h1>{datePartsLine(props.confirmedStart, props.locale)}</h1>
      <p class="edit-head-matchup">{matchUp}</p>
    </>
  ) : <h1>{matchUp}</h1>;
}

/**
 * Confirmed: where the match is played, under the match-up, in the calendar
 * export's LOCATION wording. Nothing when the venue does not resolve.
 */
export function HeadVenue(props: {
  venueNumber: number | undefined;
  venues: readonly Venue[];
}): JSX.Element | null {
  const venue = resolveVenue(props.venueNumber, props.venues);
  return venue ? (
    <p class="edit-head-venue">
      <i aria-hidden="true">location_on</i>
      <span>{venueLine(venue)}</span>
    </p>
  ) : null;
}

/**
 * Confirmed: one team's votes on the confirmed date by name, always in view
 * (user decision, ticket 30: the result's votes are never behind a disclosure).
 * `label` names the list, saying whose votes these are. Nothing for a team
 * without players.
 */
export function HeadVotes(props: {
  result: OwnTeamDateResults | undefined;
  label: string;
  t: TranslateFn;
}): JSX.Element | null {
  const votes = props.result?.votes ?? [];
  return votes.length > 0 ? <VoteNames votes={votes} label={props.label} t={props.t}/> : null;
}

/**
 * The head's meta line under the `h1`: the original match date (`originalDisplay`,
 * in `datePartsLine` format), the status (left out when no `status` is given) and
 * the reopen count. In Confirmed the head shows two dates in one format, so the
 * original one gets its label.
 */
export function HeadMeta(props: {
  originalDisplay?: string | undefined;
  confirmed: boolean;
  status?: PostponementStatus | undefined;
  reopenCount: number;
  t: TranslateFn;
}): JSX.Element {
  const original = props.originalDisplay;
  return (
    <div class="edit-head-meta">
      {original ? <span>{props.confirmed ? props.t('originally', {date: original}) : original}</span> : null}
      {props.status ? <StatusChip status={props.status} t={props.t}/> : null}
      {props.reopenCount > 0
       ? <span class="muted">{props.t('reopened_count', {count: String(props.reopenCount)})}</span>
       : null}
    </div>
  );
}
