import type { JSX } from 'hono/jsx/jsx-runtime';
import type { ViewContext } from '../../app';
import { HxResponseHeader } from '../../lib/hx-headers';
import { HxPartial, type SecondRegionId } from './hx-partial';

const ERROR_CONTAINER_ID = 'error-container' satisfies SecondRegionId;

/**
 * Response headers that land a thrown error's answer to a partial request in
 * the error area: htmx swaps it there instead of into the element that sent
 * the request, replaces the old area whatever that element's swap spec says,
 * and pushes no history entry for a failed boosted navigation. Markup
 * (`hx-status`) could not do it: it cannot tell a thrown error from a refused
 * change, whose 400 partial belongs in the request's own target.
 */
export const ERROR_RETARGET_HEADERS = {
  [HxResponseHeader.Retarget]: `#${ERROR_CONTAINER_ID}`,
  [HxResponseHeader.Reswap]: 'outerHTML',
  [HxResponseHeader.PushUrl]: 'false',
} as const satisfies Partial<Record<HxResponseHeader, string>>;

export interface ErrorContainerProps {
  globalError?: string | undefined;
  /** The page arrives with its error, which takes room in it; an error that comes later lies over the page. */
  partOfPage?: boolean;
}

export function ErrorContainer(props: ErrorContainerProps): JSX.Element {
  return (
    <div id={ERROR_CONTAINER_ID}>
      {props.globalError ? (
        <ErrorAlert message={props.globalError} partOfPage={props.partOfPage} />
      ) : null}
    </div>
  );
}

function ErrorAlert(props: { message: string; partOfPage?: boolean | undefined }): JSX.Element {
  return (
    <div class={`error padding white-text${props.partOfPage ? ' part-of-page' : ''}`} role="alert">
      <p>{props.message}</p>
    </div>
  );
}

/**
 * The alerts for a request that got no answer (connection lost, timeout): a change, and
 * a link or a new sort order. No server answer can bring them, so every page carries
 * them unseen, and `initNoAnswerMessage` (ui.js) copies one into the error container.
 */
export function NoAnswerTemplates(props: Pick<ViewContext, 't'>): JSX.Element {
  return (
    <>
      <template id="change-not-saved">
        <ErrorAlert message={props.t('change_not_saved')} />
      </template>
      <template id="page-not-loaded">
        <ErrorAlert message={props.t('page_not_loaded')} />
      </template>
    </>
  );
}

/** The error container as a second region of an HTMX answer: shows the error, or clears an old one. */
export function ErrorContainerPartial(props: ErrorContainerProps): JSX.Element {
  return (
    <HxPartial target={ERROR_CONTAINER_ID}>
      <ErrorContainer {...props} />
    </HxPartial>
  );
}
