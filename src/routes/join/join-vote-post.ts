import type { App, FormBody } from '../../app';
import { HxResponseHeader } from '../../lib/hx-headers';
import type { Postponement } from '../../lib/models';
import { isVoteType, PostponementRules, type VoteSubmission } from '../../lib/postponement';
import { requireSessionAndToken, requireTeam, type Team } from './join-utils';
import { renderVoteStep } from './vote-view';

/**
 * The Votes a vote POST asks for. "Set all" gives its value to the dates its form
 * listed, not to the whole poll: a date the Participant has not seen gets no Vote.
 */
function submittedVotes(body: FormBody, session: Postponement, team: Team): VoteSubmission[] {
  const poll = new PostponementRules().pollDates(session, team);
  const { setAll, listedDate } = body;
  if (setAll === undefined) {
    return poll.map((pd) => ({ dateId: pd.id, value: body[`vote-${pd.id}`] }));
  }
  // Dropped without a message, as an unknown single Vote is.
  if (!isVoteType(setAll)) return [];
  const listed = new Set([listedDate].flat());
  return poll.filter((pd) => listed.has(pd.id)).map((pd) => ({ dateId: pd.id, value: setAll }));
}

export const handleJoinVotePost = async (app: App): Promise<Response> => {
  const team = requireTeam(app);
  const { session, loaded, token } = await requireSessionAndToken(app, team);

  const playerId = app.query('playerId') ?? '';
  const player = session.players.find((p) => p.id === playerId && p.teamId === team);
  if (!player) {
    const target = `/join/${session.id}/${team}?token=${encodeURIComponent(token)}`;
    // ponytail: htmx follows a 302 and would swap the register page into
    // #vote-region, so an HTMX save gets a full-page redirect instruction instead.
    if (app.isPartial) {
      app.setHeader(HxResponseHeader.Redirect, target);
      return app.text('');
    }
    return app.redirect(target);
  }

  // ponytail: voting is locked once the admin confirms; a locked POST just
  // re-renders the confirmed-info view via renderVoteStep.
  const canVote = session.status !== 'Confirmed';
  let updated = session;
  if (canVote) {
    const submissions = submittedVotes(await app.body({ all: true }), session, team);
    updated = new PostponementRules().applyVotes(session, player.id, submissions, team).session;
    await app.store.save(updated, loaded);
  }

  return renderVoteStep(app, { session: updated, team, token, player, updated: canVote });
};
