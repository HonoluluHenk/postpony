import type { JSX } from 'hono/jsx/jsx-runtime';
import { raw } from 'hono/utils/html';
import type { PostponementStatus } from '../../lib/models';
import type { TranslateFn } from '../../locales';

export interface WorkflowInstructionsProps {
  /** Element id — one instructions block per page. */
  id: string;
  /** localStorage key under which the user's own open/closed choice is kept. */
  storageKey: string;
  heading: string;
  steps: string[];
  /** Server default; a stored choice overrides it (ui.js `initPersistedDetails`). */
  open: boolean;
  /** Optional explanatory tip rendered after the step list. */
  tip?: string;
  /** Replaces the steps (the caller passes it once a date is confirmed). */
  confirmedNote?: string | undefined;
  /** Out-of-band re-render for status-changing swaps (confirm/reopen). */
  isOob?: boolean | undefined;
  /** Rendered but hidden, so an OOB swap can still replace it. */
  hidden?: boolean;
}

/**
 * Role instructions for the organizer / opponent captain pages: a native
 * "How it works" disclosure describing the postponement workflow, or a single
 * closing note once a date is confirmed (when `confirmedNote` is given).
 */
export function WorkflowInstructions(props: WorkflowInstructionsProps): JSX.Element {
  return (
    <details
      id={props.id}
      class="side-block workflow-instructions"
      data-persist-details={props.storageKey}
      hx-swap-oob={props.isOob ? 'true' : undefined}
      open={props.open}
      hidden={props.hidden}
    >
      <summary>{props.heading}</summary>
      {props.confirmedNote ? (
        <p class="mt-2">{props.confirmedNote}</p>
      ) : (
        <>
          <ol class="list mt-2">
            {props.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          {/* Locale strings are our own literals, so raw() cannot carry
            user-typed HTML — same as the vote description. */}
          {props.tip ? <p class="mt-2">{raw(props.tip)}</p> : null}
        </>
      )}
    </details>
  );
}

/**
 * The organizer page's "How it works". One definition of the step list is
 * shared by the initial edit page and the OOB re-render that status-changing
 * swaps ship, so the default follows the status: open in Draft, closed after.
 */
export function OrganizerWorkflowInstructions(props: {
  t: TranslateFn;
  status: PostponementStatus;
  isOob?: boolean;
  /** Draft after the Planning Window has ended: none of the steps can be done. */
  planningWindowEnded?: boolean;
}): JSX.Element {
  return (
    <WorkflowInstructions
      id="organizer-workflow"
      // A new key: the old `postpony-workflow-organizer` holds values stored by
      // a `toggle` on page load, not by the organizer, so it must not win.
      storageKey="postpony-how-it-works"
      heading={props.t('workflow_heading')}
      steps={[
        props.t('workflow_organizer_step1'),
        props.t('workflow_organizer_step2'),
        props.t('workflow_organizer_step3'),
        props.t('workflow_organizer_step4'),
        props.t('workflow_organizer_step5'),
      ]}
      open={props.status === 'Draft'}
      isOob={props.isOob}
      hidden={props.status === 'Draft' && props.planningWindowEnded === true}
    />
  );
}
