import type { App } from '../../app';
import { PostponementRules } from '../../lib/postponement';
import { planningWindowOf } from '../edit/id/render-edit-partials';
import { JoinPage } from './join';
import {
  pendingVoteQuery,
  readPendingVotes,
  requireSessionAndToken,
  requireTeam,
} from './join-utils';

export const handleJoinRegisterPost = async (app: App): Promise<Response> => {
  const team = requireTeam(app);
  const { id, session, version, token } = await requireSessionAndToken(app, team);

  if (session.status === 'Confirmed') {
    return app.redirect(`/join/${id}/${team}?token=${encodeURIComponent(token)}`);
  }

  const body = await app.body();

  const { session: updated, player } = new PostponementRules().registerParticipant(session, team, {
    name: typeof body['newPlayerName'] === 'string' ? body['newPlayerName'] : undefined,
    playerId: typeof body['playerId'] === 'string' ? body['playerId'] : undefined,
  });

  if (!player) {
    const players = session.players.filter((p) => p.teamId === team);
    const html = app.render(
      <JoinPage
        {...app.view}
        session={session}
        sessionId={id}
        team={team}
        token={token}
        players={players}
        planningWindowEnded={planningWindowOf(session, app.clock().today()).ended}
        dateOffered={new PostponementRules().pollDates(session, team).length > 0}
        pendingVotes={readPendingVotes(app.query.bind(app), session, team)}
        error={app.t('join_select_required')}
      />,
    );
    return app.html(html);
  }

  await app.store.save(updated, version);

  const pendingQuery = pendingVoteQuery(readPendingVotes(app.query.bind(app), session, team));
  return app.redirect(
    `/join/${id}/${team}/vote?playerId=${encodeURIComponent(player.id)}`
      + `&token=${encodeURIComponent(token)}`
      + (pendingQuery ? `&${pendingQuery}` : ''),
  );
};
