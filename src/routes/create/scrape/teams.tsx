import type { JSX } from 'hono/jsx/jsx-runtime';
import type { ViewContext } from '../../../app';
import type { Team } from '../../../lib/click-tt-scraper';
import { pageLayout } from '../../layouts/main';

export interface ScrapeTeamsPageProps extends ViewContext {
  title?: string;
  teams: readonly Team[];
  leagueName: string;
  groupName: string;
  championship: string;
}

export function ScrapeTeamsPage(props: ScrapeTeamsPageProps): JSX.Element {
  const content = (
    <div id="create-section" class="padding small-round surface-variant">
      <p>
        <strong>{props.groupName}</strong>
        {' — '}
        {props.leagueName}
      </p>

      {props.teams.length === 0 ? (
        <p>{props.t('scrape_no_teams')}</p>
      ) : (
        <ul class="list border">
          {props.teams.map((team) => (
            <li>
              <a
                href={`/create/scrape/matches?championship=${encodeURIComponent(team.championship)}&group=${encodeURIComponent(team.group)}&teamtable=${encodeURIComponent(team.teamtable)}&teamName=${encodeURIComponent(team.name)}&groupName=${encodeURIComponent(props.groupName)}&leagueName=${encodeURIComponent(props.leagueName)}`}
              >
                {team.name}
              </a>
            </li>
          ))}
        </ul>
      )}

      <div class="right-align">
        <a
          href={`/create/scrape/groups?championship=${encodeURIComponent(props.championship)}&leagueName=${encodeURIComponent(props.leagueName)}`}
        >
          {props.t('scrape_back')}
        </a>
      </div>
    </div>
  );

  return pageLayout(props, content, props.title ?? props.t('scrape_choose_team'));
}
