import type { JSX } from 'hono/jsx/jsx-runtime';
import { HxPartial } from './hx-partial';

export interface StatusAnnouncementProps {
  message?: string | undefined;
}

/**
 * The shared visually-hidden `role="status"` element for short outcome
 * announcements. The full page always carries it (empty without a message).
 */
export function StatusAnnouncement(props: StatusAnnouncementProps): JSX.Element {
  return (
    <p id="clipboard-status" class="visually-hidden" role="status">
      {props.message ?? ''}
    </p>
  );
}

/**
 * The announcement in an answer to an HTMX request. Without a message it sends
 * nothing: errors keep using the error container instead.
 */
export function StatusAnnouncementPartial(props: StatusAnnouncementProps): JSX.Element | null {
  return props.message ? (
    <HxPartial target="clipboard-status">
      <StatusAnnouncement message={props.message} />
    </HxPartial>
  ) : null;
}
