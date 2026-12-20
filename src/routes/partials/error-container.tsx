import type { JSX } from 'hono/jsx/jsx-runtime';

export interface ErrorContainerProps {
  globalError?: string | undefined;
  isOob?: boolean;
}

export function ErrorContainer(props: ErrorContainerProps): JSX.Element {
  return (
    <div id="error-container" hx-swap-oob={props.isOob ? 'true' : undefined}>
      {props.globalError ? (
        <div class="error padding white-text" role="alert">
          <p>{props.globalError}</p>
        </div>
      ) : null}
    </div>
  );
}
