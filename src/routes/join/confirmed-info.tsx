import type { JSX } from 'hono/jsx/jsx-runtime';
import type { ViewContext } from '../../app';
import { type JoinHeadSession, joinLayout } from './join';
import type { Team } from './join-utils';

export interface ConfirmedInfoPageProps extends ViewContext {
  session: JoinHeadSession;
  sessionId: string;
  team: Team;
  token: string;
  /** Current Participant id when the visitor is identified; personalizes the export link. */
  playerId?: string | undefined;
  /** Whether the confirmed date is still offered, so the export holds it (link hidden otherwise). */
  canExportCalendar: boolean;
  globalError?: string;
}

export function ConfirmedInfoPage(props: ConfirmedInfoPageProps): JSX.Element {
  const content = (
    <>
      <p>{props.t('confirmed_view_info')}</p>

      {props.canExportCalendar ? (
        // The view's one action, so the filled button.
        <a
          class="button no-margin"
          href={`${props.baseUrl}/join/${props.sessionId}/${props.team}/calendar.ics?token=${props.token}${props.playerId
                                                                                                           ? `&playerId=${props.playerId}`
                                                                                                           : ''}`}
          hx-boost="false"
          data-no-spinner
        >
          <i aria-hidden="true">download</i>
          {props.t('export_calendar')}
        </a>
      ) : null}
    </>
  );

  return joinLayout(props, content);
}
