import type { JSX } from 'hono/jsx/jsx-runtime';
import type { TranslateFn } from '../../locales';

/**
 * Confirmed: the confirmed date leads the page (its h1), so the list keeps only
 * the other dates, as history in a closed disclosure; none when only the
 * confirmed date exists. Shared by the Organizer and Opponent Captain pages,
 * each rendering its own rows.
 */
export function ConfirmedHistory<
  Row extends {
    id: string;
  },
>(props: {
  id: string;
  t: TranslateFn;
  rows: Row[];
  confirmedId?: string | undefined;
  renderRows: (rows: Row[]) => JSX.Element;
}): JSX.Element | null {
  const otherDates = props.rows.filter((row) => row.id !== props.confirmedId);
  if (otherDates.length === 0) {
    return null;
  }
  return (
    <details id={props.id} class="edit-section dates-list">
      <summary>
        <h2>{props.t('other_proposed_dates')}</h2>
      </summary>
      {props.renderRows(otherDates)}
    </details>
  );
}
