import type { JSX } from 'hono/jsx/jsx-runtime';
import type { ViewContext } from '../app';
import { pageLayout } from './layouts/main';

export interface IndexPageProps extends ViewContext {
  title?: string;
}

export function IndexContent(props: { t: ViewContext['t'] }): JSX.Element {
  return (
    <p class="mt-4">
      <a class="button no-margin" href="/create/scrape">
        {props.t('scrape_start_wizard')}
      </a>
    </p>
  );
}

export function IndexPage(props: IndexPageProps): JSX.Element {
  // The h1 is the one line saying what the app does; the logo already shows the name.
  return pageLayout(
    props,
    <IndexContent t={props.t} />,
    props.title ?? props.t('app_title'),
    undefined,
    props.t('app_summary'),
  );
}
