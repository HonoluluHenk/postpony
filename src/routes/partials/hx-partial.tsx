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
  | 'site-title';

export interface HxPartialProps {
  target: SecondRegionId;
  /** The new element. It replaces the old one, so it carries the same id. */
  children: Child;
}

/**
 * Sends a second page region along with an HTMX answer: htmx takes the content
 * out of the answer and, after the main swap, replaces the target with it
 * (`outerHTML`, the default swap of the `htmx-config` meta element). Only for
 * answers to HTMX requests: in a full page a browser would show the tag's content in place.
 */
export function HxPartial(props: HxPartialProps): JSX.Element {
  return <hx-partial hx-target={`#${props.target}`}>{props.children}</hx-partial>;
}
