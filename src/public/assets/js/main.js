import { Spinner } from './spinner-module.js';
import {
  initThemeColor,
  initLanguage,
  initHtmx,
  initClipboard,
  initDeleteDialogs,
  initDisclosureButtons,
  initFocusManagement,
  initSortRadios,
  initVoteForm,
  initGeneratorTimePickers,
  initGeneratorDatePickers,
  initProposedDateTimePicker,
  initPersistedDetails,
  initGeneratorMemory,
  initTooltipDismiss,
} from './ui.js';

// The Spinner only registers listeners in its constructor and reads
// #global-spinner lazily, so it is safe to build before the DOM is ready. One
// instance is shared: initVoteForm shows it for a vote submit, initHtmx for
// HTMX requests.
const spinner = new Spinner();

// Delegated on document, so it needs no ready DOM. Wired here rather than in the
// load callback so a vote click that races the page's load event is never lost.
initVoteForm(spinner);

// Delegated on document too: an "Add dates" click right after the page appears
// must not depend on the load event having run.
initDisclosureButtons();

// Same for Delete and Copy: a slow image or font must not leave them dead.
initDeleteDialogs();
initClipboard();

// Delegated on document: Escape hides a visible tooltip (WCAG 1.4.13).
initTooltipDismiss();

// Registered before the load/pageshow events so the sort radio group is
// re-synced after Firefox's form-state restore on reload.
initSortRadios();

// Runs the full persisted-open/closed apply + the delegated toggle listener for
// `details[data-persist-details]` (the role instructions blocks). The module is
// deferred, so the DOM is parsed by the time this runs.
initPersistedDetails();

window.addEventListener('load', () => {
  initThemeColor();
  initLanguage();
  initHtmx(spinner);
  initFocusManagement();
  initProposedDateTimePicker();
  initGeneratorTimePickers();
  initGeneratorDatePickers();
  initGeneratorMemory();
});
