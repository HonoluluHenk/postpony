import type { Child } from 'hono/jsx';
import type { JSX } from 'hono/jsx/jsx-runtime';

export type ChipTone = 'neutral' | 'clean' | 'error';

const TONE_CLASSES = {
  neutral: 'chip',
  clean: 'chip chip--clean',
  error: 'chip chip--error',
} as const satisfies Record<ChipTone, string>;

/**
 * A short text that opens its details in a native popover beside it (Escape,
 * outside click and focus return come from the browser, no script). A text
 * without details is plain text, not a chip: the details are required.
 */
export function Chip(props: {
  /** Unique on the page and stable across swaps, so HTMX returns focus to the chip. */
  id: string;
  label: string;
  /** Names the row for assistive tech when the chip repeats per row, e.g. the date. */
  rowLabel?: string | undefined;
  tone?: ChipTone;
  /** Names the popup's content where the chip's own text does not. */
  title?: string | undefined;
  /** The details. */
  children: Child;
}): JSX.Element {
  const detailsId = `${props.id}-details`;
  const toneClass = TONE_CLASSES[props.tone ?? 'neutral'];
  return (
    <>
      {/* `type`: a chip inside the vote form must not submit it. */}
      <button type="button" id={props.id} class={toneClass} popovertarget={detailsId}>
        <span>{props.label}</span>
        {props.rowLabel === undefined ? null : (
          <span class="visually-hidden">{` · ${props.rowLabel}`}</span>
        )}
        <i aria-hidden="true">expand_more</i>
      </button>
      <div id={detailsId} class="chip-details" popover="auto">
        {props.title === undefined ? null : <p class="chip-details-title">{props.title}</p>}
        {props.children}
      </div>
    </>
  );
}

/** Lines without markers in a chip's popup, e.g. Matches. */
export function ChipDetailsList(props: { lines: readonly string[] }): JSX.Element {
  return (
    // `role`: WebKit drops the list semantics of a list without markers.
    <ul class="chip-details-list" role="list">
      {props.lines.map((line) => (
        <li>{line}</li>
      ))}
    </ul>
  );
}
