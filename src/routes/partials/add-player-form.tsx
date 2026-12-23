import type { JSX } from 'hono/jsx/jsx-runtime';
import type { Team } from '../../lib/models';
import type { TranslateFn } from '../../locales';

export interface AddPlayerFormProps {
  /** The players POST URL (password included). */
  action: string;
  /** The HTMX swap target the POST re-renders. */
  target: string;
  inputId: string;
  t: TranslateFn;
  /** The Organizer's form posts the team; the Opponent Captain's server side knows it. */
  teamId?: Team;
  /** Id of the heading that names the form. */
  labelledBy?: string;
  /** The rejected name and its message after a failed submit. */
  value?: string | undefined;
  error?: string | undefined;
}

/** The add-player field and button, shared by the Organizer's "Players" and the Opponent Captain's roster. */
export function AddPlayerForm(props: AddPlayerFormProps): JSX.Element {
  const invalid = props.error !== undefined;
  const errorId = `${props.inputId}-error`;
  return (
    <form
      hx-post={props.action}
      hx-target={props.target}
      class="add-player-form"
      aria-labelledby={props.labelledBy}
    >
      {props.teamId ? <input type="hidden" name="teamId" value={props.teamId} /> : null}
      <div class={`field label border${invalid ? ' invalid' : ''}`}>
        <input
          type="text"
          id={props.inputId}
          name="playerName"
          value={invalid ? props.value : undefined}
          required={!invalid}
          autocomplete="off"
          aria-invalid={invalid ? 'true' : undefined}
          aria-describedby={invalid ? errorId : undefined}
        />
        <label for={props.inputId}>{props.t('new_player_name')}</label>
        {invalid ? (
          <span id={errorId} class="error" role="alert">
            {props.error}
          </span>
        ) : null}
      </div>
      {/* The id lets htmx return the focus to the button after the swap. */}
      <button type="submit" id={`${props.inputId}-submit`} class="button border">
        {props.t('add_player')}
      </button>
    </form>
  );
}
