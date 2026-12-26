import type { Child } from 'hono/jsx';
import type { JSX } from 'hono/jsx/jsx-runtime';

/** Id of an element outside the main swap target that an answer can replace. */
export type SecondRegionId =
  | 'clipboard-status'
  | 'edit-head'
  | 'error-container'
  | 'opponent-head'
  | 'opponent-workflow'
  | 'organizer-workflow'
  | 'site-title'
  | 'vote-status';

export interface HxPartialProps {
  target: SecondRegionId;
  /** `innerHTML` keeps the target and replaces its content. Default: the target itself is replaced. */
  swap?: 'innerHTML';
  /** The new element, with the same id as the one it replaces; with `innerHTML` the new content. */
  children: Child;
}

/**
 * Sends a second page region along with an HTMX answer: htmx takes the content
 * out of the answer and replaces the target with it (`outerHTML`, the default swap
 * of the `htmx-config` meta element), or with `swap` only the target's content. Only for
 * answers to HTMX requests: in a full page a browser would show the tag's content in place.
 */
export function HxPartial(props: HxPartialProps): JSX.Element {
  return (
    <hx-partial hx-target={`#${props.target}`} hx-swap={props.swap}>
      {props.children}
    </hx-partial>
  );
}
