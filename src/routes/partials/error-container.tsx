import type { JSX } from 'hono/jsx/jsx-runtime';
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
}

export function ErrorContainer(props: ErrorContainerProps): JSX.Element {
  return (
    <div id={ERROR_CONTAINER_ID}>
      {props.globalError ? (
        <div class="error padding white-text" role="alert">
          <p>{props.globalError}</p>
        </div>
      ) : null}
    </div>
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
