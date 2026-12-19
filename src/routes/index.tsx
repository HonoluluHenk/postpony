import type { JSX } from 'hono/jsx/jsx-runtime';
import type { ViewContext } from '../app';
import { pageLayout } from './layouts/main';

export interface IndexPageProps extends ViewContext {
  title?: string;
}

export function IndexContent(props: { t: ViewContext['t'] }): JSX.Element {
  return (
    <p class="center-align mt-4">
      {/* ponytail: full load, because a boosted swap replaces only <main> and would keep this
          page's h1 in the header. Upgrade path: swap the header h1 out of band in PartialLayout. */}
      <a class="button" href="/create/scrape" hx-boost="false">{props.t('scrape_start_wizard')}</a>
    </p>
  );
}

export function IndexPage(props: IndexPageProps): JSX.Element {
  // The h1 is the one line saying what the app does; the logo already shows the name.
  return pageLayout(props, <IndexContent t={props.t}/>, props.title ?? props.t('app_title'), undefined, props.t('app_summary'));
}
