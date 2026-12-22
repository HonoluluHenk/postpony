import type { JSX } from 'hono/jsx/jsx-runtime';
import type { PostponementStatus } from '../../../lib/models';
import type { TranslateFn, TranslationKeys } from '../../../locales';
import { Chip } from '../../partials/chip';

const STATUS_KEYS: Record<PostponementStatus, TranslationKeys> = {
  Draft: 'status_draft',
  Voting: 'status_voting',
  Confirmed: 'status_confirmed',
};

type StatusRole = 'organizer' | 'opponent' | 'player';

/** What the reader can do next. Changes together with "How it works" (`workflow_*`). */
const STEPS = {
  organizer: {
    Draft: ['status_steps_organizer_draft'],
    Voting: [
      'status_steps_organizer_voting_1',
      'status_steps_organizer_voting_2',
      'status_steps_organizer_voting_3',
    ],
    Confirmed: ['status_steps_export', 'status_steps_organizer_confirmed_reopen'],
  },
  opponent: {
    Draft: ['status_steps_wait_for_dates'],
    Voting: [
      'status_steps_opponent_voting_1',
      'status_steps_opponent_voting_2',
      'status_steps_opponent_voting_3',
    ],
    Confirmed: ['status_steps_export'],
  },
  player: {
    Draft: ['status_steps_wait_for_dates'],
    Voting: ['status_steps_player_voting_1', 'status_steps_player_voting_2'],
    Confirmed: [],
  },
} as const satisfies Record<StatusRole, Record<PostponementStatus, readonly TranslationKeys[]>>;

/** Steps whose control is on the page only with a date (`dateOffered`). */
const NEEDS_DATE: ReadonlySet<TranslationKeys> = new Set<TranslationKeys>([
  'status_steps_opponent_voting_1',
  'status_steps_opponent_voting_3',
  'status_steps_player_voting_1',
  'status_steps_player_voting_2',
  'status_steps_export',
]);

export interface StatusChipProps {
  role: StatusRole;
  status: PostponementStatus;
  /** Draft after the Planning Window has ended: nobody can do anything. */
  planningWindowEnded: boolean;
  /** Voting: the reader sees a Proposed Date to act on. Confirmed: the calendar export is offered. */
  dateOffered: boolean;
  /** The join page's name step: the Player has to choose a name before voting. */
  choosingName?: boolean;
  t: TranslateFn;
}

function nextSteps(props: StatusChipProps): readonly TranslationKeys[] {
  if (props.status === 'Draft' && props.planningWindowEnded) {
    return [];
  }
  const steps: readonly TranslationKeys[] = STEPS[props.role][props.status];
  return steps
    .filter((key) => props.dateOffered || !NEEDS_DATE.has(key))
    .map((key) =>
      props.choosingName === true && key === 'status_steps_player_voting_1'
        ? 'status_steps_player_join'
        : key,
    );
}

/** The Status, opening to the reader's next steps; plain text when there are none. */
export function StatusChip(props: StatusChipProps): JSX.Element {
  const { t } = props;
  const label = t('status_label', { status: t(STATUS_KEYS[props.status]) });
  const steps = nextSteps(props);
  if (steps.length === 0) {
    return <span id="status-chip">{label}</span>;
  }
  const items = steps.map((key) => <li>{t(key)}</li>);
  return (
    <Chip id="status-chip" label={label} title={t('status_steps_title')}>
      {steps.length === 1 ? (
        steps.map((key) => <p>{t(key)}</p>)
      ) : props.status === 'Voting' ? (
        <ol class="chip-details-steps">{items}</ol>
      ) : (
        <ul class="chip-details-steps">{items}</ul>
      )}
    </Chip>
  );
}
