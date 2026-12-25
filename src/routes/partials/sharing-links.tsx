import type { JSX } from 'hono/jsx/jsx-runtime';
import type { TranslateFn } from '../../locales';
import { controlNameWithDate } from './control-with-date';

export interface SharingLink {
  href: string;
  /** Names whom the link is for ("Opponent captain link (Thun)"). */
  label: string;
}

/**
 * The Sharing row (docs/ux-guidelines.md): each link named for whom it is for,
 * with a copy button named after its link. Shared by the Organizer page and the
 * Opponent Captain page's Confirmed view.
 */
export function SharingLinks(props: {
  links: readonly SharingLink[];
  t: TranslateFn;
}): JSX.Element {
  return (
    // Not boosted: the target pages have their own head, which a boosted swap of <main> would not bring along.
    <div class="invite" hx-boost:inherited="false">
      {props.links.map((link) => (
        <span key={link.href}>
          <a href={link.href}>{link.label}</a>
          <button
            class="copy-btn"
            data-copy={link.href}
            data-copied-label={props.t('copied_to_clipboard')}
            aria-label={controlNameWithDate(props.t, 'copy_to_clipboard', link.label)}
            type="button"
          >
            <i aria-hidden="true">content_copy</i>
          </button>
        </span>
      ))}
    </div>
  );
}
