/**
 * Pure function: decides whether to redirect for language sync.
 * @param {string} queryString - Full search string from URL
 * @param {string} path - Current pathname
 * @param {string} currentLang - Document's lang attribute
 * @param {string|null} storedLang - Value from localStorage
 * @returns {string|null} Redirect URL or null if no redirect needed
 */
export function decideLanguageRedirect(queryString, path, currentLang, storedLang) {
  if (!storedLang || storedLang === currentLang) return null;
  if (queryString.includes('lang=')) return null;
  return path + '?lang=' + storedLang;
}

/**
 * Shows the spinner while at least one htmx request runs. A plain on/off is not
 * enough: when a request replaces a running one, htmx reports the end of the
 * aborted one after the start of the new one. `htmx:finally:request` fires however
 * a request ends (answer, network failure, abort, timeout).
 * A request whose element names its own indicator (`hx-indicator`) shows that one
 * instead; htmx counts and hides it.
 * @param {import('./spinner-module.js').Spinner} spinner
 */
export function initRequestSpinner(spinner) {
  const running = new Set();
  document.addEventListener('htmx:before:request', (event) => {
    // Not `event.target`: htmx reports a queued request on the document when the answer
    // before it has replaced the element.
    const { ctx } = event.detail;
    if (ctx.sourceElement.matches('[hx-indicator]')) return;
    running.add(ctx);
    spinner.show();
  });
  document.addEventListener('htmx:finally:request', (event) => {
    if (running.delete(event.detail.ctx) && running.size === 0) spinner.hide();
  });
}

/**
 * Says so when a request got no answer (connection lost or timeout): a change was not
 * saved, a followed link or a new sort order could not be loaded.
 * An error answer brings its own message. The layout carries the texts.
 */
export function initNoAnswerMessage() {
  // Firefox and WebKit end the running requests as soon as the user leaves, long before
  // the next page shows (measured); that is no failure. `beforeunload` also fires for a
  // download, where the page stays: the next request proves that it did.
  // ponytail: a request still running when a download starts ends without a message there;
  // upgrade: show it after a delay when the page is still here.
  let leaving = false;
  // The user waits only for the page or sort order they asked for last. Each link and
  // the sort control have their own request queues in htmx, so an older request can keep running.
  let newestLoad;
  window.addEventListener('beforeunload', () => {
    leaving = true;
  });
  document.addEventListener('htmx:before:request', (event) => {
    leaving = false;
    if (isLoad(event.detail.ctx)) newestLoad = event.detail.ctx;
  });

  document.addEventListener('htmx:error', (event) => {
    // htmx reports exceptions here too: without a request, or after the answer was read.
    // It does not report a request that a newer one replaced.
    const { ctx } = event.detail;
    if (leaving || !ctx || ctx.text !== undefined) return;
    if (isLoad(ctx) && ctx !== newestLoad) return;
    // Everything outside an open modal dialog is hidden from screen readers.
    document.querySelector('dialog[open]')?.close();
    const templateId = isLoad(ctx) ? 'page-not-loaded' : 'change-not-saved';
    const message = document.getElementById(templateId).content.cloneNode(true);
    const container = document.getElementById('error-container');
    container.replaceChildren(message);
    keepSetAllClear(ctx.sourceElement, container.firstElementChild);
    if (isLoad(ctx)) undoSortChoice();
  });
}

/**
 * A press on an error that lies over the page closes it: it may cover the control to use
 * again, such as the header logo. By keyboard that control stays in reach.
 */
export function initErrorDismiss() {
  document.addEventListener('click', (event) => {
    const alert = event.target.closest('#error-container > :not(.part-of-page)');
    if (!alert) return;
    alert.remove();
    document.getElementById('vote-region')?.style.removeProperty('--page-alert-height');
  });
}

/**
 * The user waits for a page or a list: a followed link, a new sort order, or a form whose
 * answer is the next page ("Select" in the wizard).
 */
function isLoad(ctx) {
  return ctx.request.method === 'GET' || ctx.target?.id === 'main-content';
}

/**
 * The list kept its order. The focus goes back with the selection: from an option that is
 * not selected, the same arrow key would not choose the new order again.
 */
function undoSortChoice() {
  resyncSortRadios();
  document.activeElement
    .closest('.sort-control')
    ?.querySelector('input:checked')
    .focus({ preventScroll: true });
}

/**
 * On a scrolled vote page the alert and the "Set all" bar stick to the same place. When
 * "Set all" failed, its bar sticks below the alert, so its buttons can be pressed again.
 * When a single choice failed it stays: both together could cover that choice. The next
 * saved Vote brings a new region.
 */
function keepSetAllClear(failed, alert) {
  const bar = document.querySelector('.vote-set-all');
  if (!bar) return;
  // Placed by `.vote-set-all` (schedule.css); an empty value removes the property.
  const height = failed.contains(bar) ? `${alert.offsetHeight}px` : '';
  // On the region, not the bar: the vote options keep clear of both.
  document.getElementById('vote-region')?.style.setProperty('--page-alert-height', height);
}

/**
 * Removes the page snapshots that PostPony's former htmx version left in this
 * browser: their URLs carry Captain and Player Passwords.
 */
export function removeOldPageSnapshots() {
  // ponytail: cleans up after the old version only; delete this function after 2027-12-31.
  localStorage.removeItem('htmx-history-cache');
}

/**
 * Copies the --theme-color design token into the theme-color meta, so the
 * surface hex lives in one place (the token files) instead of the layout.
 */
export function initThemeColor() {
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta === null) return;
  const value = getComputedStyle(document.body).getPropertyValue('--theme-color').trim();
  if (value !== '') meta.content = value;
}

/**
 * Handles language persistence using localStorage and URL parameters.
 */
export function initLanguage() {
  const urlParams = new URLSearchParams(window.location.search);
  const queryLang = urlParams.get('lang');
  const supportedLocales = ['de-CH', 'fr-CH', 'it-CH', 'en-US'];

  if (queryLang && supportedLocales.includes(queryLang)) {
    localStorage.setItem('lang', queryLang);
  }

  const currentLang = document.documentElement.lang;
  const storedLang = localStorage.getItem('lang');
  const redirect = decideLanguageRedirect(
    window.location.search,
    window.location.pathname,
    currentLang,
    storedLang,
  );
  if (redirect) {
    window.location.href = redirect;
  }
}

/**
 * Handles click-to-copy for [data-copy] buttons: writes the link to the
 * clipboard, swaps the icon to a check, and announces the localized "copied"
 * label via the shared visually-hidden `role="status"` element for ~2 s.
 */
export function initClipboard() {
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-copy]');
    if (!btn) return;
    navigator.clipboard.writeText(btn.dataset.copy);

    const status = document.getElementById('clipboard-status');
    if (status && btn.dataset.copiedLabel) {
      status.textContent = btn.dataset.copiedLabel;
      setTimeout(() => {
        status.textContent = '';
      }, 2000);
    }

    const icon = btn.querySelector('i');
    if (icon) {
      const original = icon.textContent;
      icon.textContent = 'check';
      setTimeout(() => {
        icon.textContent = original;
      }, 2000);
    }
  });
}

// Generalised air-datepicker lifecycle: a page hosts up to eight pickers — the
// single Proposed Date picker plus one time-only picker per generator weekday
// row. Instances are keyed by their input element; every HTMX swap both prunes
// pickers whose input left the DOM and re-mounts re-rendered inputs, so no
// stale instance survives and a live input is never bound by two pickers.
const pickerInstances = new Map();

/**
 * Resolves the active air-datepicker locale from the document language.
 * Returns null when the vendored bundle is absent so callers can no-op.
 * @returns {object|null}
 */
function resolvePickerLocale() {
  if (typeof AirDatepicker === 'undefined') return null;
  const locales = window.AirDatepickerLocale || {};
  return locales[document.documentElement.lang] || locales['de-CH'] || null;
}

/**
 * Destroys instances whose input left the DOM (no stale instance survives an
 * HTMX partial swap; detached inputs are never re-queued).
 */
function pruneDetachedPickers() {
  for (const [input, agent] of pickerInstances) {
    if (!input.isConnected) {
      agent.destroy();
      pickerInstances.delete(input);
    }
  }
}

/**
 * Mounts one air-datepicker on `input`, wired to open only via the explicit
 * `button` (never on focus) and to keep the field a plain text input. A
 * re-mount of the same input destroys the previous instance first, so repeated
 * init calls leave exactly one live picker per input.
 * @param {HTMLInputElement} input
 * @param {HTMLButtonElement|null} button
 * @param {object} options
 */
function mountPicker(input, button, options) {
  pickerInstances.get(input)?.destroy();
  pickerInstances.delete(input);

  let picker = null;
  const agent = {
    isOpen: () => Boolean(picker?.visible),
    /** A press here belongs to the picker: on itself, its field or its button. */
    owns: (target) =>
      [picker?.$datepicker, input, button].some((element) => element?.contains(target)),
    show() {
      openPickers().forEach((other) => other.hide());
      picker?.show();
    },
    hide() {
      // Hiding a hidden picker makes the vendor remove its DOM twice, which throws.
      if (agent.isOpen()) picker.hide();
    },
    /** Hides the picker and keeps the focus where the user works. */
    close() {
      const focused = document.activeElement;
      const onPicker = focused === document.body || picker.$datepicker.contains(focused);
      agent.hide();
      // The vendor's hide() blurs the field, so a user who was typing there gets it back.
      (onPicker ? button : focused).focus({ preventScroll: true });
    },
    destroy() {
      picker?.destroy();
      picker = null;
    },
  };

  /** A day is the whole choice, unless the time is still to choose. */
  function closeAfterPick() {
    if (options.timepicker || !agent.isOpen()) return;
    agent.hide();
    button?.focus({ preventScroll: true });
  }

  const build = (selectedDates) =>
    new AirDatepicker(input, {
      ...options,
      // The vendor default deselects on a second click, so confirming the
      // prefilled day (From opens on the Planning Window's first day) emptied the field.
      toggleSelected: false,
      onShow: () => patchTimeSliderLabels(picker),
      onSelect: closeAfterPick,
      selectedDates,
    });
  try {
    // A date picker gets the value parsed in the locale's token order; handing
    // it the string lets `Date` read 11.02.2027 as November 2.
    const selected = options.dateFormat
      ? parsePickerDate(input.value, options.dateFormat)
      : input.value;
    // A refused value outside the bounds would open the calendar on a month with nothing to pick.
    const outOfBounds =
      selected instanceof Date
      && ((options.minDate && selected < options.minDate)
        || (options.maxDate && selected > options.maxDate));
    picker = build(selected && !outOfBounds ? [selected] : []);
  } catch {
    // ponytail: an unparseable echoed value (validation error) must not kill
    // the picker; retry without a selection so it still opens for picking.
    picker = build([]);
  }
  // The vendor reports no selection when the day was selected already.
  picker.$datepicker?.addEventListener('click', (event) => {
    if (event.target.closest('.-day-.-selected-')) closeAfterPick();
  });

  if (button) {
    // A press inside the picker leaves the focus in the field. Losing it closes the
    // picker (vendor), and the click would then open it again instead of closing it.
    button.onmousedown = (e) => {
      if (agent.isOpen()) e.preventDefault();
    };
    button.onclick = (e) => {
      e.preventDefault();
      if (!agent.isOpen()) {
        agent.show();
        return;
      }
      agent.hide();
      button.focus({ preventScroll: true });
    };
  }
  pickerInstances.set(input, agent);
}

/**
 * Parses a field's locale token value (`dd.MM.yyyy[ HH:mm]` or
 * `MM/dd/yyyy[ hh:mm aa]`) into a local Date, mirroring the server grammar.
 * Returns undefined for an empty, unparseable or impossible value.
 * @param {string} value
 * @param {string} dateFormat - the locale's date tokens; day-first when it starts with `dd`
 * @returns {Date | undefined}
 */
// ponytail: a hand copy of the server grammar (`parseLocaleDateTime` in temporal-utils.ts),
// so a new format means editing both; upgrade: serve the grammar from one shared module.
function parsePickerDate(value, dateFormat) {
  const [datePart = '', ...timeParts] = value.trim().split(/\s+/);
  const match = /^(\d{1,2})[./](\d{1,2})[./](\d{4})$/.exec(datePart);
  if (!match) return undefined;
  const [first, second, year] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const [day, month] = dateFormat.startsWith('dd') ? [first, second] : [second, first];
  const time =
    timeParts.length > 0 ? parseTimeToken(timeParts.join(' '), resolveClock24()) : { h: 0, m: 0 };
  if (!time) return undefined;
  const date = new Date(year, month - 1, day, time.h, time.m);
  return date.getMonth() === month - 1 && date.getDate() === day ? date : undefined;
}

/**
 * A `data-*` ISO date (`yyyy-MM-dd`) as a local Date at the given time of day.
 * @param {string | undefined} isoDate
 * @param {number} hours
 * @param {number} minutes
 * @returns {Date | undefined} undefined without a value
 */
function isoDayAt(isoDate, hours, minutes) {
  const [year, month, day] = (isoDate ?? '').split('-').map(Number);
  return day ? new Date(year, month - 1, day, hours, minutes) : undefined;
}

/**
 * Progressively enhances an input with an air-datepicker calendar. The picker
 * opens only via the explicit calendar button (never on focus) and writes the
 * locale's token format. `showTime` controls whether a time picker is included
 * (datetime mode) or omitted (date-only mode, ready for From/To fields).
 * @param {HTMLInputElement} input
 * @param {HTMLButtonElement|null} button
 * @param {{ showTime?: boolean }} [config]
 */
export function initDatePicker(input, button, config) {
  const locale = resolvePickerLocale();
  if (!input || !locale) return;
  pruneDetachedPickers();
  const showTime = config?.showTime ?? false;
  // `data-min-date`/`data-max-date` (ISO dates) bound the calendar; both end days stay pickable whole.
  const minDate = isoDayAt(input.dataset.minDate, 0, 0);
  const maxDate = isoDayAt(input.dataset.maxDate, 23, 59);

  mountPicker(input, button, {
    locale,
    dateFormat: locale.dateFormat,
    ...(showTime
      ? { timeFormat: locale.timeFormat, dateTimeSeparator: ' ', timepicker: true, minutesStep: 15 }
      : {}),
    // ponytail: a never-fired event keeps the picker closed until the explicit
    // button calls show(); `''` would also work but the string event is clearer.
    showEvent: 'adp-never-fire',
    position: 'top center',
    // The vendor default wraps the year in <i>, which BeerCSS renders in the icon font.
    navTitles: { days: 'MMMM yyyy' },
    ...(minDate ? { minDate } : {}),
    ...(maxDate ? { maxDate } : {}),
  });
}

/**
 * Progressively enhances the proposed-date input with air-datepicker. The
 * picker is opened only via the explicit calendar button, never on focus, and
 * writes the locale's token format, which matches the input placeholder and
 * the server grammar, e.g. `02.08.2026 20:00` or `08/02/2026 08:00 pm`.
 */
export function initProposedDateTimePicker() {
  initDatePicker(
    document.getElementById('proposedDateTime'),
    document.getElementById('proposedDateTimePicker'),
    { showTime: true },
  );
}

/**
 * Progressively enhances every weekday row of the Proposed Dates Generator
 * with a time-only air-datepicker (`onlyTimepicker` → no date view). The picker
 * opens only via each row's button, steps minutes in 15-minute increments, and
 * writes the locale's time token (`HH:mm` / `hh:mm aa`) into the row input —
 * which matches the row's placeholder, leaving typed off-grid values untouched.
 */
export function initGeneratorTimePickers() {
  const locale = resolvePickerLocale();
  if (!locale) return;
  pruneDetachedPickers();

  // The generator's fixed Monday–Sunday grid; one time-only picker per row.
  const defaultTime = new Date();
  defaultTime.setHours(20, 0, 0, 0);
  document.querySelectorAll('input[name="time[]"]').forEach((input) => {
    mountPicker(input, document.getElementById(`${input.id}-picker`), {
      locale,
      // onlyTimepicker hides the date view but does NOT build the time
      // sliders by itself — the vendor gates _addTimepicker() on `timepicker`.
      timepicker: true,
      onlyTimepicker: true,
      timeFormat: locale.timeFormat,
      // Quarter-hour increments on the minute slider; hoursStep keeps the
      // vendor default of 1.
      minutesStep: 15,
      // The sliders seed from viewDate (= startDate) when nothing is
      // selected, so an empty row opens at the evening default (20:00)
      // instead of the wall clock. startDate never writes into the field.
      startDate: defaultTime,
      showEvent: 'adp-never-fire',
      // Centred on the narrow field, it would start left of a 320 px screen.
      position: 'top left',
    });
  });
}

/**
 * Progressively enhances the generator's From and To date fields with a
 * date-only air-datepicker each (no time picker). Each picker opens only via
 * its own explicit calendar button, never on input focus, and writes the
 * locale's date tokens into the field — matching the field placeholder and the
 * server's locale-aware date-only grammar. The fields stay free-form text
 * inputs, so a picker is a pure enhancement.
 */
export function initGeneratorDatePickers() {
  const locale = resolvePickerLocale();
  if (!locale) return;
  pruneDetachedPickers();

  [
    ['fromDate', 'fromDate-picker'],
    ['toDate', 'toDate-picker'],
  ].forEach(([inputId, buttonId]) => {
    const input = document.getElementById(inputId);
    if (!input) return;
    initDatePicker(input, document.getElementById(buttonId), { showTime: false });
  });
}

function openPickers() {
  return [...pickerInstances.values()].filter((agent) => agent.isOpen());
}

/**
 * Closes an open picker on Escape and on a press outside it. The vendor listens only on
 * the field, for blur and (not in a time-only picker) Escape, but here the button opens
 * the picker and keeps the focus. Delegated on `document`, so re-mounted pickers work too.
 */
export function initPickerClose() {
  // Capture: before the vendor's own Escape, which would drop the focus from the field.
  document.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Escape') return;
      // A dialog or chip popup lies over the page: this Escape closes that one.
      if (document.querySelector('dialog[open], :popover-open')) return;
      openPickers().forEach((agent) => agent.close());
    },
    true,
  );

  // Where the press starts decides, so a slider may be dragged past the picker's edge. It
  // closes on release: a touch that scrolls the page ends in `pointercancel` and closes nothing.
  let pressedOutside = [];
  document.addEventListener(
    'pointerdown',
    (event) => {
      pressedOutside = openPickers().filter((agent) => !agent.owns(event.target));
    },
    true,
  );
  document.addEventListener(
    'pointerup',
    () => pressedOutside.forEach((agent) => agent.hide()),
    true,
  );
}

// ponytail: air-datepicker ships no ARIA labels on its time sliders; patch
// them with localized names so axe (and screen readers) see labelled fields.
// The picker builds its DOM lazily on first show, hence this runs per open. The
// full datetime picker and every time-only picker expose the same two ranges.
function patchTimeSliderLabels(picker) {
  if (!picker) return;
  const locale = picker.opts.locale;
  const sliderLabels = [locale.hours, locale.minutes];
  picker.$datepicker.querySelectorAll('input[type="range"]').forEach((slider, i) => {
    slider.setAttribute('aria-label', sliderLabels[i] ?? '');
  });
}

/**
 * Opens a `<dialog>` from a `[data-open-dialog]` trigger. Delegated on
 * `document`, so it survives HTMX swaps that re-render the proposed-date list
 * (each item carries its own delete-confirmation dialog).
 */
export function initDeleteDialogs() {
  document.addEventListener('click', (event) => {
    const trigger = event.target.closest('[data-open-dialog]');
    if (trigger) {
      const dialog = document.getElementById(trigger.dataset.openDialog);
      if (dialog && typeof dialog.showModal === 'function') {
        dialog.showModal();
        return;
      }
    }
    const dismiss = event.target.closest('[data-dismiss-dialog]');
    if (dismiss) {
      const dialog = dismiss.closest('dialog');
      if (dialog && typeof dialog.close === 'function') {
        dialog.close();
      }
    }
  });
}

/**
 * Disclosure buttons (`button[aria-expanded][aria-controls]`, e.g. "Add dates"):
 * a click shows or hides the controlled panel; opening moves focus to the
 * panel's first field. Delegated on `document`, so swapped-in buttons work too.
 */
export function initDisclosureButtons() {
  // ponytail: claims every `button[aria-expanded][aria-controls]` on the page; a
  // widget that toggles itself (a menu, a combobox) would need an opt-out
  // attribute such as `data-disclosure` on the buttons this handles.
  document.addEventListener('click', (event) => {
    const button = event.target.closest('button[aria-expanded][aria-controls]');
    const panel = button && document.getElementById(button.getAttribute('aria-controls'));
    if (!panel) return;
    const open = button.getAttribute('aria-expanded') !== 'true';
    button.setAttribute('aria-expanded', String(open));
    panel.hidden = !open;
    if (open) panel.querySelector('input:not([type="hidden"]), select, textarea')?.focus();
  });
}

/** The choices of the vote form in the form a save sends them. */
function chosenVotes(form) {
  return new URLSearchParams(new FormData(form)).toString();
}

/** Whether a save was refused or got no answer; `save` is its htmx context. */
function hasFailed(save) {
  return save.status.startsWith('error') || save.response?.status >= 400;
}

/** Whether the vote form shows other choices than the ones `save` sent. */
function hasChangedSince(save, form) {
  return chosenVotes(form) !== save.request.body.toString();
}

/**
 * Saves the choice on the vote form that htmx cannot know about. htmx saves every
 * change by itself (`hx-trigger` in vote.tsx); it misses a choice still waiting in
 * the trigger delay when the page or the form goes away, one made before it wired the
 * form, and an unsaved option that is picked again.
 */
export function initSaveVoteOnLeaveAndStart() {
  // The htmx context of the newest save the vote form has sent.
  let lastSave;
  document.addEventListener('htmx:before:request', (event) => {
    const { ctx } = event.detail;
    if (ctx.sourceElement.id === 'vote-form') lastSave = ctx;
  });

  // Whether the server lacks the form's choices. Once the form has sent a save, that
  // save counts, not the rendering: the server may hold it although its answer is
  // still running, was not shown or got lost.
  const isUnsaved = (form) => {
    if (lastSave?.sourceElement !== form) {
      return [...form.querySelectorAll('input[type="radio"]')].some(
        (radio) => radio.checked !== radio.defaultChecked,
      );
    }
    return hasFailed(lastSave) || hasChangedSince(lastSave, form);
  };

  // Picking the selected option again fires no `change`, so htmx would not save it after its
  // save or a "Set all" has failed. It goes through the same trigger as every other choice:
  // when the browser fires a `change` too, the trigger delay makes one save of both.
  document.addEventListener('click', (event) => {
    const option = event.target;
    if (!option.matches('#vote-form [type="radio"]') || !isUnsaved(option.form)) return;
    option.dispatchEvent(new Event('change', { bubbles: true }));
  });

  // "Set all" locks the options while it saves and wins over them.
  const needsSave = (form) => form?.matches(':has(input[type="radio"]:enabled)') && isUnsaved(form);

  // ponytail: htmx 4 has no hook for a save still waiting in a trigger delay. A
  // beacon outlives the page; it is the form's native POST, nobody reads the answer.
  // Upgrade: delete this once htmx can send a waiting trigger at once.
  const saveOnLeave = (form) => {
    if (needsSave(form)) navigator.sendBeacon(form.action, new URLSearchParams(new FormData(form)));
  };
  window.addEventListener('pagehide', () => saveOnLeave(document.getElementById('vote-form')));
  // A link that htmx follows swaps the form away, with its waiting trigger and no `pagehide`.
  // The new content is in the page by then, so the form comes from the event.
  document.addEventListener('htmx:before:cleanup', (event) => {
    if (event.target.id === 'vote-form') saveOnLeave(event.target);
  });

  // DOMContentLoaded, because htmx wires the form only then. The form's
  // autocomplete="off" keeps a browser from restoring older choices on reload,
  // which would look the same here.
  document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('vote-form');
    if (needsSave(form)) form.requestSubmit();
  });
}

/**
 * Makes the newest action on the vote page win: the answer to an earlier save does
 * not drop a choice still waiting in the vote form's trigger delay, and a "Set all" sent
 * after that choice overrules it for good, also when the "Set all" fails.
 * Delegated on `document`, so a swapped-in form works too.
 */
export function initNewestVoteWins() {
  // ponytail: htmx 4 drops a waiting trigger with the form that a swap replaces, and has
  // no attribute against it. The answer to an older save is not shown: the waiting
  // choice sends the whole form and brings the newer page. Upgrade: delete this once
  // a waiting trigger survives the swap of its element.
  document.addEventListener('htmx:before:swap', (event) => {
    const save = event.detail.ctx;
    const { sourceElement: form, target } = save;
    // An error answer goes to the error container and leaves the form in place.
    if (form.id !== 'vote-form' || target.id !== 'vote-region') return;
    if (hasChangedSince(save, form)) event.preventDefault();
  });

  // ponytail: htmx 4 has no attribute that cancels a waiting trigger from outside, so a
  // choice made before the newest "Set all" is dropped when its delay is over.
  // Upgrade: a trigger filter on the form, once htmx checks it after the delay.
  let lastSetAllAt = 0;
  document.addEventListener('htmx:before:request', (event) => {
    if (event.detail.ctx.sourceElement.id === 'set-all-form') lastSetAllAt = event.timeStamp;
  });
  document.addEventListener('htmx:config:request', (event) => {
    const { sourceElement, sourceEvent } = event.detail.ctx;
    if (sourceElement.id === 'vote-form' && sourceEvent.timeStamp <= lastSetAllAt)
      event.preventDefault();
  });
}

/** How long "Votes saved" stays: long enough to read, then the bar stops covering a date. */
const VOTE_STATUS_MS = 5000;

/** The gap between the status bar and the control it has moved off: room for a focus ring. */
const FOCUS_RING_ROOM_PX = 8;

/**
 * Runs the status bar of the vote page. A save empties it at its start: the message
 * is then new text each time, so a screen reader announces every save, and "Votes
 * saved" never stands beside a save that is still running or has failed.
 * While a save runs, htmx shows the loading indicator (`hx-indicator`) in the place
 * of the message. Both move up when they would cover the control in use.
 */
export function initVoteStatus() {
  let timer;
  const empty = () => {
    clearTimeout(timer);
    document.getElementById('vote-status')?.replaceChildren();
  };
  const emptyLater = () => {
    clearTimeout(timer);
    timer = setTimeout(empty, VOTE_STATUS_MS);
  };

  // Safari on Apple platforms gives a tapped radio or button no focus. The id, because a
  // save replaces the element.
  let lastUsedId = '';
  const place = () => placeVoteStatus(lastUsedId);

  document.addEventListener('htmx:before:request', (event) => {
    if (!event.detail.ctx.sourceElement.matches('#vote-form, #set-all-form')) return;
    empty();
    place();
  });
  document.addEventListener('htmx:after:swap', () => {
    place();
    emptyLater();
  });
  // A page that arrives with the message: a Vote from a calendar link.
  emptyLater();

  // A frame later: the browser has then scrolled to the newly focused control.
  const placeNextFrame = () => requestAnimationFrame(place);
  document.addEventListener('focusin', placeNextFrame);
  document.addEventListener('click', (event) => {
    lastUsedId = event.target.id;
    placeNextFrame();
  });
  window.addEventListener('scroll', placeNextFrame, { passive: true });
}

/**
 * Puts the message and the loading indicator at the bottom of the screen, or above the
 * control in use when one of them would cover that control or, for a vote option, the
 * day or an option of its date. Both move together: the message takes the indicator's place.
 * The control in use is the focused one, or the last one clicked when nothing has focus.
 */
function placeVoteStatus(lastUsedId) {
  const bars = [...document.querySelectorAll('#vote-status, #vote-saving')];
  for (const bar of bars) bar.style.translate = '';
  const focused = document.activeElement;
  const inUse = focused === document.body ? document.getElementById(lastUsedId) : focused;
  if (!inUse?.matches('main *')) return;

  const group = inUse.closest('fieldset');
  const boxes = bars.map((bar) => bar.getBoundingClientRect());
  const isCovered = (element) => {
    const { top, bottom, left, right } = element.getBoundingClientRect();
    return boxes.some(
      (box) => box.top < bottom && box.bottom > top && box.left < right && box.right > left,
    );
  };
  if (![inUse, ...(group?.querySelectorAll('legend, label') ?? [])].some(isCovered)) return;

  const { top } = (group ?? inUse).getBoundingClientRect();
  bars.forEach((bar, index) => {
    bar.style.translate = `0 ${top - boxes[index].bottom - FOCUS_RING_ROOM_PX}px`;
  });
}

/**
 * Re-asserts the edit rail's sort radio group from the URL's `?sort` param.
 * The server already renders the matching `checked`, but Firefox restores form
 * controls from its own snapshot on reload (F5) after an HTMX swap + pushState
 * and can leave the whole radio group unchecked even though the grouping still
 * matches the URL. Re-applying the checked state keeps the visible selection in
 * sync. No-op when the rail (with fewer than two dates) is absent.
 * @param {string} [search] - query string to read `sort` from
 */
export function resyncSortRadios(search = window.location.search) {
  const group = document.querySelector('.sort-control');
  if (!group) return;
  const sort = new URLSearchParams(search).get('sort') === 'availability' ? 'availability' : 'date';
  group.querySelectorAll('input[name="sort"]').forEach((radio) => {
    radio.checked = radio.value === sort;
  });
}

/**
 * Wires the sort-radio resync: once for the initial load (after Firefox's own
 * reload restore, also when Back or Forward reloads the page) and once per htmx swap.
 */
export function initSortRadios() {
  resyncSortRadios();
  window.addEventListener('load', () => resyncSortRadios());
  window.addEventListener('pageshow', () => resyncSortRadios());
  document.addEventListener('htmx:after:process', () => resyncSortRadios());
}

/**
 * After every htmx swap: mounts the pickers of the new content and, when the
 * control the user acted on is gone, focuses a heading of the swapped region.
 */
export function initFocusManagement() {
  // Not `htmx:after:settle`: it can fire for the main content before the
  // partials are in, and focus set on the old page title is lost with it.
  document.addEventListener('htmx:after:swap', function (evt) {
    initProposedDateTimePicker();
    initGeneratorTimePickers();
    initGeneratorDatePickers();

    // `ctx.target` is the element the swap replaced; the new one has the same id.
    // For a retargeted error it is a selector string: no heading takes the focus.
    var el = document.getElementById(evt.detail.ctx.target.id);
    if (!el) return;

    if (el.matches('#main-content')) {
      // A new page: land on its title (the header h1, else the content's own h1).
      var h = document.querySelector('h1#site-title') || el.querySelector('h1, h2, h3, h4');
      if (h) {
        h.setAttribute('tabindex', '-1');
        h.focus();
      }
      return;
    }

    if (el.matches('#team-management, #venue-management, #proposed-dates-management, #edit-grid')) {
      // ponytail: htmx already refocuses the interacted control (matched by
      // id) after a swap, with preventScroll; only fall back to the heading
      // when there is nothing to restore, and never scroll the page for it.
      if (el.contains(document.activeElement)) return;
      // In the one-column edit grid the sharing links come first, so the grid
      // names the heading to land on (Voting: Proposed dates; Confirmed: the page h1).
      var named = el.dataset.focusHeading ? document.querySelector(el.dataset.focusHeading) : null;
      var heading = named || el.querySelector('h2, h3, h4');
      if (heading) {
        heading.setAttribute('tabindex', '-1');
        heading.focus({ preventScroll: true });
      }
    }
  });
}

/**
 * Remembers the user's own open/closed choice for every
 * `details[data-persist-details]` in localStorage under the attribute's value
 * (the "How it works" blocks). The server renders the default (`open` or not);
 * a stored choice wins over it on load and after every htmx swap.
 *
 * Only a click on the summary (mouse, Enter or Space) counts as a choice:
 * `toggle` also fires when a server-rendered `open` is parsed or when `apply()`
 * changes the state, and storing those would freeze the default.
 */
export function initPersistedDetails() {
  function apply() {
    document.querySelectorAll('details[data-persist-details]').forEach(function (details) {
      const stored = localStorage.getItem(details.dataset.persistDetails);
      if (stored !== null) {
        details.open = stored === 'true';
      }
    });
  }

  apply();

  document.addEventListener('click', function (e) {
    const summary = e.target?.closest?.('details[data-persist-details] > summary');
    if (!summary) {
      return;
    }
    // The click runs before the details toggles, so the choice is the opposite.
    localStorage.setItem(
      summary.parentElement.dataset.persistDetails,
      String(!summary.parentElement.open),
    );
  });

  // A partial on a status change ships the new status default; re-apply the choice.
  document.addEventListener('htmx:after:swap', apply);
}

/* ------------------------------------------------------------------ */
/* Generator slate memory                                             */

/* ------------------------------------------------------------------ */

/**
 * Formats a 24h `{h, m}` into the locale's time token, mirroring the server's
 * `formatIsoToLocaleTokens` time portion: 24h locales `HH:mm`, 12h locales
 * `hh:mm aa` with a lowercase `am`/`pm` marker.
 * @param {number} h - hour of day (0–23)
 * @param {number} m - minute (0–59)
 * @param {boolean} clock24 - whether the locale is a 24-hour clock
 * @returns {string}
 */
export function toTimeToken(h, m, clock24) {
  const minute = String(m).padStart(2, '0');
  if (clock24) {
    return `${String(h).padStart(2, '0')}:${minute}`;
  }
  const hour12 = h % 12 || 12;
  const marker = h < 12 ? 'am' : 'pm';
  return `${String(hour12).padStart(2, '0')}:${minute} ${marker}`;
}

/**
 * Parses a user-typed time token into 24h `{h, m}`, mirroring the server's
 * `parseLocaleTimeOnly` grammar: 24h accepts `HH:mm` (optional seconds), 12h
 * requires `hh:mm aa` with a case-insensitive marker and performs the am/pm
 * normalisation. Returns undefined for empty, unparseable, or out-of-range
 * input (hour ≥ 24, minute ≥ 60) instead of throwing.
 * @param {string} value
 * @param {boolean} clock24
 * @returns {{h: number, m: number} | undefined}
 */
export function parseTimeToken(value, clock24) {
  const trimmed = value.trim();
  if (trimmed.length === 0) return undefined;
  const match = clock24
    ? /^(\d{1,2}):(\d{1,2})(?::\d{1,2})?$/.exec(trimmed)
    : /^(\d{1,2}):(\d{1,2})(?::\d{1,2})?\s*(am|pm)$/i.exec(trimmed);
  if (!match) return undefined;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (minute > 59) return undefined;
  let h = hour;
  if (clock24) {
    if (h > 23) return undefined;
  } else {
    if (h < 1 || h > 12) return undefined;
    const isPm = match[3]?.toLowerCase() === 'pm';
    if (h === 12) {
      h = isPm ? 12 : 0;
    } else if (isPm) {
      h += 12;
    }
  }
  return { h, m: minute };
}

/**
 * Resolves whether the current locale uses a 24-hour clock from the same
 * `timeFormat` vocabulary the server's `localeConfig` uses (`HH:mm` vs
 * `hh:mm aa`). Falls back to 24h when the vendored locale bundle is absent.
 * @returns {boolean}
 */
function resolveClock24() {
  const locales = window.AirDatepickerLocale || {};
  const locale = locales[document.documentElement.lang] || locales['de-CH'];
  const timeFormat = (locale && locale.timeFormat) || 'HH:mm';
  return timeFormat.indexOf('aa') === -1;
}

/**
 * Reads the remembered generator slate (unversioned JSON `{venue, times, limits}`)
 * under `key`. Best-effort: returns undefined on absent, unparseable, or
 * shape-mismatched storage (including a browser with localStorage disabled).
 * @param {string} key
 * @returns {{venue?: number, times?: Record<string, {h: number, m: number}>, limits?: Record<string, number>} | undefined}
 */
export function readGeneratorSlate(key) {
  let raw;
  try {
    raw = localStorage.getItem(key);
  } catch {
    return undefined;
  }
  if (!raw) return undefined;
  let slate;
  try {
    slate = JSON.parse(raw);
  } catch {
    return undefined;
  }
  if (typeof slate !== 'object' || slate === null) return undefined;
  return slate;
}

/**
 * Writes the canonical slate (unversioned JSON) under `key`. Best-effort: a
 * browser with localStorage disabled (private mode) silences the write.
 * @param {string} key
 * @param {{venue?: number, times: Record<string, {h: number, m: number}>, limits?: Record<string, number>}} slate
 */
export function writeGeneratorSlate(key, slate) {
  try {
    localStorage.setItem(key, JSON.stringify(slate));
  } catch {
    // ponytail: private mode / storage disabled — no memory, no error.
  }
}

/**
 * Selects the option with the stored number; anything else keeps the selection.
 * @param {HTMLSelectElement} select
 * @param {unknown} stored
 */
function selectStoredOption(select, stored) {
  if (typeof stored !== 'number') return;
  const option = Array.from(select.options).find((o) => Number(o.value) === stored);
  if (option) select.value = option.value;
}

/**
 * Whether the select still shows what the server rendered: its `selected` option, else the first.
 * @param {HTMLSelectElement} select
 * @returns {boolean}
 */
function isAtDefault(select) {
  const rendered = Array.from(select.options).findIndex((option) => option.defaultSelected);
  return select.selectedIndex === Math.max(rendered, 0);
}

/**
 * Prefills one generator form from its remembered slate: empty time rows and
 * "No limit" rows only (so the server's authoritative echo always wins on an
 * error re-render), the venue only while nobody has changed it, and a limit or
 * the venue only when the stored number is still a selectable option. A cleared grid (no stored `times`) leaves every
 * time empty.
 * @param {HTMLFormElement} form
 */
function prefillGeneratorForm(form) {
  const key = form.dataset.generatorMemoryKey;
  if (!key) return;
  const slate = readGeneratorSlate(key);
  if (!slate) return;
  const clock24 = resolveClock24();
  const times = slate.times;
  if (times && typeof times === 'object') {
    form.querySelectorAll('input[name="time[]"]').forEach((input, index) => {
      if (input.value !== '') return;
      const stored = times[String(index)];
      if (stored && typeof stored.h === 'number' && typeof stored.m === 'number') {
        input.value = toTimeToken(stored.h, stored.m, clock24);
      }
    });
  }
  form.querySelectorAll('select[name="venueOccupancyLimit[]"]').forEach((select, index) => {
    if (select.value === '') selectStoredOption(select, slate.limits?.[String(index)]);
  });
  const venueSelect = form.querySelector('#generateVenueNumber');
  if (venueSelect && isAtDefault(venueSelect)) selectStoredOption(venueSelect, slate.venue);
}

/**
 * Wires the generator "slate memory": a delegated submit listener that
 * canonicalises the `time[]` rows plus the limits and the venue and saves them on every
 * generator submit (including failed validation), and a prefill pass run on
 * initial load and re-run after every HTMX settle. Scoped to
 * `form[data-generator-memory-key]`, so the memory is inert when the organizer
 * team has no click-tt identity.
 */
export function initGeneratorMemory() {
  const prefillAll = () => {
    document
      .querySelectorAll('form[data-generator-memory-key]')
      .forEach((form) => prefillGeneratorForm(form));
  };

  document.addEventListener('submit', (event) => {
    const form = event.target;
    if (!(form instanceof HTMLFormElement) || !form.hasAttribute('data-generator-memory-key'))
      return;
    const key = form.dataset.generatorMemoryKey;
    if (!key) return;
    const clock24 = resolveClock24();
    const times = {};
    form.querySelectorAll('input[name="time[]"]').forEach((input, index) => {
      const parsed = parseTimeToken(input.value, clock24);
      if (parsed) times[String(index)] = parsed;
    });
    const slate = { times };
    const limits = {};
    form.querySelectorAll('select[name="venueOccupancyLimit[]"]').forEach((select, index) => {
      if (select.value !== '') limits[String(index)] = Number(select.value);
    });
    if (Object.keys(limits).length > 0) slate.limits = limits;
    const select = form.querySelector('#generateVenueNumber');
    if (select && select.selectedIndex > 0) {
      slate.venue = Number(select.value);
    }
    writeGeneratorSlate(key, slate);
  });

  prefillAll();
  document.addEventListener('htmx:after:settle', prefillAll);
}

/**
 * Escape hides every visible tooltip (a `[role="tooltip"]` that CSS reveals on
 * :hover or :focus-within of its trigger) and leaves focus where it is (WCAG
 * 1.4.13 "dismissible"). The trigger keeps `data-tooltip-dismissed` until focus
 * and pointer have both left it, so the tooltip comes back only when the user
 * returns to the control. Delegated on `document`, so swapped-in tooltips work too.
 * A focused option whose tooltip a hovered sibling hides (schedule.css) is marked
 * too, so it stays hidden when the pointer moves off; Escape meant "no tooltips".
 * An htmx swap that puts focus back on the re-rendered control carries the mark over.
 */
export function initTooltipDismiss() {
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    document
      .querySelectorAll(':is(:hover, :focus-within) > [role="tooltip"]')
      .forEach((tooltip) => tooltip.parentElement.setAttribute('data-tooltip-dismissed', ''));
  });

  // focusout and mouseout bubble (blur and mouseleave don't); relatedTarget is
  // where focus or the pointer went.
  const release = (event) => {
    const trigger = event.target.closest('[data-tooltip-dismissed]');
    if (!trigger || trigger.contains(event.relatedTarget)) return;
    const otherStillThere = event.type === 'focusout' ? ':hover' : ':focus-within';
    if (!trigger.matches(otherStillThere)) trigger.removeAttribute('data-tooltip-dismissed');
  };
  document.addEventListener('focusout', release);
  document.addEventListener('mouseout', release);

  // htmx restores focus by id between these two events. A control that did not get
  // it back starts fresh: no focusout would ever clear its mark.
  let dismissedIds = [];
  document.addEventListener('htmx:before:swap', () => {
    dismissedIds = [
      ...document.querySelectorAll('[data-tooltip-dismissed] > [role="tooltip"]'),
    ].map((tooltip) => tooltip.id);
  });
  document.addEventListener('htmx:after:swap', () => {
    for (const id of dismissedIds) {
      const trigger = document.getElementById(id)?.parentElement;
      if (trigger?.matches(':focus-within')) trigger.setAttribute('data-tooltip-dismissed', '');
    }
  });
}
