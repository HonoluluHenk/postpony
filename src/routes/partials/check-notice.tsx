import type { JSX } from 'hono/jsx/jsx-runtime';
import type { Postponement } from '../../lib/models';
import type { TranslateFn, TranslationKeys } from '../../locales';

/**
 * What a captain page says once, in the response to the request whose schedule check
 * failed, or kept the Venue Occupancy counts of an earlier one. Nothing is stored for
 * it, so a reload shows no notice (ADR-0035).
 */
export type CheckNotice = 'check-failed' | 'refresh-failed' | 'occupancy-kept';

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

/** The notices of a failed re-check, the only ones the opponent page has. */
export type FailedRecheckNotice = Extract<CheckNotice, 'check-failed' | 'refresh-failed'>;

/** The notice of a failed re-check: "showing the previous results" only when there are some. */
export function failedRecheckNotice(session: Postponement): FailedRecheckNotice {
  return session.proposedDates.some((pd) => pd.clashes !== undefined)
    ? 'refresh-failed'
    : 'check-failed';
}
