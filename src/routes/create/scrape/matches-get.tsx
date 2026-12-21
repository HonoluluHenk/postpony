import { Temporal } from '@js-temporal/polyfill';
import type { App } from '../../../app';
import { fetchMatches, fetchPlayers, fetchTeams } from '../../../lib/click-tt-scraper';
import { leagueRulesFor } from '../../../lib/league-rules';
import { nowPlainDateTimeIso, parseClickTtDateTime } from '../../../lib/temporal-utils';
import { ScrapeMatchesPage } from './matches';
import { renderScrapeStepError } from './scrape-step-error';

export const handleScrapeMatchesGet = async (app: App): Promise<Response> => {
  const championship = app.query('championship');
  const group = app.query('group');
  const teamtable = app.query('teamtable');
  if (!championship) {
    app.failure(app.t('missing_param', { name: 'championship' }));
  }
  if (!group) {
    app.failure(app.t('missing_param', { name: 'group' }));
  }
  if (!teamtable) {
    app.failure(app.t('missing_param', { name: 'teamtable' }));
  }
  const leagueName = app.query('leagueName') ?? '';
  const groupName = app.query('groupName') ?? '';
  const teamName = app.query('teamName') ?? '';

  try {
    const [matches, players, teams] = await Promise.all([
      fetchMatches(championship, group, teamtable),
      fetchPlayers(championship, group, teamtable),
      fetchTeams(championship, group),
    ]);

    const teamtableByName: Record<string, string> = {};
    for (const t of teams) {
      teamtableByName[t.name] = t.teamtable;
    }

    // A match picked after its Planning Window would mint a dead-end Draft;
    // the row warns but stays selectable.
    const today = Temporal.PlainDate.from(nowPlainDateTimeIso());
    const { planningWindow } = leagueRulesFor(championship);
    const matchesWithOpponent = matches.map((m) => {
      const opponentName = m.homeTeam === teamName ? m.guestTeam : m.homeTeam;
      return {
        ...m,
        opponentTeamtable: teamtableByName[opponentName] ?? '',
        planningWindowEnded: planningWindow.windowFor(parseClickTtDateTime(m.date, m.time), today)
          .ended,
      };
    });

    const html = app.render(
      <ScrapeMatchesPage
        {...app.view}
        matches={matchesWithOpponent}
        players={players}
        leagueName={leagueName}
        groupName={groupName}
        teamName={teamName}
        teamtable={teamtable}
        championship={championship}
        group={group}
      />,
    );
    return app.html(html);
  } catch (err) {
    const backHref = `/create/scrape/teams?championship=${encodeURIComponent(championship)}&group=${encodeURIComponent(group)}&leagueName=${encodeURIComponent(leagueName)}&groupName=${encodeURIComponent(groupName)}`;
    return renderScrapeStepError(app, err, backHref);
  }
};
