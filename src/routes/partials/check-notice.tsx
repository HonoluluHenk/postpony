import type { JSX } from 'hono/jsx/jsx-runtime';
import type { CheckNotice } from '../../lib/schedule-check';
import type { TranslateFn, TranslationKeys } from '../../locales';

const CHECK_NOTICE_TEXT = {
  'check-failed': 'clash_check_failed',
  'refresh-failed': 'clash_check_refresh_failed',
  'occupancy-kept': 'venue_occupancy_refresh_failed',
} as const satisfies Record<CheckNotice, TranslationKeys>;

/** The notice under the list actions of both captain pages. */
export function CheckNoticeAlert(props: {
  notice: CheckNotice | undefined;
  t: TranslateFn;
}): JSX.Element | null {
  return props.notice === undefined ? null : (
    <p class="error-text mt-2" role="alert">
      {props.t(CHECK_NOTICE_TEXT[props.notice])}
    </p>
  );
}
