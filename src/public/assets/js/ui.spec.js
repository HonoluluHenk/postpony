import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import airDatepickerSource from '../vendor/js/air-datepicker.min.js?raw';
import airDatepickerLocalesSource from '../vendor/js/air-datepicker-locales.js?raw';
import {
  decideLanguageRedirect,
  initClipboard,
  initDatePicker,
  initDeleteDialogs,
  initDisclosureButtons,
  initFocusManagement,
  initGeneratorDatePickers,
  initGeneratorMemory,
  initGeneratorTimePickers,
  initLanguage,
  initPersistedDetails,
  initPickerClose,
  initProposedDateTimePicker,
  initRequestSpinner,
  initSortRadios,
  initThemeColor,
  initSaveVoteOnLeaveAndStart,
  initNewestVoteWins,
  initVoteStatus,
  initNoAnswerMessage,
  initErrorDismiss,
  parseTimeToken,
  readGeneratorSlate,
  removeOldPageSnapshots,
  resyncSortRadios,
  toTimeToken,
  writeGeneratorSlate,
} from './ui.js';

/**
 * Fires `htmx:after:swap` as htmx does, on the swapped-in element (or `document`).
 * `ctx.target` is the element it replaced, or the selector of an `HX-Retarget` answer.
 */
function fireAfterSwap(on, target = on.cloneNode(false)) {
  on.dispatchEvent(
    new CustomEvent('htmx:after:swap', { bubbles: true, detail: { ctx: { target } } }),
  );
}

describe('decideLanguageRedirect', () => {
  it('returns null when query string already has lang=', () => {
    expect(decideLanguageRedirect('lang=de-CH', '/page', 'en-US', 'de-CH')).toBe(null);
  });

  it('returns null when stored value matches document lang', () => {
    expect(decideLanguageRedirect('', '/page', 'de-CH', 'de-CH')).toBe(null);
  });

  it('returns redirect URL when stored value differs', () => {
    expect(decideLanguageRedirect('', '/page', 'en-US', 'de-CH')).toBe('/page?lang=de-CH');
  });

  it('returns null when no stored value', () => {
    expect(decideLanguageRedirect('', '/page', 'en-US', null)).toBe(null);
  });
});

describe('initDeleteDialogs', () => {
  let cleanup;

  beforeEach(() => {
    const dialog = document.createElement('dialog');
    dialog.id = 'test-dialog';
    document.body.appendChild(dialog);

    const trigger = document.createElement('button');
    trigger.setAttribute('data-open-dialog', 'test-dialog');
    document.body.appendChild(trigger);

    initDeleteDialogs();
    cleanup = () => {
      document.body.removeChild(dialog);
      document.body.removeChild(trigger);
    };
  });

  afterEach(() => cleanup());

  it('opens dialog on trigger click', () => {
    const dialog = document.getElementById('test-dialog');
    document.querySelector('[data-open-dialog]').click();
    expect(dialog.open).toBe(true);
    dialog.close();
  });

  it('closes dialog on dismiss click', () => {
    const dialog = document.getElementById('test-dialog');
    dialog.showModal();

    const dismiss = document.createElement('button');
    dismiss.setAttribute('data-dismiss-dialog', '');
    dialog.appendChild(dismiss);

    dismiss.click();
    expect(dialog.open).toBe(false);
  });

  it('works for a trigger injected after initialization', () => {
    const dialog = document.getElementById('test-dialog');

    const newTrigger = document.createElement('button');
    newTrigger.setAttribute('data-open-dialog', 'test-dialog');
    document.body.appendChild(newTrigger);

    newTrigger.click();
    expect(dialog.open).toBe(true);
    dialog.close();

    document.body.removeChild(newTrigger);
  });
});

describe('initDisclosureButtons', () => {
  function install() {
    document.body.innerHTML = `
      <button type="button" aria-expanded="false" aria-controls="panel">Add dates</button>
      <div id="panel" hidden><input type="hidden" name="h"><input id="first"><input id="second"></div>`;
    return {
      button: document.querySelector('button'),
      panel: document.getElementById('panel'),
    };
  }

  beforeAll(() => {
    // Delegated on document: one registration covers every test and every swapped-in button.
    initDisclosureButtons();
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('reveals the panel and moves focus into its first field', () => {
    const { button, panel } = install();

    button.click();

    expect(panel.hidden).toBe(false);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement?.id).toBe('first');
  });

  it('hides the panel again on a second click and leaves focus on the button', () => {
    const { button, panel } = install();
    button.click();

    button.focus();
    button.click();

    expect(panel.hidden).toBe(true);
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(button);
  });

  it('keeps working for a button swapped in after init', () => {
    install();
    const { button, panel } = install();

    button.click();

    expect(panel.hidden).toBe(false);
  });

  it('ignores a button whose panel is missing', () => {
    document.body.innerHTML =
      '<button type="button" aria-expanded="false" aria-controls="missing">x</button>';
    const button = document.querySelector('button');

    button.click();

    expect(button.getAttribute('aria-expanded')).toBe('false');
  });
});

describe('initErrorDismiss', () => {
  beforeAll(() => {
    initErrorDismiss();
  });
  afterEach(() => {
    document.body.replaceChildren();
  });

  it('closes an error over the page on a press, and puts the "Set all" bar back', () => {
    document.body.innerHTML =
      '<div id="error-container"><div role="alert"><p>Lost</p></div></div>'
      + '<div id="vote-region" style="--page-alert-height: 80px"></div>';

    document.querySelector('p').click();

    expect(document.getElementById('error-container').childElementCount).toBe(0);
    const region = document.getElementById('vote-region');
    expect(region.style.getPropertyValue('--page-alert-height')).toBe('');
  });

  it('leaves an error that came with the page', () => {
    document.body.innerHTML =
      '<div id="error-container"><div class="part-of-page" role="alert"><p>Not found</p></div></div>';

    document.querySelector('p').click();

    expect(document.querySelector('[role="alert"]')).not.toBeNull();
  });
});

describe('initClipboard', () => {
  let descriptor;

  // Delegated on `document`: wired once, or every test would stack listeners.
  beforeAll(() => {
    initClipboard();
  });

  beforeEach(() => {
    descriptor = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
      configurable: true,
    });
    vi.useFakeTimers();
  });

  afterEach(() => {
    if (descriptor) {
      Object.defineProperty(navigator, 'clipboard', descriptor);
    } else {
      // clipboard wasn't on navigator originally — delete our mock
      delete navigator.clipboard;
    }
    vi.useRealTimers();
  });

  it('writes the dataset value to clipboard', async () => {
    const btn = document.createElement('button');
    btn.setAttribute('data-copy', 'test-value');
    const icon = document.createElement('i');
    icon.textContent = 'content_copy';
    btn.appendChild(icon);
    document.body.appendChild(btn);

    btn.click();
    expect(navigator.clipboard.writeText).toHaveBeenCalledOnce();
    expect(navigator.clipboard.writeText).toHaveBeenCalledWith('test-value');

    expect(icon.textContent).toBe('check');

    vi.advanceTimersByTime(2000);
    expect(icon.textContent).toBe('content_copy');

    document.body.removeChild(btn);
  });

  it('announces the copied label in the status element and clears it after 2s', () => {
    const status = document.createElement('p');
    status.id = 'clipboard-status';
    document.body.appendChild(status);

    const btn = document.createElement('button');
    btn.setAttribute('data-copy', 'test-value');
    btn.setAttribute('data-copied-label', 'Copied to clipboard');
    document.body.appendChild(btn);

    btn.click();
    expect(status.textContent).toBe('Copied to clipboard');

    vi.advanceTimersByTime(2000);
    expect(status.textContent).toBe('');

    document.body.removeChild(status);
    document.body.removeChild(btn);
  });

  it('announces nothing when the button carries no copied label', () => {
    const status = document.createElement('p');
    status.id = 'clipboard-status';
    document.body.appendChild(status);

    const btn = document.createElement('button');
    btn.setAttribute('data-copy', 'test-value');
    document.body.appendChild(btn);

    btn.click();
    expect(status.textContent).toBe('');

    document.body.removeChild(status);
    document.body.removeChild(btn);
  });
});

describe('initFocusManagement', () => {
  let cleanup;

  beforeEach(() => {
    initFocusManagement();
    cleanup = () => {};
  });

  afterEach(() => cleanup());

  it('focuses the header page title after a #main-content swap', () => {
    const title = document.createElement('h1');
    title.id = 'site-title';
    const main = document.createElement('div');
    main.id = 'main-content';
    main.appendChild(document.createElement('h2'));
    document.body.append(title, main);
    cleanup = () => {
      title.remove();
      main.remove();
    };

    fireAfterSwap(main);

    expect(document.activeElement).toBe(title);
  });

  it('focuses the first heading in #main-content after a swap', () => {
    const main = document.createElement('div');
    main.id = 'main-content';
    const h2 = document.createElement('h2');
    h2.textContent = 'Section Title';
    main.appendChild(h2);
    document.body.appendChild(main);
    cleanup = () => document.body.removeChild(main);

    fireAfterSwap(main);

    expect(h2.getAttribute('tabindex')).toBe('-1');
    expect(document.activeElement).toBe(h2);
  });

  it('focuses the first heading in #team-management after a swap', () => {
    const el = document.createElement('div');
    el.id = 'team-management';
    const h3 = document.createElement('h3');
    h3.textContent = 'Teams';
    el.appendChild(h3);
    document.body.appendChild(el);
    cleanup = () => document.body.removeChild(el);

    fireAfterSwap(el);

    expect(h3.getAttribute('tabindex')).toBe('-1');
    expect(document.activeElement).toBe(h3);
  });

  it('focuses the first heading in #venue-management after a swap', () => {
    const el = document.createElement('div');
    el.id = 'venue-management';
    const h4 = document.createElement('h4');
    h4.textContent = 'Venues';
    el.appendChild(h4);
    document.body.appendChild(el);
    cleanup = () => document.body.removeChild(el);

    fireAfterSwap(el);

    expect(h4.getAttribute('tabindex')).toBe('-1');
    expect(document.activeElement).toBe(h4);
  });

  it('focuses the first heading in #proposed-dates-management after a swap', () => {
    const el = document.createElement('div');
    el.id = 'proposed-dates-management';
    const h2 = document.createElement('h2');
    h2.textContent = 'Dates';
    el.appendChild(h2);
    document.body.appendChild(el);
    cleanup = () => document.body.removeChild(el);

    fireAfterSwap(el);

    expect(h2.getAttribute('tabindex')).toBe('-1');
    expect(document.activeElement).toBe(h2);
  });

  it('lands on the heading the grid names, not the first heading, in #edit-grid', () => {
    const grid = document.createElement('div');
    grid.id = 'edit-grid';
    grid.dataset.focusHeading = '#proposed-dates-management h2';
    grid.innerHTML =
      '<section><h2>Sharing links</h2></section>'
      + '<div id="proposed-dates-management"><div class="rail-head"><h2>Proposed dates</h2></div></div>';
    document.body.appendChild(grid);
    cleanup = () => document.body.removeChild(grid);

    fireAfterSwap(grid);

    expect(document.activeElement?.textContent).toBe('Proposed dates');
  });

  it('lands on the page h1 when the grid names it (Confirmed leads with the confirmed date)', () => {
    const head = document.createElement('header');
    head.id = 'edit-head';
    head.innerHTML = '<h1>Tu September 1 8:00 PM 2026</h1>';
    const grid = document.createElement('div');
    grid.id = 'edit-grid';
    grid.dataset.focusHeading = '#edit-head h1';
    grid.innerHTML =
      '<section><h2>Sharing links</h2></section>'
      + '<details id="proposed-dates-management"><summary><h2>Other proposed dates</h2></summary></details>';
    document.body.append(head, grid);
    cleanup = () => {
      head.remove();
      grid.remove();
    };

    fireAfterSwap(grid);

    expect(document.activeElement?.textContent).toBe('Tu September 1 8:00 PM 2026');
  });

  it('does not steal focus htmx restored to a control inside the section', () => {
    const el = document.createElement('div');
    el.id = 'proposed-dates-management';
    const h3 = document.createElement('h3');
    h3.textContent = 'Dates';
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.id = 'votable-abc';
    el.appendChild(h3);
    el.appendChild(checkbox);
    document.body.appendChild(el);
    cleanup = () => document.body.removeChild(el);

    checkbox.focus();

    fireAfterSwap(el);

    expect(document.activeElement).toBe(checkbox);
    expect(h3.getAttribute('tabindex')).toBe(null);
  });

  it('leaves focus alone for an error retargeted into the error container', () => {
    const main = document.createElement('div');
    main.id = 'main-content';
    main.innerHTML = '<h2>Title</h2><button>Retry</button>';
    document.body.appendChild(main);
    cleanup = () => main.remove();
    main.querySelector('button').focus();

    // For HX-Retarget htmx puts the header's selector into the context.
    fireAfterSwap(document, '#error-container');

    expect(document.activeElement).toBe(main.querySelector('button'));
  });
});

describe('resyncSortRadios', () => {
  const buildSortControl = () => {
    document.body.innerHTML =
      '<div class="sort-control" role="radiogroup" aria-label="Sort by">'
      + '<input type="radio" name="sort" value="date">'
      + '<input type="radio" name="sort" value="availability">'
      + '</div>';
  };

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('checks availability when the URL sorts by availability', () => {
    buildSortControl();
    resyncSortRadios('?organizerPassword=x&sort=availability');
    expect(document.querySelector('input[value="availability"]').checked).toBe(true);
    expect(document.querySelector('input[value="date"]').checked).toBe(false);
  });

  it('checks date when the URL sorts by date', () => {
    buildSortControl();
    resyncSortRadios('?sort=date');
    expect(document.querySelector('input[value="date"]').checked).toBe(true);
    expect(document.querySelector('input[value="availability"]').checked).toBe(false);
  });

  it('falls back to date for an unknown sort', () => {
    buildSortControl();
    resyncSortRadios('?sort=bogus');
    expect(document.querySelector('input[value="date"]').checked).toBe(true);
  });

  it('repairs the both-unchecked state Firefox restores on reload', () => {
    buildSortControl();
    document.querySelectorAll('input[name="sort"]').forEach((radio) => {
      radio.checked = false;
    });
    resyncSortRadios('?sort=availability');
    expect(document.querySelector('input[value="availability"]').checked).toBe(true);
  });

  it('does nothing when the rail is absent', () => {
    document.body.innerHTML = '';
    expect(() => resyncSortRadios('?sort=availability')).not.toThrow();
  });
});

describe('initRequestSpinner', () => {
  const spinner = { show: vi.fn(), hide: vi.fn() };

  /**
   * Fires a request event as htmx does: with the request's context, on the element that
   * sends, or on the document once a swap has removed that element.
   */
  function fire(name, ctx, element = document.body) {
    ctx.sourceElement = element;
    ctx.request = { method: 'POST' };
    (element.isConnected ? element : document).dispatchEvent(
      new CustomEvent(name, { bubbles: true, detail: { ctx } }),
    );
  }

  // Delegated on `document`: wired once, or every test would stack listeners.
  beforeAll(() => {
    initRequestSpinner(spinner);
  });

  beforeEach(() => {
    spinner.show.mockClear();
    spinner.hide.mockClear();
  });

  it('shows the spinner when a request starts and hides it when the request ends', () => {
    const request = {};

    fire('htmx:before:request', request);
    expect(spinner.show).toHaveBeenCalledTimes(1);
    expect(spinner.hide).not.toHaveBeenCalled();

    fire('htmx:finally:request', request);
    expect(spinner.hide).toHaveBeenCalledTimes(1);
  });

  it('keeps the spinner until the last of two overlapping requests ends', () => {
    const replaced = {};
    const replacing = {};
    fire('htmx:before:request', replaced);
    fire('htmx:before:request', replacing);

    // The aborted request ends after the one that replaced it has started.
    fire('htmx:finally:request', replaced);
    expect(spinner.hide).not.toHaveBeenCalled();

    fire('htmx:finally:request', replacing);
    expect(spinner.hide).toHaveBeenCalledTimes(1);
  });

  it('shows the spinner for a queued request whose element the first answer replaced', () => {
    const request = {};
    fire('htmx:before:request', request, document.createElement('form'));
    expect(spinner.show).toHaveBeenCalledTimes(1);

    fire('htmx:finally:request', request, document.createElement('form'));
    expect(spinner.hide).toHaveBeenCalledTimes(1);
  });

  describe('beside a request that names its own indicator', () => {
    let form;

    beforeEach(() => {
      form = document.createElement('form');
      form.setAttribute('hx-indicator', '#own');
      document.body.append(form);
    });

    afterEach(() => form.remove());

    it('stays away', () => {
      fire('htmx:before:request', {}, form);

      expect(spinner.show).not.toHaveBeenCalled();
    });

    it('shows for a link followed meanwhile, until that request ends', () => {
      const save = {};
      const link = {};
      fire('htmx:before:request', save, form);
      fire('htmx:before:request', link);
      expect(spinner.show).toHaveBeenCalledTimes(1);

      form.remove();
      fire('htmx:finally:request', save, form);
      expect(spinner.hide).not.toHaveBeenCalled();

      fire('htmx:finally:request', link);
      expect(spinner.hide).toHaveBeenCalledTimes(1);
    });

    it('is not hidden by its end when a page load shows it', () => {
      const save = {};
      fire('htmx:before:request', save, form);
      fire('htmx:finally:request', save, form);

      expect(spinner.hide).not.toHaveBeenCalled();
    });
  });
});

describe('removeOldPageSnapshots', () => {
  it('removes the snapshots of the former htmx version and nothing else', () => {
    localStorage.setItem('htmx-history-cache', '[{"url":"/edit/x?organizerPassword=y"}]');
    localStorage.setItem('lang', 'de-CH');

    removeOldPageSnapshots();

    expect(localStorage.getItem('htmx-history-cache')).toBeNull();
    expect(localStorage.getItem('lang')).toBe('de-CH');
    localStorage.clear();
  });
});

describe('initSortRadios', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('re-syncs the radios on pageshow', () => {
    document.body.innerHTML =
      '<div class="sort-control">'
      + '<input type="radio" name="sort" value="date">'
      + '<input type="radio" name="sort" value="availability">'
      + '</div>';
    initSortRadios();
    document.querySelectorAll('input[name="sort"]').forEach((radio) => {
      radio.checked = false;
    });

    window.dispatchEvent(new Event('pageshow'));

    expect(document.querySelector('input[value="date"]').checked).toBe(true);
  });

  it.each([
    ['window load', () => window.dispatchEvent(new Event('load'))],
    ['htmx:after:process', () => document.dispatchEvent(new Event('htmx:after:process'))],
  ])('re-syncs the radios on %s', (_name, fire) => {
    document.body.innerHTML =
      '<div class="sort-control">'
      + '<input type="radio" name="sort" value="date">'
      + '<input type="radio" name="sort" value="availability">'
      + '</div>';
    initSortRadios();
    document.querySelectorAll('input[name="sort"]').forEach((radio) => {
      radio.checked = false;
    });

    fire();

    expect(document.querySelector('input[value="date"]').checked).toBe(true);
  });
});

/** The vote form as rendered for a Participant whose saved Vote on date-1 is "Yes". */
function mountVoteForm() {
  document.body.innerHTML = `
    <form id="vote-form" action="/join/s-1/home/vote?playerId=p-1">
      <input type="radio" name="vote-date-1" value="Yes" checked>
      <input type="radio" name="vote-date-1" value="No">
      <input type="radio" name="vote-date-2" value="Yes">
      <input type="radio" name="vote-date-2" value="No">
    </form>`;
  return document.getElementById('vote-form');
}

function choose(form, date, vote) {
  form.querySelector(`input[name="vote-${date}"][value="${vote}"]`).checked = true;
}

/** "Set all" locks the options while it saves. */
function lockOptions(form) {
  form.querySelectorAll('input').forEach((input) => {
    input.disabled = true;
  });
}

describe('initSaveVoteOnLeaveAndStart', () => {
  let form;
  let beacon;
  let submit;

  // Delegated on `window` and `document`: wired once, or every test would stack listeners.
  beforeAll(() => {
    initSaveVoteOnLeaveAndStart();
  });

  beforeEach(() => {
    form = mountVoteForm();
    beacon = vi.spyOn(navigator, 'sendBeacon').mockReturnValue(true);
    submit = vi.spyOn(form, 'requestSubmit').mockReturnValue(undefined);
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  function leave() {
    window.dispatchEvent(new Event('pagehide'));
  }

  /** htmx is about to remove `element` from the page, as when it follows a link. */
  function swapAway(element) {
    element.dispatchEvent(new Event('htmx:before:cleanup', { bubbles: true }));
  }

  function domReady() {
    document.dispatchEvent(new Event('DOMContentLoaded'));
  }

  it('sends an unsaved choice once when a link swaps the form away', () => {
    choose(form, 'date-2', 'No');
    swapAway(form);
    form.remove();
    leave();

    expect(beaconBodies()).toEqual(['vote-date-1=Yes&vote-date-2=No']);
  });

  it('sends the choice of the form that goes away when the new page has a vote form too', () => {
    const newForm = form.cloneNode(true);
    choose(form, 'date-2', 'No');
    form.before(newForm);
    swapAway(form);

    expect(beaconBodies()).toEqual(['vote-date-1=Yes&vote-date-2=No']);
  });

  it('sends nothing when the answer to the save of the present choices replaces the form', () => {
    choose(form, 'date-1', 'No');
    Object.assign(sendSave(), { status: 'response received', response: { status: 200 } });
    swapAway(form);

    expect(beacon).not.toHaveBeenCalled();
  });

  it('sends nothing when "Set all" has overruled the choice and its answer replaces the form', () => {
    choose(form, 'date-2', 'No');
    lockOptions(form);
    swapAway(form);

    expect(beacon).not.toHaveBeenCalled();
  });

  it('sends nothing when another part of the page is swapped away', () => {
    choose(form, 'date-2', 'No');
    const other = document.body.appendChild(document.createElement('div'));
    swapAway(other);

    expect(beacon).not.toHaveBeenCalled();
  });

  it('sends the choices of the form when the page goes away with an unsaved one', () => {
    choose(form, 'date-2', 'No');
    leave();

    expect(beacon).toHaveBeenCalledTimes(1);
    const [url, body] = beacon.mock.calls[0];
    expect(url).toBe(form.action);
    expect(body.toString()).toBe('vote-date-1=Yes&vote-date-2=No');
  });

  /** The vote form sends its present choices, as htmx reports it. */
  function sendSave() {
    const ctx = {
      sourceElement: form,
      status: 'issuing',
      request: { method: 'POST', body: new URLSearchParams(new FormData(form)) },
    };
    form.dispatchEvent(new CustomEvent('htmx:before:request', { bubbles: true, detail: { ctx } }));
    return ctx;
  }

  function beaconBodies() {
    return beacon.mock.calls.map(([, body]) => body.toString());
  }

  it('sends the rendered choice on leave when the last save sent another one', () => {
    choose(form, 'date-1', 'No');
    sendSave();
    choose(form, 'date-1', 'Yes');
    leave();

    expect(beaconBodies()).toEqual(['vote-date-1=Yes']);
  });

  it('sends it also when the answer to that save has arrived and was not shown', () => {
    choose(form, 'date-1', 'No');
    Object.assign(sendSave(), { status: 'swapped', response: { status: 200 } });
    choose(form, 'date-1', 'Yes');
    leave();

    expect(beaconBodies()).toEqual(['vote-date-1=Yes']);
  });

  it('sends nothing on leave when the last save sent the present choices', () => {
    choose(form, 'date-1', 'No');
    sendSave();
    leave();

    expect(beacon).not.toHaveBeenCalled();
  });

  it.each([
    ['was refused', { status: 'swapped', response: { status: 409 } }],
    ['was lost', { status: 'error: TypeError: Failed to fetch' }],
  ])('sends the present choices on leave when their save %s', (_, outcome) => {
    choose(form, 'date-1', 'No');
    Object.assign(sendSave(), outcome);
    leave();

    expect(beaconBodies()).toEqual(['vote-date-1=No']);
  });

  /**
   * Picks options as a user does, one right after the other: the browser selects each and
   * fires `click`, then `change` when the selection is new. Returns how many saves htmx
   * sends for that with `hx-trigger="change delay:400ms, submit"`.
   */
  function savesAfterPicking(date, ...votes) {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    const save = vi.fn();
    let delay;
    form.addEventListener('change', () => {
      clearTimeout(delay);
      delay = setTimeout(save, 400);
    });
    submit.mockImplementation(() => {
      clearTimeout(delay);
      save();
    });
    for (const vote of votes) {
      form.querySelector(`input[name="vote-${date}"][value="${vote}"]`).click();
    }
    vi.advanceTimersByTime(1000);
    vi.useRealTimers();
    return save.mock.calls.length;
  }

  describe.each([
    ['was refused', { status: 'swapped', response: { status: 409 } }],
    ['was lost', { status: 'error: TypeError: Failed to fetch' }],
  ])('after the save of a choice %s', (_, outcome) => {
    beforeEach(() => {
      choose(form, 'date-1', 'No');
      Object.assign(sendSave(), outcome);
    });

    it.each([
      ['the same option', ['No']],
      ['another option', ['Yes']],
      ['another option and then the first one again', ['Yes', 'No']],
    ])('picking %s saves once', (__, votes) => {
      expect(savesAfterPicking('date-1', ...votes)).toBe(1);
    });
  });

  it('saves a choice that a failed "Set all" left unsaved when it is picked again', () => {
    choose(form, 'date-2', 'No');

    expect(savesAfterPicking('date-2', 'No')).toBe(1);
  });

  it('sends nothing when the selected option of a stored or running save is picked again', () => {
    expect(savesAfterPicking('date-1', 'Yes')).toBe(0);
    const save = sendSave();
    expect(savesAfterPicking('date-1', 'Yes')).toBe(0);
    Object.assign(save, { status: 'swapped', response: { status: 200 } });
    expect(savesAfterPicking('date-1', 'Yes')).toBe(0);
  });

  it('compares a form that came with a save with its own rendering', () => {
    choose(form, 'date-1', 'No');
    sendSave();
    form = mountVoteForm();
    leave();

    expect(beacon).not.toHaveBeenCalled();
  });

  it('sends nothing on leave when the choices are the ones the server rendered', () => {
    leave();

    expect(beacon).not.toHaveBeenCalled();
  });

  it('sends nothing on leave while "Set all" is saving', () => {
    choose(form, 'date-2', 'No');
    lockOptions(form);
    leave();

    expect(beacon).not.toHaveBeenCalled();
  });

  it('submits a choice made before the script ran, once', () => {
    choose(form, 'date-1', 'No');
    domReady();

    expect(submit).toHaveBeenCalledTimes(1);
  });

  it('submits nothing on start when the choices are the ones the server rendered', () => {
    domReady();

    expect(submit).not.toHaveBeenCalled();
  });

  it('does nothing on a page without a vote form', () => {
    document.body.innerHTML = '';
    leave();
    domReady();

    expect(beacon).not.toHaveBeenCalled();
    expect(submit).not.toHaveBeenCalled();
  });
});

describe('initNoAnswerMessage', () => {
  let form;

  beforeAll(() => {
    initNoAnswerMessage();
  });

  beforeEach(() => {
    document.body.innerHTML = `
      <div id="error-container"></div>
      <form id="change"></form>
      <div class="sort-control">
        <input type="radio" name="sort" value="date" checked>
        <input type="radio" name="sort" value="availability">
      </div>
      <template id="change-not-saved"><div role="alert"><p>Not saved</p></div></template>
      <template id="page-not-loaded"><div role="alert"><p>Not loaded</p></div></template>`;
    form = document.getElementById('change');
    // A page that nobody is leaving: the user starts a change.
    fire('htmx:before:request', change());
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  /** The context of a change without an answer. */
  function change() {
    return { sourceElement: form, target: form, request: { method: 'POST' } };
  }

  /** The context of a followed link or a new sort order without an answer. */
  function load() {
    return { sourceElement: form, request: { method: 'GET' } };
  }

  function fire(name, ctx) {
    form.dispatchEvent(
      new CustomEvent(name, { bubbles: true, detail: { ctx, error: new Error('failed') } }),
    );
  }

  function alerts() {
    return [...document.querySelectorAll('#error-container > [role="alert"]')].map(
      (alert) => alert.textContent,
    );
  }

  it('says that a change without an answer was not saved', () => {
    fire('htmx:error', change());

    expect(alerts()).toEqual(['Not saved']);
  });

  it('shows a new alert for each failure, so each one is announced', () => {
    fire('htmx:error', change());
    const first = document.querySelector('[role="alert"]');
    fire('htmx:error', change());

    expect(alerts()).toEqual(['Not saved']);
    expect(document.querySelector('[role="alert"]')).not.toBe(first);
  });

  it('closes an open dialog, which would hide the alert from screen readers', () => {
    form.outerHTML = '<dialog><form id="change"></form></dialog>';
    form = document.getElementById('change');
    const dialog = document.querySelector('dialog');
    dialog.showModal();
    fire('htmx:error', change());

    expect(dialog.open).toBe(false);
    expect(alerts()).toEqual(['Not saved']);
  });

  it('says so when the connection is lost in the middle of the answer', () => {
    fire('htmx:error', { ...change(), response: { status: 200 } });

    expect(alerts()).toEqual(['Not saved']);
  });

  it('says nothing about an error while htmx shows an answer', () => {
    fire('htmx:error', { ...change(), response: { status: 200 }, text: '<p>Saved</p>' });

    expect(alerts()).toEqual([]);
  });

  it('says nothing about an error outside a request', () => {
    fire('htmx:error', undefined);

    expect(alerts()).toEqual([]);
  });

  it('says that a page could not be loaded when a link or the sort order gets no answer', () => {
    const ctx = load();
    fire('htmx:before:request', ctx);
    fire('htmx:error', ctx);

    expect(alerts()).toEqual(['Not loaded']);
  });

  it('says so too for a form whose answer is the next page, such as "Select" in the wizard', () => {
    const main = document.createElement('main');
    main.id = 'main-content';
    const ctx = { ...change(), target: main };
    fire('htmx:before:request', ctx);
    fire('htmx:error', ctx);

    expect(alerts()).toEqual(['Not loaded']);
  });

  it('puts the sort order and its focus back to the one the list shows', () => {
    const radio = (value) => document.querySelector(`input[value="${value}"]`);
    radio('availability').checked = true;
    radio('availability').focus();
    const ctx = load();
    fire('htmx:before:request', ctx);
    fire('htmx:error', ctx);

    expect(radio('date').checked).toBe(true);
    expect(document.activeElement).toBe(radio('date'));
  });

  it('says nothing about a page the user no longer waits for: they chose another one', () => {
    const [first, second] = [load(), load()];
    fire('htmx:before:request', first);
    fire('htmx:before:request', second);
    fire('htmx:error', first);

    expect(alerts()).toEqual([]);
  });

  it('says that a page could not be loaded when a change started meanwhile', () => {
    const ctx = load();
    fire('htmx:before:request', ctx);
    fire('htmx:before:request', change());
    fire('htmx:error', ctx);

    expect(alerts()).toEqual(['Not loaded']);
  });

  it('says nothing about a page that ends because the user leaves', () => {
    const ctx = load();
    fire('htmx:before:request', ctx);
    window.dispatchEvent(new Event('beforeunload'));
    fire('htmx:error', ctx);

    expect(alerts()).toEqual([]);
  });

  it('says nothing about a change that ends because the user leaves the page', () => {
    window.dispatchEvent(new Event('beforeunload'));
    fire('htmx:error', change());

    expect(alerts()).toEqual([]);
  });

  it('reports the next change when the page stayed, as after a download', () => {
    window.dispatchEvent(new Event('beforeunload'));
    fire('htmx:before:request', change());
    fire('htmx:error', change());

    expect(alerts()).toEqual(['Not saved']);
  });
});

describe('initVoteStatus', () => {
  const BAR_HEIGHT = 40;
  let status;
  let option;

  beforeAll(() => {
    initVoteStatus();
  });

  beforeEach(() => {
    document.body.innerHTML = `
      <main><form id="vote-form"><button id="option" type="button"
        style="position: fixed; left: 0; bottom: 0; width: 100px; height: 30px">Yes</button></form></main>
      <form id="other-form"></form>
      <div id="vote-status" style="position: fixed; left: 0; bottom: 0; width: 100px">
        <p style="margin: 0; height: ${BAR_HEIGHT}px">Votes saved</p></div>`;
    status = document.getElementById('vote-status');
    option = document.getElementById('option');
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  function startRequest(formId) {
    const sourceElement = document.getElementById(formId);
    sourceElement.dispatchEvent(
      new CustomEvent('htmx:before:request', {
        bubbles: true,
        detail: { ctx: { sourceElement, request: { method: 'POST' } } },
      }),
    );
  }

  it('empties the message when a save starts, so the next one is announced again', () => {
    startRequest('vote-form');

    expect(status.childNodes).toHaveLength(0);
  });

  it('keeps the message when another request starts', () => {
    startRequest('other-form');

    expect(status.textContent).toContain('Votes saved');
  });

  it('keeps the message when a queued request starts whose element is gone', () => {
    const failed = vi.fn((event) => event.preventDefault());
    window.addEventListener('error', failed);
    document.dispatchEvent(
      new CustomEvent('htmx:before:request', {
        detail: {
          ctx: { sourceElement: document.createElement('form'), request: { method: 'POST' } },
        },
      }),
    );
    window.removeEventListener('error', failed);

    expect(failed).not.toHaveBeenCalled();
    expect(status.textContent).toContain('Votes saved');
  });

  it('moves the bar above the focused option it would cover, and back', async () => {
    option.focus({ preventScroll: true });
    await expect
      .poll(() => status.getBoundingClientRect().bottom)
      .toBeLessThan(option.getBoundingClientRect().top);

    option.style.bottom = '200px';
    fireAfterSwap(document.getElementById('vote-form'));
    await expect.poll(() => status.getBoundingClientRect().bottom).toBe(window.innerHeight);
  });

  it('moves the loading indicator above the focused option when a save starts, and the message with it', () => {
    status.insertAdjacentHTML(
      'afterend',
      `<div id="vote-saving" style="position: fixed; left: 0; bottom: 0; width: 200px; height: ${BAR_HEIGHT}px"></div>`,
    );
    // Only the wider indicator would cover the option.
    option.style.left = '150px';
    option.focus({ preventScroll: true });

    startRequest('vote-form');
    const { bottom } = document.getElementById('vote-saving').getBoundingClientRect();
    expect(bottom).toBeLessThan(option.getBoundingClientRect().top);

    status.innerHTML = '<p>Votes saved</p>';
    fireAfterSwap(document.getElementById('vote-form'));
    expect(status.getBoundingClientRect().bottom).toBe(bottom);
  });

  it('moves the bar back down when the page scrolls the option away', async () => {
    option.focus({ preventScroll: true });
    await expect
      .poll(() => status.getBoundingClientRect().bottom)
      .toBeLessThan(option.getBoundingClientRect().top);

    option.style.bottom = '200px';
    window.dispatchEvent(new Event('scroll'));

    await expect.poll(() => status.getBoundingClientRect().bottom).toBe(window.innerHeight);
  });

  it('keeps the date of the focused option readable, its other options too', () => {
    option.outerHTML = `
      <fieldset style="position: fixed; left: 0; bottom: 0; margin: 0; width: 300px; height: 90px">
        <label style="position: absolute; left: 150px; top: 40px"><input id="far" type="radio" />Yes</label>
        <label style="position: absolute; left: 0; bottom: 0">No</label>
      </fieldset>`;
    document.getElementById('far').focus({ preventScroll: true });
    fireAfterSwap(document.getElementById('vote-form'));

    expect(status.getBoundingClientRect().bottom).toBeLessThan(window.innerHeight - 90);
  });

  // Safari on Apple platforms does not focus a radio or a button on a tap; `click()` does not either.
  describe('when the control just used has no focus', () => {
    function expectBarAboveOption() {
      const { top } = document.getElementById('option').getBoundingClientRect();
      expect(status.getBoundingClientRect().bottom).toBeLessThan(top);
    }

    it('moves the bar above it at once, when its save starts, and after the swap', async () => {
      option.click();
      expect(document.activeElement).toBe(document.body);
      await vi.waitFor(expectBarAboveOption);

      startRequest('vote-form');
      status.innerHTML = `<p style="margin: 0; height: ${BAR_HEIGHT}px">Votes saved</p>`;
      const form = document.getElementById('vote-form');
      form.replaceWith(form.cloneNode(true));
      fireAfterSwap(document.getElementById('vote-form'));
      expectBarAboveOption();
    });

    it('goes by the focused control when there is one', () => {
      option.click();
      const elsewhere = document.createElement('button');
      document.querySelector('main').append(elsewhere);
      elsewhere.style.cssText = 'position: fixed; left: 0; top: 0';
      elsewhere.focus({ preventScroll: true });
      fireAfterSwap(document.getElementById('vote-form'));

      expect(status.getBoundingClientRect().bottom).toBe(window.innerHeight);
    });
  });

  describe('after a while', () => {
    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    });

    afterEach(() => {
      vi.useRealTimers();
      vi.restoreAllMocks();
    });

    it('removes a message the page arrived with (a Vote from a calendar link)', () => {
      // Only the start counts here: a second set of listeners would reach the other tests.
      vi.spyOn(document, 'addEventListener').mockReturnValue(undefined);
      vi.spyOn(window, 'addEventListener').mockReturnValue(undefined);
      initVoteStatus();
      vi.advanceTimersByTime(4900);
      expect(status.textContent).toContain('Votes saved');
      vi.advanceTimersByTime(200);

      expect(status.childNodes).toHaveLength(0);
    });

    it('removes the message', () => {
      fireAfterSwap(document.getElementById('vote-form'));
      vi.advanceTimersByTime(4900);
      expect(status.textContent).toContain('Votes saved');
      vi.advanceTimersByTime(200);

      expect(status.childNodes).toHaveLength(0);
    });

    it('gives the message of a newer save its full time', () => {
      fireAfterSwap(document.getElementById('vote-form'));
      vi.advanceTimersByTime(4000);
      startRequest('vote-form');
      status.innerHTML = '<p>Votes saved</p>';
      fireAfterSwap(document.getElementById('vote-form'));
      vi.advanceTimersByTime(4000);

      expect(status.textContent).toContain('Votes saved');
    });
  });

  it('leaves the bar in place beside the focused option', async () => {
    option.style.left = '150px';
    option.focus({ preventScroll: true });
    await new Promise(requestAnimationFrame);

    expect(status.getBoundingClientRect().bottom).toBe(window.innerHeight);
  });

  it('does nothing on a page without the bar', async () => {
    status.remove();
    startRequest('vote-form');
    option.focus();
    await new Promise(requestAnimationFrame);

    expect(document.activeElement).toBe(option);
  });
});

describe('initNewestVoteWins', () => {
  let form;

  beforeAll(() => {
    initNewestVoteWins();
  });

  beforeEach(() => {
    form = mountVoteForm();
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  /** Fires a cancelable event as htmx does; returns whether htmx would go on. */
  function fire(name, ctx = {}) {
    return form.dispatchEvent(
      new CustomEvent(name, { bubbles: true, cancelable: true, detail: { ctx } }),
    );
  }

  /** The context of a save that sent the form's present choices. */
  function save(target = { id: 'vote-region' }) {
    return {
      sourceElement: form,
      target,
      request: { method: 'POST', body: new URLSearchParams(new FormData(form)) },
    };
  }

  it('shows the answer to a save when nothing was chosen since', () => {
    expect(fire('htmx:before:swap', save())).toBe(true);
  });

  it('does not show the answer to a save when a newer choice is waiting', () => {
    const running = save();
    choose(form, 'date-2', 'No');

    expect(fire('htmx:before:swap', running)).toBe(false);
  });

  it('shows an error answer although a newer choice is waiting', () => {
    const running = save('#error-container');
    choose(form, 'date-2', 'No');

    expect(fire('htmx:before:swap', running)).toBe(true);
  });

  it('shows the answers to other forms', () => {
    const other = save();
    other.sourceElement = document.createElement('form');
    choose(form, 'date-2', 'No');

    expect(fire('htmx:before:swap', other)).toBe(true);
  });

  /** Whether htmx sends the save that `change` asked for, once its trigger delay is over. */
  function isSent(change) {
    return fire('htmx:config:request', { sourceElement: form, sourceEvent: change });
  }

  /** "Set all" is sent. Whether it still runs or has failed makes no difference afterwards. */
  function sendSetAll() {
    const sourceElement = document.createElement('form');
    sourceElement.id = 'set-all-form';
    form.before(sourceElement);
    sourceElement.dispatchEvent(
      new CustomEvent('htmx:before:request', {
        bubbles: true,
        detail: { ctx: { sourceElement, request: { method: 'POST' } } },
      }),
    );
  }

  it('sends a choice', () => {
    expect(isSent(new Event('change'))).toBe(true);
  });

  it('never sends a choice that was still waiting when "Set all" was sent', () => {
    const waiting = new Event('change');
    sendSetAll();

    expect(isSent(waiting)).toBe(false);
  });

  it('sends a choice made after "Set all"', async () => {
    sendSetAll();
    // The browser's event clock has moved on.
    await new Promise(requestAnimationFrame);

    expect(isSent(new Event('change'))).toBe(true);
  });
});

describe('vendor init no-ops', () => {
  it('initProposedDateTimePicker is a no-op when AirDatepicker is absent', () => {
    expect(() => initProposedDateTimePicker()).not.toThrow();
  });

  it('initGeneratorTimePickers is a no-op when AirDatepicker is absent', () => {
    expect(() => initGeneratorTimePickers()).not.toThrow();
  });

  it('initGeneratorDatePickers is a no-op when AirDatepicker is absent', () => {
    expect(() => initGeneratorDatePickers()).not.toThrow();
  });

  it('initDatePicker is a no-op when AirDatepicker is absent', () => {
    const input = document.createElement('input');
    const button = document.createElement('button');
    expect(() => initDatePicker(input, button)).not.toThrow();
  });
});

describe('initProposedDateTimePicker with a recording AirDatepicker fake', () => {
  const fakeInstances = [];

  class FakeAirDatepicker {
    constructor(input, options) {
      this.input = input;
      this.opts = options;
      this.$datepicker = document.createElement('div');
      this.shows = 0;
      this.destroyed = false;
      fakeInstances.push(this);
    }

    destroy() {
      this.destroyed = true;
    }

    show() {
      this.shows += 1;
    }
  }

  function installPickerDom() {
    const input = document.createElement('input');
    input.id = 'proposedDateTime';
    const button = document.createElement('button');
    button.id = 'proposedDateTimePicker';
    document.body.appendChild(input);
    document.body.appendChild(button);
    return { input, button };
  }

  let realAirDatepicker;
  let realLocale;

  beforeEach(() => {
    realAirDatepicker = window.AirDatepicker;
    realLocale = window.AirDatepickerLocale;
    window.AirDatepicker = FakeAirDatepicker;
    window.AirDatepickerLocale = {
      'en-US': {
        dateFormat: 'MM/dd/yyyy',
        timeFormat: 'hh:mm aa',
        hours: 'Hours',
        minutes: 'Minutes',
      },
    };
    document.documentElement.lang = 'en-US';
    fakeInstances.length = 0;
  });

  afterEach(() => {
    window.AirDatepicker = realAirDatepicker;
    window.AirDatepickerLocale = realLocale;
    document.body.innerHTML = '';
  });

  it('steps minutes in 15-minute increments and does not override the 1-hour hour step', () => {
    installPickerDom();
    initProposedDateTimePicker();
    expect(fakeInstances).toHaveLength(1);
    expect(fakeInstances[0].opts.minutesStep).toBe(15);
    expect(fakeInstances[0].opts.hoursStep).toBeUndefined();
  });

  it('binds the input and opens the picker only via the calendar button', () => {
    const { button } = installPickerDom();
    initProposedDateTimePicker();
    expect(fakeInstances).toHaveLength(1);
    expect(fakeInstances[0].input.id).toBe('proposedDateTime');
    expect(fakeInstances[0].shows).toBe(0);
    button.click();
    expect(fakeInstances[0].shows).toBe(1);
  });

  it('destroys the previous instance and rebinds on re-init (HTMX swap)', () => {
    installPickerDom();
    initProposedDateTimePicker();
    initProposedDateTimePicker();
    expect(fakeInstances).toHaveLength(2);
    expect(fakeInstances[0].destroyed).toBe(true);
    document.getElementById('proposedDateTimePicker').click();
    expect(fakeInstances[0].shows).toBe(0);
    expect(fakeInstances[1].shows).toBe(1);
  });
});

describe('initDatePicker with a recording AirDatepicker fake', () => {
  const fakeInstances = [];

  class FakeAirDatepicker {
    constructor(input, options) {
      this.input = input;
      this.opts = options;
      this.$datepicker = document.createElement('div');
      this.shows = 0;
      this.destroyed = false;
      fakeInstances.push(this);
    }

    destroy() {
      this.destroyed = true;
    }

    show() {
      this.shows += 1;
    }
  }

  function installPickerDom() {
    const input = document.createElement('input');
    input.id = 'test-field';
    const button = document.createElement('button');
    button.id = 'test-field-picker';
    document.body.appendChild(input);
    document.body.appendChild(button);
    return { input, button };
  }

  let realAirDatepicker;
  let realLocale;

  beforeEach(() => {
    realAirDatepicker = window.AirDatepicker;
    realLocale = window.AirDatepickerLocale;
    window.AirDatepicker = FakeAirDatepicker;
    window.AirDatepickerLocale = {
      'en-US': {
        dateFormat: 'MM/dd/yyyy',
        timeFormat: 'hh:mm aa',
        hours: 'Hours',
        minutes: 'Minutes',
      },
    };
    document.documentElement.lang = 'en-US';
    fakeInstances.length = 0;
  });

  afterEach(() => {
    window.AirDatepicker = realAirDatepicker;
    window.AirDatepickerLocale = realLocale;
    document.body.innerHTML = '';
  });

  it('is a no-op when input is absent', () => {
    initDatePicker(null, document.createElement('button'));
    expect(fakeInstances).toHaveLength(0);
  });

  it('wires datetime mode (showTime: true) with timepicker enabled', () => {
    const { input, button } = installPickerDom();
    initDatePicker(input, button, { showTime: true });
    expect(fakeInstances).toHaveLength(1);
    expect(fakeInstances[0].opts.timepicker).toBe(true);
    expect(fakeInstances[0].opts.minutesStep).toBe(15);
    expect(fakeInstances[0].opts.showEvent).toBe('adp-never-fire');
    button.click();
    expect(fakeInstances[0].shows).toBe(1);
  });

  it('wires date-only mode (no showTime) without timepicker', () => {
    const { input, button } = installPickerDom();
    initDatePicker(input, button);
    expect(fakeInstances).toHaveLength(1);
    expect(fakeInstances[0].opts.timepicker).toBeUndefined();
    expect(fakeInstances[0].opts.showEvent).toBe('adp-never-fire');
    button.click();
    expect(fakeInstances[0].shows).toBe(1);
  });

  it('selects a day-first German value as that day, not as a month (11.02.2027 is 11 February)', () => {
    window.AirDatepickerLocale['de-CH'] = {
      dateFormat: 'dd.MM.yyyy',
      timeFormat: 'HH:mm',
      hours: 'Stunden',
      minutes: 'Minuten',
    };
    document.documentElement.lang = 'de-CH';
    const { input, button } = installPickerDom();
    input.value = '11.02.2027';

    initDatePicker(input, button);

    const [selected] = fakeInstances[0].opts.selectedDates;
    expect([selected.getFullYear(), selected.getMonth() + 1, selected.getDate()]).toEqual([
      2027, 2, 11,
    ]);
  });

  it('selects a 12-hour value with its time (01/14/2027 08:30 pm)', () => {
    const { input, button } = installPickerDom();
    input.value = '01/14/2027 08:30 pm';

    initDatePicker(input, button, { showTime: true });

    const [selected] = fakeInstances[0].opts.selectedDates;
    expect([
      selected.getMonth() + 1,
      selected.getDate(),
      selected.getHours(),
      selected.getMinutes(),
    ]).toEqual([1, 14, 20, 30]);
  });

  it('selects nothing for an unparseable or impossible value', () => {
    const { input, button } = installPickerDom();
    input.value = '02/31/2027';

    initDatePicker(input, button);

    expect(fakeInstances[0].opts.selectedDates).toEqual([]);
  });

  it.each([
    ['before the min date', '01/05/2026 08:00 pm'],
    ['after the max date', '02/12/2027 08:00 pm'],
  ])(
    'selects nothing for a refused value %s, so the calendar opens on a pickable month',
    (_case, value) => {
      const { input, button } = installPickerDom();
      input.value = value;
      input.dataset.minDate = '2026-12-20';
      input.dataset.maxDate = '2027-02-11';

      initDatePicker(input, button, { showTime: true });

      expect(fakeInstances[0].opts.selectedDates).toEqual([]);
    },
  );

  it('destroys previous instance on re-init (HTMX swap)', () => {
    const { input, button } = installPickerDom();
    initDatePicker(input, button);
    initDatePicker(input, button);
    expect(fakeInstances).toHaveLength(2);
    expect(fakeInstances[0].destroyed).toBe(true);
    button.click();
    expect(fakeInstances[1].shows).toBe(1);
  });
});

describe('initGeneratorTimePickers with a recording AirDatepicker fake', () => {
  const fakeInstances = [];

  class FakeAirDatepicker {
    constructor(input, options) {
      this.input = input;
      this.opts = options;
      this.$datepicker = document.createElement('div');
      this.shows = 0;
      this.destroyed = false;
      fakeInstances.push(this);
    }

    destroy() {
      this.destroyed = true;
    }

    show() {
      this.shows += 1;
    }
  }

  function installGeneratorDom() {
    const buttons = [];
    const inputs = [];
    for (let i = 0; i < 7; i += 1) {
      const input = document.createElement('input');
      input.id = `time-${i}`;
      input.setAttribute('name', 'time[]');
      const button = document.createElement('button');
      button.id = `time-${i}-picker`;
      document.body.appendChild(input);
      document.body.appendChild(button);
      inputs.push(input);
      buttons.push(button);
    }
    return { inputs, buttons };
  }

  function installSinglePickerDom() {
    const input = document.createElement('input');
    input.id = 'proposedDateTime';
    const button = document.createElement('button');
    button.id = 'proposedDateTimePicker';
    document.body.appendChild(input);
    document.body.appendChild(button);
    return { input, button };
  }

  it('caps the single-date picker at the last day of the Planning Window', () => {
    const { input } = installSinglePickerDom();
    input.dataset.maxDate = '2027-02-11';
    initProposedDateTimePicker();
    // The whole last day stays pickable, up to its last minute.
    expect(fakeInstances[0].opts.maxDate).toEqual(new Date(2027, 1, 11, 23, 59));
  });

  it('starts the single-date picker at today', () => {
    const { input } = installSinglePickerDom();
    input.dataset.minDate = '2026-08-25';
    initProposedDateTimePicker();
    // The whole first day stays pickable, from its first minute.
    expect(fakeInstances[0].opts.minDate).toEqual(new Date(2026, 7, 25));
  });

  it('titles the calendar with plain text, not the vendor <i> year (BeerCSS draws <i> as an icon)', () => {
    installSinglePickerDom();
    initProposedDateTimePicker();
    expect(fakeInstances[0].opts.navTitles).toEqual({ days: 'MMMM yyyy' });
  });

  it('leaves the picker unbounded without a min or max date', () => {
    installSinglePickerDom();
    initProposedDateTimePicker();
    expect(fakeInstances[0].opts.maxDate).toBeUndefined();
    expect(fakeInstances[0].opts.minDate).toBeUndefined();
  });

  let realAirDatepicker;
  let realLocale;

  beforeEach(() => {
    realAirDatepicker = window.AirDatepicker;
    realLocale = window.AirDatepickerLocale;
    window.AirDatepicker = FakeAirDatepicker;
    window.AirDatepickerLocale = {
      'en-US': {
        dateFormat: 'MM/dd/yyyy',
        timeFormat: 'hh:mm aa',
        hours: 'Hours',
        minutes: 'Minutes',
      },
    };
    document.documentElement.lang = 'en-US';
    fakeInstances.length = 0;
  });

  afterEach(() => {
    window.AirDatepicker = realAirDatepicker;
    window.AirDatepickerLocale = realLocale;
    document.body.innerHTML = '';
  });

  it('mounts one time-only picker per row with 15-minute steps and never-on-focus', () => {
    installGeneratorDom();
    initGeneratorTimePickers();
    expect(fakeInstances).toHaveLength(7);
    for (const instance of fakeInstances) {
      // onlyTimepicker alone does not build the time sliders; the vendor gates
      // _addTimepicker() on `timepicker`, so both must be set.
      expect(instance.opts.timepicker).toBe(true);
      expect(instance.opts.onlyTimepicker).toBe(true);
      expect(instance.opts.minutesStep).toBe(15);
      expect(instance.opts.hoursStep).toBeUndefined();
      // the picker is wired to a never-fired show event, so it never opens on
      // input focus — only via the explicit row button.
      expect(instance.opts.showEvent).toBe('adp-never-fire');
    }
  });

  it('seeds the picker time to 20:00 via startDate instead of the current time', () => {
    installGeneratorDom();
    initGeneratorTimePickers();
    expect(fakeInstances).toHaveLength(7);
    for (const instance of fakeInstances) {
      // The sliders seed from viewDate (= startDate) when nothing is selected,
      // so an empty row opens at the evening default, not the wall clock. The
      // input itself stays empty — startDate never writes into the field.
      expect(instance.opts.startDate.getHours()).toBe(20);
      expect(instance.opts.startDate.getMinutes()).toBe(0);
    }
  });

  it('each row button opens exactly its own picker', () => {
    const { buttons } = installGeneratorDom();
    initGeneratorTimePickers();
    buttons.forEach((button, i) => {
      expect(fakeInstances[i].shows).toBe(0);
      button.click();
      expect(fakeInstances[i].shows).toBe(1);
    });
  });

  it('destroys stale instances on an HTMX swap and rebinds every re-rendered input once', () => {
    installSinglePickerDom();
    installGeneratorDom();
    initProposedDateTimePicker();
    initGeneratorTimePickers();
    expect(fakeInstances).toHaveLength(8);

    // Simulate a partial swap: the whole section is replaced by fresh DOM.
    document.body.innerHTML = '';
    const freshSingle = installSinglePickerDom();
    installGeneratorDom();
    initProposedDateTimePicker();
    initGeneratorTimePickers();

    expect(fakeInstances).toHaveLength(16);
    // every pre-swap instance is destroyed, no stale instance survives
    expect(fakeInstances.slice(0, 8).every((instance) => instance.destroyed)).toBe(true);
    // every fresh input has exactly one live picker (none bound twice)
    expect(fakeInstances.slice(8).length).toBe(8);
    expect(fakeInstances.slice(8).every((instance) => !instance.destroyed)).toBe(true);

    // the rebound buttons open the fresh instances, not the destroyed ones
    freshSingle.button.click();
    expect(fakeInstances[8].shows).toBe(1);
    expect(fakeInstances[0].shows).toBe(0);
  });
});

describe('initGeneratorDatePickers with a recording AirDatepicker fake', () => {
  const fakeInstances = [];

  class FakeAirDatepicker {
    constructor(input, options) {
      this.input = input;
      this.opts = options;
      this.$datepicker = document.createElement('div');
      this.shows = 0;
      this.destroyed = false;
      fakeInstances.push(this);
    }

    destroy() {
      this.destroyed = true;
    }

    show() {
      this.shows += 1;
    }
  }

  function installGeneratorDateDom() {
    const fromInput = document.createElement('input');
    fromInput.id = 'fromDate';
    const fromButton = document.createElement('button');
    fromButton.id = 'fromDate-picker';
    const toInput = document.createElement('input');
    toInput.id = 'toDate';
    const toButton = document.createElement('button');
    toButton.id = 'toDate-picker';
    document.body.appendChild(fromInput);
    document.body.appendChild(fromButton);
    document.body.appendChild(toInput);
    document.body.appendChild(toButton);
    return { fromInput, fromButton, toInput, toButton };
  }

  let realAirDatepicker;
  let realLocale;

  beforeEach(() => {
    realAirDatepicker = window.AirDatepicker;
    realLocale = window.AirDatepickerLocale;
    window.AirDatepicker = FakeAirDatepicker;
    window.AirDatepickerLocale = {
      'en-US': {
        dateFormat: 'MM/dd/yyyy',
        timeFormat: 'hh:mm aa',
        hours: 'Hours',
        minutes: 'Minutes',
      },
    };
    document.documentElement.lang = 'en-US';
    fakeInstances.length = 0;
  });

  afterEach(() => {
    window.AirDatepicker = realAirDatepicker;
    window.AirDatepickerLocale = realLocale;
    document.body.innerHTML = '';
  });

  it('mounts one date-only picker per From/To field with no timepicker', () => {
    installGeneratorDateDom();
    initGeneratorDatePickers();
    expect(fakeInstances).toHaveLength(2);
    expect(fakeInstances[0].input.id).toBe('fromDate');
    expect(fakeInstances[1].input.id).toBe('toDate');
    for (const instance of fakeInstances) {
      // date-only mode: no timepicker, opens only via the explicit button.
      expect(instance.opts.timepicker).toBeUndefined();
      expect(instance.opts.showEvent).toBe('adp-never-fire');
    }
  });

  it('each From/To button opens exactly its own picker', () => {
    const { fromButton, toButton } = installGeneratorDateDom();
    initGeneratorDatePickers();
    expect(fakeInstances[0].shows).toBe(0);
    expect(fakeInstances[1].shows).toBe(0);
    fromButton.click();
    expect(fakeInstances[0].shows).toBe(1);
    expect(fakeInstances[1].shows).toBe(0);
    toButton.click();
    expect(fakeInstances[0].shows).toBe(1);
    expect(fakeInstances[1].shows).toBe(1);
  });

  it('destroys stale instances on an HTMX swap and rebinds every re-rendered input once', () => {
    installGeneratorDateDom();
    initGeneratorDatePickers();
    expect(fakeInstances).toHaveLength(2);

    // Simulate a partial swap: the section is replaced by fresh DOM.
    document.body.innerHTML = '';
    installGeneratorDateDom();
    initGeneratorDatePickers();

    expect(fakeInstances).toHaveLength(4);
    expect(fakeInstances.slice(0, 2).every((instance) => instance.destroyed)).toBe(true);
    expect(fakeInstances.slice(2).every((instance) => !instance.destroyed)).toBe(true);
    fakeInstances[0].show = () => {
      fakeInstances[0].shows += 1;
    };
    document.getElementById('fromDate-picker').click();
    expect(fakeInstances[2].shows).toBe(1);
    expect(fakeInstances[0].shows).toBe(0);
  });
});

describe('additional branch coverage', () => {
  describe('initThemeColor', () => {
    afterEach(() => {
      document.querySelectorAll('meta[name="theme-color"]').forEach((el) => el.remove());
      document.body.style.removeProperty('--theme-color');
    });

    it('copies the --theme-color token into the theme-color meta', () => {
      const meta = document.createElement('meta');
      meta.name = 'theme-color';
      document.head.append(meta);
      document.body.style.setProperty('--theme-color', '#fdf8fd');

      initThemeColor();

      expect(meta.getAttribute('content')).toBe('#fdf8fd');
    });

    it('leaves the meta untouched when the token is not declared', () => {
      const meta = document.createElement('meta');
      meta.name = 'theme-color';
      document.head.append(meta);

      initThemeColor();

      expect(meta.hasAttribute('content')).toBe(false);
    });

    it('is a no-op when the theme-color meta is absent', () => {
      document.body.style.setProperty('--theme-color', '#fdf8fd');

      expect(() => initThemeColor()).not.toThrow();
    });
  });

  describe('initLanguage', () => {
    afterEach(() => {
      localStorage.clear();
      window.history.replaceState({}, '', '/');
    });

    it('stores a supported ?lang value', () => {
      window.history.replaceState({}, '', '/?lang=fr-CH');
      localStorage.clear();

      initLanguage();

      expect(localStorage.getItem('lang')).toBe('fr-CH');
    });

    it('ignores an unsupported ?lang value and leaves storage alone', () => {
      window.history.replaceState({}, '', '/?lang=xx-XX');
      localStorage.setItem('lang', 'en-US');

      initLanguage();

      expect(localStorage.getItem('lang')).toBe('en-US');
    });
  });

  describe('initFocusManagement without a heading', () => {
    it.each(['main-content', 'team-management'])('leaves focus alone in #%s', (id) => {
      initFocusManagement();
      const region = document.createElement('div');
      region.id = id;
      document.body.append(region);

      fireAfterSwap(region);

      expect(document.activeElement).toBe(document.body);
      region.remove();
    });
  });

  describe('initPersistedDetails', () => {
    beforeEach(() => {
      document.body.innerHTML = '';
      localStorage.clear();
    });

    /** Renders the block as the server does: `open` is the status default. */
    function renderDetails(open) {
      document.body.innerHTML = `<details data-persist-details="test-key"${open ? ' open' : ''}><summary>How it works</summary><p>Steps</p></details>`;
      return document.querySelector('details');
    }

    /** `toggle` is queued as a task; let it run before asserting on storage. */
    function nextTask() {
      return new Promise((resolve) => setTimeout(resolve, 0));
    }

    it.each([
      { status: 'Draft', open: true },
      { status: 'Voting', open: false },
    ])('keeps the server default ($status) and stores nothing on load', async ({ open }) => {
      const details = renderDetails(open);

      initPersistedDetails();
      await nextTask();

      expect(details.open).toBe(open);
      expect(localStorage.getItem('test-key')).toBeNull();
    });

    it("stores the user's own toggle and lets it win over the status default after a reload", async () => {
      initPersistedDetails();
      renderDetails(true).querySelector('summary').click();
      await nextTask();
      expect(localStorage.getItem('test-key')).toBe('false');

      // Reload: a fresh server render with the Draft default, then the script.
      const reloaded = renderDetails(true);
      initPersistedDetails();

      expect(reloaded.open).toBe(false);
    });

    it('stores reopening too, so a closed Voting default opens on the next visit', async () => {
      initPersistedDetails();
      renderDetails(false).querySelector('summary').click();
      await nextTask();
      expect(localStorage.getItem('test-key')).toBe('true');

      const reloaded = renderDetails(false);
      initPersistedDetails();

      expect(reloaded.open).toBe(true);
    });

    it('re-applies the stored choice when an htmx swap ships the status default again', () => {
      localStorage.setItem('test-key', 'false');
      initPersistedDetails();
      // A status change re-sends the block as a partial, open again.
      const swapped = renderDetails(true);

      fireAfterSwap(swapped);

      expect(swapped.open).toBe(false);
    });

    it('ignores details without a storage key', async () => {
      document.body.innerHTML = '<details><summary>Other</summary></details>';
      initPersistedDetails();

      document.querySelector('summary').click();
      await nextTask();

      expect(localStorage.length).toBe(0);
    });
  });

  describe('initDeleteDialogs without dialog APIs', () => {
    beforeAll(() => {
      initDeleteDialogs();
    });

    afterEach(() => {
      document.body.innerHTML = '';
    });

    it('does nothing when the target lacks showModal or close', () => {
      const trigger = document.createElement('button');
      trigger.setAttribute('data-open-dialog', 'not-a-dialog');
      const notDialog = document.createElement('div');
      notDialog.id = 'not-a-dialog';
      const dismiss = document.createElement('button');
      dismiss.setAttribute('data-dismiss-dialog', '');
      document.body.append(trigger, notDialog, dismiss);

      trigger.click();
      dismiss.click();

      expect(notDialog.hasAttribute('open')).toBe(false);
    });
  });

  describe('picker locale resolution', () => {
    let realAirDatepicker;
    let realLocale;

    beforeEach(() => {
      realAirDatepicker = window.AirDatepicker;
      realLocale = window.AirDatepickerLocale;
      document.body.innerHTML = '';
    });

    afterEach(() => {
      window.AirDatepicker = realAirDatepicker;
      window.AirDatepickerLocale = realLocale;
      document.body.innerHTML = '';
    });

    it('falls back to de-CH when the document language has no locale', () => {
      const instances = [];
      window.AirDatepicker = class {
        constructor(_input, options) {
          this.opts = options;
          instances.push(this);
        }

        destroy() {}

        show() {}
      };
      window.AirDatepickerLocale = {
        'de-CH': {
          dateFormat: 'dd.MM.yyyy',
          timeFormat: 'HH:mm',
          hours: 'Stunden',
          minutes: 'Minuten',
        },
      };
      document.documentElement.lang = 'fr-CH';
      const input = document.createElement('input');
      document.body.append(input);

      initDatePicker(input, null);

      expect(instances).toHaveLength(1);
      expect(instances[0].opts.locale.dateFormat).toBe('dd.MM.yyyy');
    });

    it('no-ops when neither the language nor de-CH is available', () => {
      window.AirDatepicker = class {
        constructor() {
          throw new Error('should not mount');
        }
      };
      window.AirDatepickerLocale = {};
      document.documentElement.lang = 'fr-CH';
      const input = document.createElement('input');
      document.body.append(input);

      expect(() => initDatePicker(input, null)).not.toThrow();
    });

    it('no-ops when the locale bundle is not loaded', () => {
      window.AirDatepicker = class {
        constructor() {
          throw new Error('should not mount');
        }
      };
      window.AirDatepickerLocale = undefined;
      const input = document.createElement('input');
      document.body.append(input);

      expect(() => initDatePicker(input, null)).not.toThrow();
    });
  });

  describe('mountPicker recovery from an unparseable echoed value', () => {
    it('retries without a selection', () => {
      const created = [];
      const realAirDatepicker = window.AirDatepicker;
      const realLocale = window.AirDatepickerLocale;
      window.AirDatepicker = class {
        constructor(_input, options) {
          if (options.selectedDates.length > 0) {
            throw new Error('bad date');
          }
          created.push(options.selectedDates);
        }

        destroy() {}

        show() {}
      };
      window.AirDatepickerLocale = {
        'de-CH': { dateFormat: 'dd.MM.yyyy', timeFormat: 'HH:mm', hours: 'H', minutes: 'M' },
      };
      document.documentElement.lang = 'de-CH';
      const input = document.createElement('input');
      input.id = 'proposedDateTime';
      input.value = 'not-a-date';
      document.body.append(input);

      initProposedDateTimePicker();

      expect(created).toEqual([[]]);
      window.AirDatepicker = realAirDatepicker;
      window.AirDatepickerLocale = realLocale;
      document.body.innerHTML = '';
    });
  });

  describe('mountPicker with an echoed date whose time does not parse', () => {
    let realAirDatepicker;
    let realLocale;

    beforeEach(() => {
      realAirDatepicker = window.AirDatepicker;
      realLocale = window.AirDatepickerLocale;
      window.AirDatepickerLocale = {
        'de-CH': { dateFormat: 'dd.MM.yyyy', timeFormat: 'HH:mm', hours: 'H', minutes: 'M' },
      };
      document.documentElement.lang = 'de-CH';
    });

    afterEach(() => {
      window.AirDatepicker = realAirDatepicker;
      window.AirDatepickerLocale = realLocale;
      document.body.innerHTML = '';
    });

    it('opens without a selection', () => {
      const created = [];
      window.AirDatepicker = class {
        constructor(_input, options) {
          created.push(options.selectedDates);
        }

        destroy() {}
      };
      const input = document.createElement('input');
      input.id = 'proposedDateTime';
      input.value = '11.02.2027 25:99';
      document.body.append(input);

      initProposedDateTimePicker();

      expect(created).toEqual([[]]);
    });

    it('tolerates the picker showing before it is constructed', () => {
      window.AirDatepicker = class {
        constructor(_input, options) {
          options.onShow();
        }

        destroy() {}
      };
      const input = document.createElement('input');
      input.id = 'proposedDateTime';
      document.body.append(input);

      expect(() => initProposedDateTimePicker()).not.toThrow();
    });
  });

  describe('initGeneratorDatePickers with a missing field', () => {
    it('skips a From/To field that is not in the DOM', () => {
      const realAirDatepicker = window.AirDatepicker;
      const realLocale = window.AirDatepickerLocale;
      window.AirDatepicker = class {
        constructor() {
          throw new Error('should not mount');
        }
      };
      window.AirDatepickerLocale = {
        'de-CH': { dateFormat: 'dd.MM.yyyy', timeFormat: 'HH:mm', hours: 'H', minutes: 'M' },
      };
      document.documentElement.lang = 'de-CH';
      document.body.innerHTML = '';

      expect(() => initGeneratorDatePickers()).not.toThrow();
      window.AirDatepicker = realAirDatepicker;
      window.AirDatepickerLocale = realLocale;
    });
  });

  describe('patchTimeSliderLabels via the picker onShow', () => {
    const fakeInstances = [];

    class FakeAirDatepicker {
      constructor(input, options) {
        this.input = input;
        this.opts = options;
        this.$datepicker = document.createElement('div');
        this.$datepicker.innerHTML = '<input type="range"><input type="range"><input type="range">';
        fakeInstances.push(this);
      }

      destroy() {}

      show() {}
    }

    let realAirDatepicker;
    let realLocale;

    beforeEach(() => {
      realAirDatepicker = window.AirDatepicker;
      realLocale = window.AirDatepickerLocale;
      window.AirDatepicker = FakeAirDatepicker;
      window.AirDatepickerLocale = {
        'de-CH': {
          dateFormat: 'dd.MM.yyyy',
          timeFormat: 'HH:mm',
          hours: 'Stunden',
          minutes: 'Minuten',
        },
      };
      document.documentElement.lang = 'de-CH';
      fakeInstances.length = 0;
      const input = document.createElement('input');
      input.id = 'proposedDateTime';
      const button = document.createElement('button');
      button.id = 'proposedDateTimePicker';
      document.body.append(input, button);
    });

    afterEach(() => {
      window.AirDatepicker = realAirDatepicker;
      window.AirDatepickerLocale = realLocale;
      document.body.innerHTML = '';
    });

    it('labels the hour and minute sliders and blanks any extra slider', () => {
      initProposedDateTimePicker();
      expect(fakeInstances).toHaveLength(1);
      const picker = fakeInstances[0];

      picker.opts.onShow();

      const sliders = picker.$datepicker.querySelectorAll('input[type="range"]');
      expect(sliders[0].getAttribute('aria-label')).toBe('Stunden');
      expect(sliders[1].getAttribute('aria-label')).toBe('Minuten');
      expect(sliders[2].getAttribute('aria-label')).toBe('');
    });
  });
});

describe('toTimeToken', () => {
  it('formats a 24h clock with zero-padded HH:mm', () => {
    expect(toTimeToken(18, 0, true)).toBe('18:00');
    expect(toTimeToken(8, 5, true)).toBe('08:05');
  });

  it('formats a 12h clock with an am/pm marker', () => {
    expect(toTimeToken(18, 0, false)).toBe('06:00 pm');
    expect(toTimeToken(6, 5, false)).toBe('06:05 am');
    expect(toTimeToken(0, 30, false)).toBe('12:30 am');
    expect(toTimeToken(12, 0, false)).toBe('12:00 pm');
  });
});

describe('parseTimeToken', () => {
  it('round-trips 24h tokens', () => {
    expect(parseTimeToken('18:00', true)).toEqual({ h: 18, m: 0 });
    expect(parseTimeToken('8:05', true)).toEqual({ h: 8, m: 5 });
  });

  it('round-trips 12h tokens with am/pm normalisation', () => {
    expect(parseTimeToken('06:00 pm', false)).toEqual({ h: 18, m: 0 });
    expect(parseTimeToken('12:30 am', false)).toEqual({ h: 0, m: 30 });
    expect(parseTimeToken('12:00 pm', false)).toEqual({ h: 12, m: 0 });
    expect(parseTimeToken('11:15 am', false)).toEqual({ h: 11, m: 15 });
  });

  it('rejects empty, unparseable, and out-of-range input', () => {
    expect(parseTimeToken('', true)).toBeUndefined();
    expect(parseTimeToken('abc', true)).toBeUndefined();
    expect(parseTimeToken('24:00', true)).toBeUndefined();
    expect(parseTimeToken('18:60', true)).toBeUndefined();
    expect(parseTimeToken('6:00', false)).toBeUndefined();
    expect(parseTimeToken('13:00 pm', false)).toBeUndefined();
  });
});

describe('generator slate storage', () => {
  afterEach(() => {
    localStorage.clear();
  });

  it('writes and reads a slate round-trip', () => {
    writeGeneratorSlate('k', { times: { 0: { h: 18, m: 0 } }, venue: 2 });
    expect(readGeneratorSlate('k')).toEqual({ times: { 0: { h: 18, m: 0 } }, venue: 2 });
  });

  it('returns undefined when no slate is stored', () => {
    expect(readGeneratorSlate('missing')).toBeUndefined();
  });

  it('returns undefined on corrupt JSON', () => {
    localStorage.setItem('k', '{not json');
    expect(readGeneratorSlate('k')).toBeUndefined();
  });

  it('returns undefined on a non-object value', () => {
    localStorage.setItem('k', '"just a string"');
    expect(readGeneratorSlate('k')).toBeUndefined();
  });

  it('no-ops when localStorage is unavailable', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied');
    });
    expect(readGeneratorSlate('k')).toBeUndefined();
    expect(() => writeGeneratorSlate('k', { times: {} })).not.toThrow();
  });
});

describe('initGeneratorMemory', () => {
  function installGeneratorForm(key = 'postpony-generator-test') {
    const form = document.createElement('form');
    form.setAttribute('data-generator-memory-key', key);
    for (let i = 0; i < 7; i += 1) {
      const input = document.createElement('input');
      input.setAttribute('name', 'time[]');
      form.appendChild(input);
      const limit = document.createElement('select');
      limit.setAttribute('name', 'venueOccupancyLimit[]');
      limit.append(...['', '1', '2', '3', '4'].map((value) => new Option(value, value)));
      form.appendChild(limit);
    }
    const select = document.createElement('select');
    select.id = 'generateVenueNumber';
    for (let v = 1; v <= 3; v += 1) {
      const option = document.createElement('option');
      option.value = String(v);
      option.textContent = String(v);
      select.appendChild(option);
    }
    form.appendChild(select);
    document.body.appendChild(form);
    return form;
  }

  function limitSelects(form) {
    return form.querySelectorAll('select[name="venueOccupancyLimit[]"]');
  }

  let realLocale;
  let realLang;

  beforeAll(() => {
    initGeneratorMemory();
  });

  beforeEach(() => {
    realLocale = window.AirDatepickerLocale;
    realLang = document.documentElement.lang;
    window.AirDatepickerLocale = { 'en-US': { timeFormat: 'hh:mm aa' } };
    document.documentElement.lang = 'en-US';
    document.body.innerHTML = '';
    localStorage.clear();
  });

  afterEach(() => {
    window.AirDatepickerLocale = realLocale;
    document.documentElement.lang = realLang;
    document.body.innerHTML = '';
    localStorage.clear();
  });

  it('persists the slate on submit and clears times for an empty grid', () => {
    const form = installGeneratorForm();
    const inputs = form.querySelectorAll('input[name="time[]"]');
    inputs[0].value = '06:00 pm';
    inputs[3].value = '08:00 pm';
    form.querySelector('#generateVenueNumber').value = '2';
    form.dispatchEvent(new Event('submit', { bubbles: true }));

    expect(JSON.parse(localStorage.getItem('postpony-generator-test'))).toEqual({
      times: { 0: { h: 18, m: 0 }, 3: { h: 20, m: 0 } },
      venue: 2,
    });

    inputs[0].value = '';
    inputs[3].value = '';
    form.querySelector('#generateVenueNumber').value = '1';
    form.dispatchEvent(new Event('submit', { bubbles: true }));

    expect(JSON.parse(localStorage.getItem('postpony-generator-test'))).toEqual({ times: {} });
  });

  it('drops unparseable rows from the captured slate', () => {
    const form = installGeneratorForm();
    const inputs = form.querySelectorAll('input[name="time[]"]');
    inputs[0].value = '06:00 pm';
    inputs[1].value = 'not a time';
    form.dispatchEvent(new Event('submit', { bubbles: true }));

    expect(JSON.parse(localStorage.getItem('postpony-generator-test'))).toEqual({
      times: { 0: { h: 18, m: 0 } },
    });
  });

  it('persists the limits of rows with and without a time', () => {
    const form = installGeneratorForm();
    form.querySelectorAll('input[name="time[]"]')[5].value = '08:00 pm';
    limitSelects(form)[5].value = '2';
    limitSelects(form)[2].value = '3';
    form.dispatchEvent(new Event('submit', { bubbles: true }));

    expect(JSON.parse(localStorage.getItem('postpony-generator-test'))).toEqual({
      times: { 5: { h: 20, m: 0 } },
      limits: { 2: 3, 5: 2 },
    });
  });

  it('forgets a stored limit when its row is submitted with "No limit"', () => {
    localStorage.setItem(
      'postpony-generator-test',
      JSON.stringify({ times: {}, limits: { 2: 3, 5: 2 } }),
    );
    const form = installGeneratorForm();
    limitSelects(form)[2].value = '3';
    form.dispatchEvent(new Event('submit', { bubbles: true }));

    expect(JSON.parse(localStorage.getItem('postpony-generator-test'))).toEqual({
      times: {},
      limits: { 2: 3 },
    });
  });

  it('keeps the limits when every time is cleared', () => {
    const form = installGeneratorForm();
    const inputs = form.querySelectorAll('input[name="time[]"]');
    inputs[5].value = '08:00 pm';
    limitSelects(form)[5].value = '2';
    form.dispatchEvent(new Event('submit', { bubbles: true }));
    inputs[5].value = '';
    form.dispatchEvent(new Event('submit', { bubbles: true }));

    expect(JSON.parse(localStorage.getItem('postpony-generator-test'))).toEqual({
      times: {},
      limits: { 5: 2 },
    });
  });

  it('ignores submits from forms without the memory key', () => {
    const form = document.createElement('form');
    document.body.appendChild(form);
    form.dispatchEvent(new Event('submit', { bubbles: true }));

    expect(localStorage.length).toBe(0);
  });

  it('prefills empty time rows and the venue from the stored slate', () => {
    localStorage.setItem(
      'postpony-generator-test',
      JSON.stringify({ times: { 0: { h: 18, m: 0 }, 3: { h: 20, m: 0 } }, venue: 2 }),
    );
    const form = installGeneratorForm();
    document.dispatchEvent(new Event('htmx:after:settle'));

    const inputs = form.querySelectorAll('input[name="time[]"]');
    expect(inputs[0].value).toBe('06:00 pm');
    expect(inputs[1].value).toBe('');
    expect(inputs[3].value).toBe('08:00 pm');
    expect(form.querySelector('#generateVenueNumber').value).toBe('2');
  });

  it.each([
    ['the first option is the default', undefined],
    ['the server rendered a selected option', 1],
  ])('keeps the venue the Organizer chose before the prefill when %s', (_case, rendered) => {
    localStorage.setItem('postpony-generator-test', JSON.stringify({ times: {}, venue: 2 }));
    const form = installGeneratorForm();
    const venue = form.querySelector('#generateVenueNumber');
    if (rendered !== undefined) venue.options[rendered - 1].defaultSelected = true;
    venue.value = '3';
    document.dispatchEvent(new Event('htmx:after:settle'));

    expect(venue.value).toBe('3');
  });

  it('does not overwrite a non-empty (server-echoed) row', () => {
    localStorage.setItem(
      'postpony-generator-test',
      JSON.stringify({ times: { 0: { h: 18, m: 0 } } }),
    );
    const form = installGeneratorForm();
    form.querySelectorAll('input[name="time[]"]')[0].value = '07:00 pm';
    document.dispatchEvent(new Event('htmx:after:settle'));

    expect(form.querySelectorAll('input[name="time[]"]')[0].value).toBe('07:00 pm');
  });

  it('prefills the stored limits, with and without a time in the row', () => {
    localStorage.setItem(
      'postpony-generator-test',
      JSON.stringify({ times: { 5: { h: 20, m: 0 } }, limits: { 2: 3, 5: 2 } }),
    );
    const form = installGeneratorForm();
    document.dispatchEvent(new Event('htmx:after:settle'));

    expect(Array.from(limitSelects(form), (select) => select.value)).toEqual([
      '',
      '',
      '3',
      '',
      '',
      '2',
      '',
    ]);
  });

  it('does not overwrite a server-echoed limit', () => {
    localStorage.setItem(
      'postpony-generator-test',
      JSON.stringify({ times: {}, limits: { 5: 2 } }),
    );
    const form = installGeneratorForm();
    limitSelects(form)[5].value = '4';
    document.dispatchEvent(new Event('htmx:after:settle'));

    expect(limitSelects(form)[5].value).toBe('4');
  });

  it.each([
    ['an entry without limits', undefined],
    ['limits that are null', null],
    ['limits that are not an object', 'corrupt'],
    ['a limit that is not a number', { 0: '2' }],
    ['a limit that is not an option', { 0: 9 }],
  ])('shows "No limit" and still prefills the times for %s', (_case, limits) => {
    localStorage.setItem(
      'postpony-generator-test',
      JSON.stringify({ times: { 0: { h: 18, m: 0 } }, limits }),
    );
    const form = installGeneratorForm();
    document.dispatchEvent(new Event('htmx:after:settle'));

    // The index, not the value: a select without a selection also has the value ''.
    expect(Array.from(limitSelects(form), (select) => select.selectedIndex)).toEqual(
      Array(7).fill(0),
    );
    expect(form.querySelectorAll('input[name="time[]"]')[0].value).toBe('06:00 pm');
  });

  it('keeps the default venue when the stored number is not an option', () => {
    localStorage.setItem(
      'postpony-generator-test',
      JSON.stringify({ times: { 0: { h: 18, m: 0 } }, venue: 99 }),
    );
    const form = installGeneratorForm();
    document.dispatchEvent(new Event('htmx:after:settle'));

    expect(form.querySelector('#generateVenueNumber').value).toBe('1');
    expect(form.querySelectorAll('input[name="time[]"]')[0].value).toBe('06:00 pm');
  });

  it('reads times on a 24-hour clock when the locale bundle is not loaded', () => {
    window.AirDatepickerLocale = undefined;
    const form = installGeneratorForm();
    form.querySelectorAll('input[name="time[]"]')[0].value = '18:30';
    form.dispatchEvent(new Event('submit', { bubbles: true }));

    expect(JSON.parse(localStorage.getItem('postpony-generator-test'))).toEqual({
      times: { 0: { h: 18, m: 30 } },
    });
  });

  it('neither saves nor prefills a form with an empty memory key', () => {
    localStorage.setItem('', JSON.stringify({ times: { 0: { h: 18, m: 0 } } }));
    const form = installGeneratorForm('');
    form.querySelectorAll('input[name="time[]"]')[1].value = '07:00 pm';
    form.dispatchEvent(new Event('submit', { bubbles: true }));
    document.dispatchEvent(new Event('htmx:after:settle'));

    expect(localStorage.length).toBe(1);
    expect(form.querySelectorAll('input[name="time[]"]')[0].value).toBe('');
  });

  it('leaves the form untouched when no slate is stored', () => {
    const form = installGeneratorForm();
    form.querySelector('#generateVenueNumber').value = '3';
    document.dispatchEvent(new Event('htmx:after:settle'));

    expect(form.querySelectorAll('input[name="time[]"]')[0].value).toBe('');
    expect(form.querySelector('#generateVenueNumber').value).toBe('3');
  });

  it('prefills only the venue from a slate without times', () => {
    localStorage.setItem('postpony-generator-test', JSON.stringify({ venue: 3 }));
    const form = installGeneratorForm();
    document.dispatchEvent(new Event('htmx:after:settle'));

    expect(form.querySelectorAll('input[name="time[]"]')[0].value).toBe('');
    expect(form.querySelector('#generateVenueNumber').value).toBe('3');
  });

  it('prefills the times of a form without a venue picker', () => {
    localStorage.setItem(
      'postpony-generator-test',
      JSON.stringify({ times: { 0: { h: 18, m: 0 } }, venue: 2 }),
    );
    const form = installGeneratorForm();
    form.querySelector('#generateVenueNumber').remove();
    document.dispatchEvent(new Event('htmx:after:settle'));

    expect(form.querySelectorAll('input[name="time[]"]')[0].value).toBe('06:00 pm');
  });
});

describe('initDatePicker with the real air-datepicker', () => {
  // The vendor bundles are classic scripts that set window globals; run them
  // as such, then remove the globals so the no-op specs above stay valid.
  beforeAll(() => {
    for (const source of [airDatepickerSource, airDatepickerLocalesSource]) {
      const script = document.createElement('script');
      script.textContent = source;
      document.head.appendChild(script);
    }
    document.documentElement.lang = 'de-CH';
    initPickerClose();
  });

  afterAll(() => {
    delete window.AirDatepicker;
    delete window.AirDatepickerLocale;
  });

  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('keeps a prefilled date when the user clicks the selected day to confirm it', async () => {
    const input = document.createElement('input');
    input.value = '11.02.2027';
    const button = document.createElement('button');
    document.body.append(input, button);
    initDatePicker(input, button);

    button.click();
    const selectedDay = document.querySelector('.air-datepicker-cell.-day-.-selected-');
    expect(selectedDay?.textContent).toBe('11');
    await userEvent.click(selectedDay);

    expect(input.value).toBe('11.02.2027');
  });

  /** A date field and a time field with their buttons, and another field after them. */
  function installFields() {
    document.body.innerHTML = `
      <input id="fromDate" value="11.02.2027" /><button id="fromDate-picker">Open calendar</button>
      <input id="time-0" name="time[]" /><button id="time-0-picker">Open time picker</button>
      <input id="other" />`;
    initGeneratorDatePickers();
    initGeneratorTimePickers();
    return document.getElementById('other');
  }

  const openPickers = () => document.querySelectorAll('.air-datepicker.-active-');

  describe('picking a day', () => {
    const day = (text) =>
      [...document.querySelectorAll('.air-datepicker-cell.-day-:not(.-other-month-)')].find(
        (cell) => cell.textContent === text,
      );

    it.each([
      { what: 'another day', text: '18', value: '18.02.2027' },
      { what: 'the day already selected', text: '11', value: '11.02.2027' },
    ])(
      'closes a date picker and returns the focus to its button: $what',
      async ({ text, value }) => {
        installFields();
        const button = document.getElementById('fromDate-picker');
        await userEvent.click(button);

        await userEvent.click(day(text));

        expect(document.getElementById('fromDate').value).toBe(value);
        expect(openPickers()).toHaveLength(0);
        expect(document.activeElement).toBe(button);
      },
    );

    it('closes a date picker when Enter picks the day', async () => {
      installFields();
      const input = document.getElementById('fromDate');
      const button = document.getElementById('fromDate-picker');
      await userEvent.click(button);
      input.focus();

      await userEvent.keyboard('{ArrowRight}{Enter}');

      expect(input.value).toBe('12.02.2027');
      expect(openPickers()).toHaveLength(0);
      expect(document.activeElement).toBe(button);
    });

    it('leaves a date and time picker open: the time is still to choose', async () => {
      document.body.innerHTML =
        '<input id="both" value="11.02.2027 20:00" /><button id="b"></button>';
      const input = document.getElementById('both');
      const button = document.getElementById('b');
      initDatePicker(input, button, { showTime: true });
      await userEvent.click(button);

      await userEvent.click(day('18'));

      expect(input.value).toBe('18.02.2027 20:00');
      expect(openPickers()).toHaveLength(1);
    });
  });

  describe.each([
    { kind: 'date', inputId: 'fromDate', inside: '[data-action="next"]' },
    { kind: 'time', inputId: 'time-0', inside: 'input[name="hours"]' },
  ])('an open $kind picker', ({ inputId, inside }) => {
    let input;
    let button;
    let other;

    beforeEach(async () => {
      other = installFields();
      input = document.getElementById(inputId);
      button = document.getElementById(`${inputId}-picker`);
      await userEvent.click(button);
      expect(openPickers()).toHaveLength(1);
    });

    it('closes on Escape and keeps the focus on its button', async () => {
      await userEvent.keyboard('{Escape}');

      expect(openPickers()).toHaveLength(0);
      expect(document.activeElement).toBe(button);
    });

    it('returns the focus to its button when the browser did not focus it on the press', async () => {
      // Safari leaves the focus on the page when a button is pressed.
      button.blur();
      await userEvent.keyboard('{Escape}');

      expect(openPickers()).toHaveLength(0);
      expect(document.activeElement).toBe(button);
    });

    it('returns the focus to its button from a time slider or arrow inside it', async () => {
      const control = openPickers()[0].querySelector(inside);
      control.tabIndex = 0;
      control.focus();
      await userEvent.keyboard('{Escape}');

      expect(openPickers()).toHaveLength(0);
      expect(document.activeElement).toBe(button);
    });

    it('leaves the focus in its field when the user was typing there', async () => {
      await userEvent.click(input);
      expect(openPickers()).toHaveLength(1);
      await userEvent.keyboard('{Escape}');

      expect(openPickers()).toHaveLength(0);
      expect(document.activeElement).toBe(input);
    });

    it('leaves Escape to a dialog that lies over the page', async () => {
      const dialog = document.createElement('dialog');
      document.body.append(dialog);
      dialog.showModal();

      await userEvent.keyboard('{Escape}');
      expect(dialog.open).toBe(false);
      expect(openPickers()).toHaveLength(1);

      await userEvent.keyboard('{Escape}');
      expect(openPickers()).toHaveLength(0);
    });

    it('stays open on another key', async () => {
      await userEvent.keyboard('{Shift}');

      expect(openPickers()).toHaveLength(1);
    });

    it('closes on a press outside, which gets the focus', async () => {
      await userEvent.click(other);

      expect(openPickers()).toHaveLength(0);
      expect(document.activeElement).toBe(other);
    });

    it('stays open on a press inside it', async () => {
      await userEvent.click(openPickers()[0].querySelector(inside));

      expect(openPickers()).toHaveLength(1);
    });

    it('stays open when a drag that starts inside it ends outside', () => {
      const press = (type, on) => on.dispatchEvent(new PointerEvent(type, { bubbles: true }));
      press('pointerdown', openPickers()[0].querySelector(inside));
      press('pointerup', other);

      expect(openPickers()).toHaveLength(1);
    });

    it('closes on a second press on its button', async () => {
      await userEvent.click(button);

      expect(openPickers()).toHaveLength(0);
      expect(document.activeElement).toBe(button);
    });

    it('closes on a press on its button after a press inside put the focus in the field', async () => {
      await userEvent.click(openPickers()[0].querySelector(inside));
      expect(document.activeElement).toBe(input);
      await userEvent.click(button);

      expect(openPickers()).toHaveLength(0);
      expect(document.activeElement).toBe(button);
    });
  });

  it('opening a picker with the keyboard closes the other one', async () => {
    installFields();
    document.getElementById('fromDate-picker').focus();
    await userEvent.keyboard('{Enter}');
    const first = openPickers()[0];

    document.getElementById('time-0-picker').focus();
    await userEvent.keyboard('{Enter}');

    expect(openPickers()).toHaveLength(1);
    expect(openPickers()[0]).not.toBe(first);
  });

  it('opens and closes a picker that an htmx swap brought in', async () => {
    installFields();
    await userEvent.click(document.getElementById('time-0-picker'));
    installFields();
    expect(openPickers()).toHaveLength(0);

    await userEvent.click(document.getElementById('time-0-picker'));
    expect(openPickers()).toHaveLength(1);
    await userEvent.keyboard('{Escape}');
    expect(openPickers()).toHaveLength(0);
  });
});
