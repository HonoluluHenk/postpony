import type { App } from '../../app';
import { PostponementRules } from '../../lib/postponement';
import { planningWindowOf } from '../edit/id/render-edit-partials';
import { JoinPage } from './join';
import { readPendingVotes, requireSessionAndToken, requireTeam } from './join-utils';
import { renderConfirmedInfo } from './vote-view';

export const handleJoinGet = async (app: App): Promise<Response> => {
  const team = requireTeam(app);
  const { session, token } = await requireSessionAndToken(app, team);

  if (session.status === 'Confirmed') {
    return renderConfirmedInfo(app, session, { team, token });
  }

  const players = session.players.filter((p) => p.teamId === team);
  const pendingVotes = readPendingVotes(app.query.bind(app), session, team);

  const html = app.render(
    <JoinPage
      {...app.view}
      session={session}
      sessionId={session.id}
      team={team}
      token={token}
      players={players}
      planningWindowEnded={planningWindowOf(session, app.clock().today()).ended}
      dateOffered={new PostponementRules().pollDates(session, team).length > 0}
      pendingVotes={pendingVotes}
    />,
  );

  return app.html(html);
};
