import type { JSX } from 'hono/jsx/jsx-runtime';
import { HxResponseHeader } from '../../lib/hx-headers';

const ERROR_CONTAINER_ID = 'error-container';

/**
 * Response headers that land a thrown error's answer to a partial request in
 * the error area: htmx swaps it there instead of into the element that sent
 * the request, replaces the old area whatever that element's swap spec says,
 * and pushes no history entry for a failed boosted navigation. An
 * out-of-band-only body would not do: ui.js cancels its swap, and htmx 1.9.12
 * then drops the out-of-band part as well.
 */
export const ERROR_RETARGET_HEADERS = {
  [HxResponseHeader.Retarget]: `#${ERROR_CONTAINER_ID}`,
  [HxResponseHeader.Reswap]: 'outerHTML',
  [HxResponseHeader.PushUrl]: 'false',
} as const satisfies Partial<Record<HxResponseHeader, string>>;

export interface ErrorContainerProps {
  globalError?: string | undefined;
  isOob?: boolean;
}

export function ErrorContainer(props: ErrorContainerProps): JSX.Element {
  return (
    <div id={ERROR_CONTAINER_ID} hx-swap-oob={props.isOob ? 'true' : undefined}>
      {props.globalError ? (
        <div class="error padding white-text" role="alert">
          <p>{props.globalError}</p>
        </div>
      ) : null}
    </div>
  );
}
