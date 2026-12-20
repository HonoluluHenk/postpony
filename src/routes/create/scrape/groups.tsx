import type { JSX } from 'hono/jsx/jsx-runtime';
import type { ViewContext } from '../../../app';
import type { Group } from '../../../lib/click-tt-scraper';
import { pageLayout } from '../../layouts/main';

export interface ScrapeGroupsPageProps extends ViewContext {
  title?: string;
  groups: readonly Group[];
  leagueName: string;
}

export function ScrapeGroupsPage(props: ScrapeGroupsPageProps): JSX.Element {
  const content = (
    <div id="create-section" class="padding small-round surface-variant">
      <p><strong>{props.leagueName}</strong></p>

      {props.groups.length === 0 ? (
        <p>{props.t('scrape_no_groups')}</p>
      ) : (
        <ul class="list border">
          {props.groups.map((group) => (
            <li>
              <a
                href={`/create/scrape/teams?championship=${encodeURIComponent(group.championship)}&group=${encodeURIComponent(group.group)}&groupName=${encodeURIComponent(group.name)}&leagueName=${encodeURIComponent(props.leagueName)}`}
              >
                {group.name}
              </a>
            </li>
          ))}
        </ul>
      )}

      <div class="right-align">
        <a href="/create/scrape">
          {props.t('scrape_back')}
        </a>
      </div>
    </div>
  );

  return pageLayout(props, content, props.title ?? props.t('scrape_choose_group'));
}
