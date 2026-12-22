import type { JSX } from 'hono/jsx/jsx-runtime';
import { type Clash, type DateClashes, scheduleResult } from '../../lib/clashes';
import { type Postponement, type Team, TEAMS } from '../../lib/models';
import { teamName } from '../../lib/postponement';
import type { AppLocale, TranslateFn } from '../../locales';
import { gameLine } from '../edit/id/proposed-dates-section';
import { Chip } from './chip';

/**
 * A Proposed Date's team schedule result, both teams in one chip: the number of
 * Clashes, "No other matches", or "Schedule not checked". Its popup names what is
 * known per team. Shared by the Organizer and Opponent Captain pages.
 */
export function ScheduleChip(props: {
  dateId: string;
  dateLabel: string;
  clashes: DateClashes | undefined;
  teams: Pick<Postponement, 'homeTeam' | 'guestTeam'>;
  /** The teams whose missing result the page's own refresh button would deliver; empty without the button. */
  refreshFills: readonly Team[];
  t: TranslateFn;
  locale: AppLocale;
}): JSX.Element {
  const { clashes, t, locale } = props;
  const missing = TEAMS.filter((team) => clashes?.[team] === undefined);
  const nothingKnown = missing.length === TEAMS.length;
  const refreshHelps = missing.some((team) => props.refreshFills.includes(team));
  const { label, tone } = chipFace(clashes, t);
  if (nothingKnown && !refreshHelps) {
    return <span class="chip-text">{label}</span>;
  }
  return (
    <Chip
      id={`schedule-${props.dateId}`}
      label={label}
      rowLabel={props.dateLabel}
      tone={tone}
      title={nothingKnown ? undefined : t('clash_details_title')}
    >
      {nothingKnown ? (
        <p>{t('check_no_result')}</p>
      ) : (
        TEAMS.map((team) => (
          <div class="chip-details-team">
            <p>{teamName(props.teams, team, t)}</p>
            <TeamResult clashes={clashes?.[team]} t={t} locale={locale} />
          </div>
        ))
      )}
      {refreshHelps ? <p>{t('check_next_step')}</p> : null}
    </Chip>
  );
}

function chipFace(
  clashes: DateClashes | undefined,
  t: TranslateFn,
): { label: string; tone: 'neutral' | 'clean' | 'error' } {
  const result = scheduleResult(clashes);
  switch (result.state) {
    case 'clash':
      return {
        label:
          result.count === 1
            ? t('clash_count_one')
            : t('clash_count', { count: String(result.count) }),
        tone: 'error',
      };
    case 'clear':
      return { label: t('clash_check_clean'), tone: 'clean' };
    case 'not-checked':
      return { label: t('clash_check_not_checked'), tone: 'neutral' };
  }
}

/** One team's lines in the popup; `undefined` was never checked. */
function TeamResult(props: {
  clashes: readonly Clash[] | undefined;
  t: TranslateFn;
  locale: AppLocale;
}): JSX.Element {
  const { clashes, t, locale } = props;
  if (clashes === undefined) {
    return <p>{t('clash_team_not_checked')}</p>;
  }
  if (clashes.length === 0) {
    return <p>{t('clash_check_clean')}</p>;
  }
  return (
    // `role`: WebKit drops the list semantics of a list without markers.
    <ul class="chip-details-list" role="list">
      {clashes.map((clash) => (
        <li>{gameLine(clash, locale, t)}</li>
      ))}
    </ul>
  );
}
