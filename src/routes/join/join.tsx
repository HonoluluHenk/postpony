import type { JSX } from 'hono/jsx/jsx-runtime';
import { raw } from 'hono/utils/html';
import type { Child } from 'hono/jsx';
import type { ViewContext } from '../../app';
import type { Player, Postponement } from '../../lib/models';
import { confirmedDate } from '../../lib/postponement';
import { datePartsLine } from '../edit/id/proposed-dates-section';
import type { StatusChipProps } from '../edit/id/status-chip';
import { HEADING_IN_CONTENT, pageLayout } from '../layouts/main';
import { HeadMeta, HeadTitle } from '../partials/match-head';
import { joinTitle, pendingVoteQuery, type PendingVote, type Team } from './join-utils';

/** What the join head reads from the Postponement. */
export type JoinHeadSession = Pick<
  Postponement,
  | 'homeTeam'
  | 'guestTeam'
  | 'originalMatchDateTime'
  | 'status'
  | 'reopenCount'
  | 'proposedDates'
  | 'confirmedProposedDateId'
>;

/** What the Status chip's next steps depend on in a join view. */
type JoinStatusContext = Pick<
  StatusChipProps,
  'planningWindowEnded' | 'dateOffered' | 'choosingName'
>;

/**
 * The join page head, the Organizer's head: the match-up as the `h1`, the
 * original date and the status beneath. In Confirmed the confirmed date leads,
 * and the status, which the date already says, is left out.
 */
function JoinHead(
  props: Pick<ViewContext, 'locale' | 't'> & {
    session: JoinHeadSession;
    statusContext: JoinStatusContext;
  },
): JSX.Element {
  const { session } = props;
  const confirmed = confirmedDate(session);
  return (
    <header class="edit-head">
      <HeadTitle
        session={session}
        confirmedStart={confirmed?.dateTimeRange.start}
        locale={props.locale}
        t={props.t}
      />
      <HeadMeta
        originalDisplay={
          session.originalMatchDateTime
            ? datePartsLine(session.originalMatchDateTime, props.locale)
            : undefined
        }
        confirmed={confirmed !== undefined}
        statusChip={
          confirmed ? undefined : { role: 'player', status: session.status, ...props.statusContext }
        }
        reopenCount={session.reopenCount}
        t={props.t}
      />
    </header>
  );
}

/**
 * A join view with the join head as its one `h1` (the header keeps an empty
 * slot) and the match (`joinTitle`) as its tab title.
 */
export function joinLayout(
  props: ViewContext & { session: JoinHeadSession; globalError?: string },
  content: Child,
  statusContext: JoinStatusContext,
): JSX.Element {
  return pageLayout(
    props,
    <>
      <JoinHead
        session={props.session}
        statusContext={statusContext}
        locale={props.locale}
        t={props.t}
      />
      {content}
    </>,
    joinTitle(props.session, props.t),
    props.globalError,
    HEADING_IN_CONTENT,
  );
}

export interface JoinPageProps extends ViewContext {
  session: JoinHeadSession;
  sessionId: string;
  team: Team;
  token: string;
  players: readonly Player[];
  planningWindowEnded: boolean;
  /** The vote step will show this team at least one Proposed Date. */
  dateOffered: boolean;
  error?: string;
  globalError?: string;
  /** Pending vote-<dateId>=<value> intent carried through the register step. */
  pendingVotes?: readonly PendingVote[];
}

export function JoinPage(props: JoinPageProps): JSX.Element {
  const pendingVotes = props.pendingVotes ?? [];
  const pendingQuery = pendingVoteQuery(pendingVotes);
  const action =
    `/join/${props.sessionId}/${props.team}/register?token=${props.token}`
    + (pendingQuery ? `&${pendingQuery}` : '');

  const invalid = props.error !== undefined;
  const hasPlayers = props.players.length > 0;
  const content = (
    <>
      {props.error ? (
        <div id="join-error" class="error padding white-text" role="alert">
          <p>{props.error}</p>
        </div>
      ) : null}

      <form method="post" action={action} hx-boost="false">
        {hasPlayers ? (
          <fieldset
            class={`field border radio-group${invalid ? ' invalid' : ''}`}
            aria-invalid={invalid ? 'true' : undefined}
            aria-describedby={invalid ? 'join-error' : undefined}
          >
            <legend>{props.t('join_select_player')}</legend>
            {props.players.map((player, index) => (
              <label class="radio" key={player.id}>
                {/* After the error the first radio takes focus: the first invalid control. */}
                <input
                  type="radio"
                  name="playerId"
                  value={player.id}
                  autofocus={invalid && index === 0}
                />
                <span>{player.name}</span>
              </label>
            ))}
          </fieldset>
        ) : null}

        <div class={`field label border${props.error ? ' invalid' : ''}`}>
          <input
            type="text"
            id="newPlayerName"
            name="newPlayerName"
            autocomplete="name"
            aria-invalid={props.error ? 'true' : undefined}
            aria-describedby={props.error ? 'join-error' : undefined}
            autofocus={invalid && !hasPlayers}
          />
          <label for="newPlayerName">
            {props.t(hasPlayers ? 'join_new_player' : 'join_your_name')}
          </label>
        </div>

        <div>
          <button type="submit" class="no-margin">
            {props.t('join_continue')}
          </button>
        </div>
      </form>

      {/* ponytail: interpolated values are a generated id and a validated team, never
          user-typed text; if a prop here ever becomes editable, move it out of raw(). */}
      {raw(`<script>
  (function () {
    var stored = window.localStorage.getItem('postpony-player-${props.sessionId}-${props.team}');
    if (stored) {
      var params = new URLSearchParams(window.location.search);
      var parts = [];
      params.forEach(function (value, key) {
        if (key.indexOf('vote-') === 0) parts.push(key + '=' + encodeURIComponent(value));
      });
      var pending = parts.length ? '&' + parts.join('&') : '';
      window.location.replace(
        '/join/${props.sessionId}/${props.team}/vote?playerId=' + encodeURIComponent(stored) +
        '&token=' + encodeURIComponent(params.get('token') || '') + pending
      );
    }
  })();
</script>`)}
    </>
  );

  return joinLayout(props, content, {
    planningWindowEnded: props.planningWindowEnded,
    dateOffered: props.dateOffered,
    choosingName: true,
  });
}
