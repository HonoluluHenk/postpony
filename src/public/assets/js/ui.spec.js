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
  initHtmx,
  initLanguage,
  initPersistedDetails,
  initProposedDateTimePicker,
  initSortRadios,
  initThemeColor,
  initVoteForm,
  parseTimeToken,
  readGeneratorSlate,
  resyncSortRadios,
  shouldSwapErrorBody,
  toTimeToken,
  writeGeneratorSlate,
} from './ui.js';

describe('shouldSwapErrorBody', () => {
  // onError's answer to a thrown error on a partial request: the server retargets it at
  // the error area, so the alert shows only if the swap runs.
  it('swaps the retargeted error container, so a refused update shows its alert', () => {
    const html =
      '<div id="error-container"><div class="error padding white-text" role="alert">'
      + '<p>Reopen the postponement to change proposed dates or players.</p></div></div>';
    expect(shouldSwapErrorBody(html)).toBe(true);
  });

  // A handler's field validation partial (400): the form with its field error, plus
  // out-of-band parts such as the cleared error area.
  it('swaps a field-error body with out-of-band parts, so the error shows at its field', () => {
    const html =
      '<form id="add-date-form"><span id="proposedDateTime-error" class="error" role="alert">'
      + 'The date is after the planning window.</span></form>'
      + '<div id="error-container" hx-swap-oob="true"></div>';
    expect(shouldSwapErrorBody(html)).toBe(true);
  });

  // Nothing sends one any more; the guard keeps a stray one from wiping the swap target
  // with its empty remainder.
  it('does not swap an out-of-band-only body, so the swap target is not wiped', () => {
    const html =
      '<div id="error-container" hx-swap-oob="true"><div role="alert"><p>Session not found</p></div></div>';
    expect(shouldSwapErrorBody(html)).toBe(false);
  });

  it('swaps an empty or whitespace-only body: it has no out-of-band part to protect', () => {
    expect(shouldSwapErrorBody('')).toBe(true);
    expect(shouldSwapErrorBody('   ')).toBe(true);
  });
});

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

describe('initClipboard', () => {
  let descriptor;

  beforeEach(() => {
    descriptor = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: vi.fn().mockResolvedValue(undefined) },
      configurable: true,
    });
    vi.useFakeTimers();
    initClipboard();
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

    main.dispatchEvent(
      new CustomEvent('htmx:afterSettle', { bubbles: true, detail: { target: main } }),
    );

    expect(document.activeElement).toBe(title);
  });

  it('focuses the first heading in #main-content after settle', () => {
    const main = document.createElement('div');
    main.id = 'main-content';
    const h2 = document.createElement('h2');
    h2.textContent = 'Section Title';
    main.appendChild(h2);
    document.body.appendChild(main);
    cleanup = () => document.body.removeChild(main);

    main.dispatchEvent(
      new CustomEvent('htmx:afterSettle', {
        bubbles: true,
        detail: { target: main },
      }),
    );

    expect(h2.getAttribute('tabindex')).toBe('-1');
    expect(document.activeElement).toBe(h2);
  });

  it('focuses the first heading in #team-management after settle', () => {
    const el = document.createElement('div');
    el.id = 'team-management';
    const h3 = document.createElement('h3');
    h3.textContent = 'Teams';
    el.appendChild(h3);
    document.body.appendChild(el);
    cleanup = () => document.body.removeChild(el);

    el.dispatchEvent(
      new CustomEvent('htmx:afterSettle', {
        bubbles: true,
        detail: { target: el },
      }),
    );

    expect(h3.getAttribute('tabindex')).toBe('-1');
    expect(document.activeElement).toBe(h3);
  });

  it('focuses the first heading in #venue-management after settle', () => {
    const el = document.createElement('div');
    el.id = 'venue-management';
    const h4 = document.createElement('h4');
    h4.textContent = 'Venues';
    el.appendChild(h4);
    document.body.appendChild(el);
    cleanup = () => document.body.removeChild(el);

    el.dispatchEvent(
      new CustomEvent('htmx:afterSettle', {
        bubbles: true,
        detail: { target: el },
      }),
    );

    expect(h4.getAttribute('tabindex')).toBe('-1');
    expect(document.activeElement).toBe(h4);
  });

  it('focuses the first heading in #proposed-dates-management after settle', () => {
    const el = document.createElement('div');
    el.id = 'proposed-dates-management';
    const h2 = document.createElement('h2');
    h2.textContent = 'Dates';
    el.appendChild(h2);
    document.body.appendChild(el);
    cleanup = () => document.body.removeChild(el);

    el.dispatchEvent(
      new CustomEvent('htmx:afterSettle', {
        bubbles: true,
        detail: { target: el },
      }),
    );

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

    grid.dispatchEvent(
      new CustomEvent('htmx:afterSettle', {
        bubbles: true,
        detail: { elt: grid },
      }),
    );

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

    grid.dispatchEvent(
      new CustomEvent('htmx:afterSettle', {
        bubbles: true,
        detail: { elt: grid },
      }),
    );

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

    el.dispatchEvent(
      new CustomEvent('htmx:afterSettle', {
        bubbles: true,
        detail: { target: el },
      }),
    );

    expect(document.activeElement).toBe(checkbox);
    expect(h3.getAttribute('tabindex')).toBe(null);
  });

  it('ignores non-element event targets without throwing', () => {
    const event = new CustomEvent('htmx:afterSettle', {
      bubbles: true,
      detail: { target: document.createTextNode('text') },
    });
    expect(() => document.dispatchEvent(event)).not.toThrow();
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
    ['htmx:load', () => document.dispatchEvent(new Event('htmx:load'))],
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

describe('initVoteForm', () => {
  let form;
  let submitSpy;
  let spinner;
  let disabledAtSubmit;
  let yesButton;
  let noButton;
  let ifNecessaryButton;
  let cleanup;

  function buildVoteForm() {
    const f = document.createElement('form');
    f.innerHTML = [
      '<fieldset class="vote-radio-group"><legend>date-1</legend>',
      '<label><input type="radio" name="vote-date-1" value="Yes"><span>Yes</span></label>',
      '<label><input type="radio" name="vote-date-1" value="IfNecessary"><span>if necessary</span></label>',
      '<label><input type="radio" name="vote-date-1" value="No"><span>No</span></label>',
      '</fieldset>',
      '<fieldset class="vote-radio-group"><legend>date-2</legend>',
      '<label><input type="radio" name="vote-date-2" value="Yes"><span>Yes</span></label>',
      '<label><input type="radio" name="vote-date-2" value="IfNecessary"><span>if necessary</span></label>',
      '<label><input type="radio" name="vote-date-2" value="No"><span>No</span></label>',
      '</fieldset>',
    ].join('');
    yesButton = document.createElement('button');
    yesButton.type = 'button';
    yesButton.setAttribute('data-set-all', 'Yes');
    noButton = document.createElement('button');
    noButton.type = 'button';
    noButton.setAttribute('data-set-all', 'No');
    ifNecessaryButton = document.createElement('button');
    ifNecessaryButton.type = 'button';
    ifNecessaryButton.setAttribute('data-set-all', 'IfNecessary');
    f.appendChild(yesButton);
    f.appendChild(noButton);
    f.appendChild(ifNecessaryButton);
    return f;
  }

  function valueByName(dateName, value) {
    return form.querySelector(`input[name="vote-${dateName}"][value="${value}"]`);
  }

  function selectedValues() {
    return Array.from(form.querySelectorAll('input[type="radio"]'))
      .filter((radio) => radio.checked)
      .map((radio) => radio.value)
      .sort();
  }

  function changeRadio(dateName, value) {
    const radio = valueByName(dateName, value);
    radio.checked = true;
    radio.dispatchEvent(new Event('change', { bubbles: true }));
  }

  // Simulates the full-page reload / bfcache restore that clears the in-flight
  // busy state.
  function reload() {
    window.dispatchEvent(new Event('pageshow'));
  }

  // Simulates the HTMX swap that replaces #vote-region after a save.
  function swap() {
    document.dispatchEvent(
      new CustomEvent('htmx:afterSwap', {
        bubbles: true,
        detail: { elt: { nodeType: 1, id: 'vote-region' } },
      }),
    );
  }

  // Simulates a failed save request: HTMX fires afterRequest without a swap.
  function failRequest() {
    form.dispatchEvent(new CustomEvent('htmx:afterRequest', { bubbles: true }));
  }

  // Delegated on `document`, so wire it once; wiring per test would stack
  // listeners and multiply the submit spy.
  beforeAll(() => {
    spinner = { show: vi.fn() };
    initVoteForm(spinner);
  });

  beforeEach(() => {
    form = buildVoteForm();
    document.body.appendChild(form);
    sessionStorage.clear();
    submitSpy = vi.fn();
    disabledAtSubmit = null;
    vi.spyOn(form, 'requestSubmit').mockImplementation(() => {
      // HTMX captures the form values during requestSubmit(), so controls must
      // still be enabled at this point.
      disabledAtSubmit = valueByName('date-1', 'Yes').disabled;
      submitSpy();
    });
    spinner.show.mockClear();
    cleanup = () => form.remove();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('checks the matching radio in every date group and submits the form', () => {
    yesButton.click();
    expect(selectedValues()).toEqual(['Yes', 'Yes']);
    expect(submitSpy).toHaveBeenCalledTimes(1);
    reload();
    noButton.click();
    expect(selectedValues()).toEqual(['No', 'No']);
    expect(submitSpy).toHaveBeenCalledTimes(2);
    reload();
    ifNecessaryButton.click();
    expect(selectedValues()).toEqual(['IfNecessary', 'IfNecessary']);
    expect(submitSpy).toHaveBeenCalledTimes(3);
  });

  it('overwrites previously selected votes before submitting', () => {
    valueByName('date-1', 'Yes').checked = true;
    valueByName('date-2', 'IfNecessary').checked = true;

    noButton.click();

    expect(selectedValues()).toEqual(['No', 'No']);
    expect(valueByName('date-1', 'Yes').checked).toBe(false);
    expect(valueByName('date-2', 'IfNecessary').checked).toBe(false);
    expect(submitSpy).toHaveBeenCalledTimes(1);
  });

  it('marks the form busy, shows the spinner and disables controls after submit', () => {
    yesButton.click();

    expect(form.getAttribute('aria-busy')).toBe('true');
    expect(spinner.show).toHaveBeenCalledTimes(1);
    expect(disabledAtSubmit).toBe(false);
    expect(valueByName('date-1', 'Yes').disabled).toBe(true);
    expect(valueByName('date-2', 'Yes').disabled).toBe(true);
    expect(yesButton.disabled).toBe(true);
    expect(noButton.disabled).toBe(true);
    expect(ifNecessaryButton.disabled).toBe(true);
  });

  it('submits once after the debounce window when a vote radio changes', () => {
    vi.useFakeTimers();
    changeRadio('date-1', 'No');

    expect(submitSpy).not.toHaveBeenCalled();
    vi.advanceTimersByTime(399);
    expect(submitSpy).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(submitSpy).toHaveBeenCalledTimes(1);
  });

  it('submits once for two changes inside the debounce window', () => {
    vi.useFakeTimers();
    changeRadio('date-1', 'Yes');
    vi.advanceTimersByTime(200);
    changeRadio('date-2', 'No');

    // 400ms after the first change but only 200ms after the second: the timer
    // reset means nothing fires yet.
    vi.advanceTimersByTime(200);
    expect(submitSpy).not.toHaveBeenCalled();
    vi.advanceTimersByTime(200);
    expect(submitSpy).toHaveBeenCalledTimes(1);
  });

  describe('leaving the page', () => {
    let beacon;

    beforeEach(() => {
      vi.useFakeTimers();
      form.action = '/join/s-1/home/vote?playerId=p-1';
      beacon = vi.spyOn(navigator, 'sendBeacon').mockReturnValue(true);
    });

    afterEach(() => beacon.mockRestore());

    function leave() {
      window.dispatchEvent(new Event('pagehide'));
    }

    it('sends a choice still inside the debounce window, once', () => {
      changeRadio('date-1', 'No');
      leave();
      vi.advanceTimersByTime(1000);

      expect(beacon).toHaveBeenCalledTimes(1);
      const [url, body] = beacon.mock.calls[0];
      expect(url).toBe(form.action);
      expect(body.toString()).toBe('vote-date-1=No');
      expect(submitSpy).not.toHaveBeenCalled();
    });

    it('sends nothing when every choice is saved already', () => {
      changeRadio('date-1', 'No');
      vi.advanceTimersByTime(400);
      leave();

      expect(submitSpy).toHaveBeenCalledTimes(1);
      expect(beacon).not.toHaveBeenCalled();
    });

    it('sends nothing after a set-all click took over the waiting choice', () => {
      changeRadio('date-1', 'No');
      yesButton.click();
      leave();

      expect(beacon).not.toHaveBeenCalled();
    });
  });

  describe('choices made before the script ran', () => {
    function domReady() {
      document.dispatchEvent(new Event('DOMContentLoaded'));
    }

    it('saves a choice the server did not render, once', () => {
      vi.useFakeTimers();
      valueByName('date-2', 'Yes').checked = true;
      domReady();
      vi.advanceTimersByTime(1000);

      expect(submitSpy).toHaveBeenCalledTimes(1);
    });

    it('saves once when another choice is already waiting', () => {
      vi.useFakeTimers();
      changeRadio('date-1', 'No');
      domReady();
      vi.advanceTimersByTime(1000);

      expect(submitSpy).toHaveBeenCalledTimes(1);
    });

    it('saves nothing when the choices are the ones the server rendered', () => {
      valueByName('date-2', 'Yes').defaultChecked = true;
      domReady();

      expect(valueByName('date-2', 'Yes').checked).toBe(true);
      expect(submitSpy).not.toHaveBeenCalled();
    });
  });

  it('cancels a pending radio save when a set-all button is clicked', () => {
    vi.useFakeTimers();
    changeRadio('date-1', 'No');
    yesButton.click();

    expect(submitSpy).toHaveBeenCalledTimes(1);
    expect(selectedValues()).toEqual(['Yes', 'Yes']);
    vi.advanceTimersByTime(1000);
    expect(submitSpy).toHaveBeenCalledTimes(1);
  });

  it('ignores further set-all clicks while a save is pending', () => {
    yesButton.click();
    noButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));

    expect(submitSpy).toHaveBeenCalledTimes(1);
    expect(selectedValues()).toEqual(['Yes', 'Yes']);
  });

  it('ignores a radio change while a save is pending', () => {
    vi.useFakeTimers();
    yesButton.click();
    valueByName('date-1', 'No').dispatchEvent(new Event('change', { bubbles: true }));

    vi.advanceTimersByTime(1000);
    expect(submitSpy).toHaveBeenCalledTimes(1);
  });

  it('resets the busy state on pageshow so a back-navigation is not stuck', () => {
    yesButton.click();
    expect(form.getAttribute('aria-busy')).toBe('true');
    expect(yesButton.disabled).toBe(true);

    reload();

    expect(form.hasAttribute('aria-busy')).toBe(false);
    expect(yesButton.disabled).toBe(false);
    expect(valueByName('date-1', 'Yes').disabled).toBe(false);

    noButton.click();
    expect(submitSpy).toHaveBeenCalledTimes(2);
  });

  it('ignores changes to radios outside the vote rows', () => {
    const stray = document.createElement('input');
    stray.type = 'radio';
    stray.name = 'vote-stray';
    stray.value = 'Yes';
    form.appendChild(stray);

    stray.checked = true;
    stray.dispatchEvent(new Event('change', { bubbles: true }));

    expect(submitSpy).not.toHaveBeenCalled();
  });

  it('ignores a set-all button carrying an unknown vote value', () => {
    const rogue = document.createElement('button');
    rogue.type = 'button';
    rogue.setAttribute('data-set-all', 'Maybe');
    form.appendChild(rogue);

    rogue.click();

    expect(submitSpy).not.toHaveBeenCalled();
  });

  it('ignores vote controls that are not inside a form', () => {
    const orphanGroup = document.createElement('fieldset');
    orphanGroup.className = 'vote-radio-group';
    const orphanRadio = document.createElement('input');
    orphanRadio.type = 'radio';
    orphanRadio.name = 'vote-orphan';
    orphanRadio.value = 'Yes';
    orphanGroup.appendChild(orphanRadio);
    const orphanButton = document.createElement('button');
    orphanButton.type = 'button';
    orphanButton.setAttribute('data-set-all', 'Yes');
    document.body.appendChild(orphanGroup);
    document.body.appendChild(orphanButton);

    orphanButton.click();
    orphanRadio.checked = true;
    orphanRadio.dispatchEvent(new Event('change', { bubbles: true }));

    expect(submitSpy).not.toHaveBeenCalled();

    document.body.removeChild(orphanGroup);
    document.body.removeChild(orphanButton);
  });

  it('works for a set-all button injected after initialization', () => {
    const late = document.createElement('button');
    late.type = 'button';
    late.setAttribute('data-set-all', 'IfNecessary');
    form.appendChild(late);

    late.click();

    expect(selectedValues()).toEqual(['IfNecessary', 'IfNecessary']);
    expect(submitSpy).toHaveBeenCalledTimes(1);
  });

  it('remembers the changed radio (name + value) before submitting', () => {
    vi.useFakeTimers();
    changeRadio('date-1', 'No');
    vi.advanceTimersByTime(400);

    expect(JSON.parse(sessionStorage.getItem('postpony-vote-focus'))).toEqual({
      name: 'vote-date-1',
      value: 'No',
    });
  });

  it('remembers the set-all button value before submitting', () => {
    yesButton.click();

    expect(JSON.parse(sessionStorage.getItem('postpony-vote-focus'))).toEqual({ value: 'Yes' });
  });

  it('remembers the last radio when two changes land inside the debounce window', () => {
    vi.useFakeTimers();
    changeRadio('date-1', 'Yes');
    changeRadio('date-2', 'No');
    vi.advanceTimersByTime(400);

    expect(JSON.parse(sessionStorage.getItem('postpony-vote-focus'))).toEqual({
      name: 'vote-date-2',
      value: 'No',
    });
  });

  it('restores focus to the changed radio after the swap without scrolling', () => {
    sessionStorage.setItem(
      'postpony-vote-focus',
      JSON.stringify({ name: 'vote-date-1', value: 'No' }),
    );
    const radio = valueByName('date-1', 'No');
    const focusSpy = vi.spyOn(radio, 'focus');

    swap();

    expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });
    expect(document.activeElement).toBe(radio);
    expect(sessionStorage.getItem('postpony-vote-focus')).toBe(null);
  });

  it('restores focus to the set-all button after the swap', () => {
    sessionStorage.setItem('postpony-vote-focus', JSON.stringify({ value: 'No' }));
    const focusSpy = vi.spyOn(noButton, 'focus');

    swap();

    expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });
    expect(document.activeElement).toBe(noButton);
    expect(sessionStorage.getItem('postpony-vote-focus')).toBe(null);
  });

  // Ticket 39: Escape dismissed the control's tooltip; the save swap must not bring it back.
  function wrapInDismissedOption(control) {
    const option = document.createElement('div');
    option.className = 'vote-option';
    option.setAttribute('data-tooltip-dismissed', '');
    control.replaceWith(option);
    option.append(control);
    return option;
  }

  it("remembers that the changed control's tooltip was dismissed", () => {
    wrapInDismissedOption(noButton);

    noButton.click();

    expect(JSON.parse(sessionStorage.getItem('postpony-vote-focus'))).toEqual({
      value: 'No',
      dismissed: true,
    });
  });

  it("keeps the restored control's tooltip dismissed after the swap", () => {
    sessionStorage.setItem('postpony-vote-focus', JSON.stringify({ value: 'No', dismissed: true }));
    const option = wrapInDismissedOption(noButton);
    option.removeAttribute('data-tooltip-dismissed');

    swap();

    expect(document.activeElement).toBe(noButton);
    expect(option.hasAttribute('data-tooltip-dismissed')).toBe(true);
  });

  it('leaves focus untouched and does not throw when the remembered target is gone', () => {
    sessionStorage.setItem(
      'postpony-vote-focus',
      JSON.stringify({ name: 'vote-deleted', value: 'Yes' }),
    );
    const before = document.activeElement;

    expect(() => swap()).not.toThrow();

    expect(document.activeElement).toBe(before);
    expect(sessionStorage.getItem('postpony-vote-focus')).toBe(null);
  });

  it('ignores a corrupt focus record without throwing', () => {
    sessionStorage.setItem('postpony-vote-focus', 'not-json');

    expect(() => swap()).not.toThrow();
    expect(sessionStorage.getItem('postpony-vote-focus')).toBe(null);
  });

  it('keeps focus on a chip the Participant opened while the save was under way', () => {
    sessionStorage.setItem(
      'postpony-vote-focus',
      JSON.stringify({ name: 'vote-date-1', value: 'No' }),
    );
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.setAttribute('popovertarget', 'venue-date-2-details');
    form.appendChild(chip);
    chip.focus();

    swap();

    expect(document.activeElement).toBe(chip);
    expect(sessionStorage.getItem('postpony-vote-focus')).toBe(null);
  });

  it('restores focus when the swap event names the region as its target', () => {
    sessionStorage.setItem('postpony-vote-focus', JSON.stringify({ value: 'No' }));
    const region = document.createElement('div');
    region.id = 'vote-region';
    document.body.appendChild(region);

    region.dispatchEvent(new CustomEvent('htmx:afterSwap', { bubbles: true }));

    expect(document.activeElement).toBe(noButton);
    region.remove();
  });

  it('ignores a swap outside the vote region', () => {
    sessionStorage.setItem(
      'postpony-vote-focus',
      JSON.stringify({ name: 'vote-date-1', value: 'No' }),
    );
    const radio = valueByName('date-1', 'No');
    const focusSpy = vi.spyOn(radio, 'focus');

    document.dispatchEvent(
      new CustomEvent('htmx:afterSwap', {
        bubbles: true,
        detail: { elt: { nodeType: 1, id: 'edit-grid' } },
      }),
    );

    expect(focusSpy).not.toHaveBeenCalled();
    expect(sessionStorage.getItem('postpony-vote-focus')).not.toBe(null);
  });

  it('resets the busy state when the save request fails without a swap', () => {
    yesButton.click();
    expect(form.getAttribute('aria-busy')).toBe('true');
    expect(yesButton.disabled).toBe(true);

    failRequest();

    expect(form.hasAttribute('aria-busy')).toBe(false);
    expect(yesButton.disabled).toBe(false);

    noButton.click();
    expect(submitSpy).toHaveBeenCalledTimes(2);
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

  it('initHtmx is a no-op when htmx is absent', () => {
    const mockSpinner = {
      show() {},
      hide() {},
    };
    expect(() => initHtmx(mockSpinner)).not.toThrow();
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
  describe('initHtmx with htmx present', () => {
    it('configures htmx and drives the spinner from the request lifecycle', () => {
      const spinner = { show: vi.fn(), hide: vi.fn() };
      vi.stubGlobal('htmx', { config: { defaultSwapStyle: '' } });

      initHtmx(spinner);

      expect(htmx.config.defaultSwapStyle).toBe('outerHTML');
      document.dispatchEvent(new Event('htmx:beforeRequest'));
      document.dispatchEvent(new Event('htmx:afterRequest'));
      document.dispatchEvent(new Event('htmx:responseError'));
      document.dispatchEvent(new Event('htmx:sendError'));
      document.dispatchEvent(new Event('htmx:timeout'));
      document.dispatchEvent(new Event('htmx:historyCacheMiss'));
      document.dispatchEvent(new Event('htmx:historyRestore'));
      expect(spinner.show).toHaveBeenCalledTimes(2);
      expect(spinner.hide).toHaveBeenCalledTimes(5);

      const err = new CustomEvent('htmx:beforeOnLoad', {
        detail: {
          xhr: { status: 400, responseText: '<div>base</div>' },
          shouldSwap: true,
          isError: true,
        },
      });
      document.dispatchEvent(err);
      expect(err.detail.shouldSwap).toBe(true);
      expect(err.detail.isError).toBe(false);

      const ok = new CustomEvent('htmx:beforeOnLoad', {
        detail: { xhr: { status: 200, responseText: '' }, shouldSwap: true, isError: false },
      });
      document.dispatchEvent(ok);
      expect(ok.detail.shouldSwap).toBe(true);

      vi.unstubAllGlobals();
    });
  });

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

  describe('initFocusManagement fallbacks', () => {
    beforeAll(() => {
      initFocusManagement();
    });

    it('handles missing detail, headingless targets, and non-section elements', () => {
      document.dispatchEvent(new Event('htmx:afterSettle'));

      const main = document.createElement('div');
      main.id = 'main-content';
      document.body.append(main);
      document.dispatchEvent(new CustomEvent('htmx:afterSettle', { detail: { elt: main } }));

      const plain = document.createElement('div');
      document.body.append(plain);
      document.dispatchEvent(new CustomEvent('htmx:afterSettle', { detail: { elt: plain } }));

      const section = document.createElement('div');
      section.id = 'team-management';
      document.body.append(section);
      document.dispatchEvent(new CustomEvent('htmx:afterSettle', { detail: { elt: section } }));

      expect(main.querySelector('h2, h3, h4')).toBe(null);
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
      // A status change re-sends the block out of band, open again.
      const swapped = renderDetails(true);

      document.body.dispatchEvent(new Event('htmx:afterSwap'));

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

  describe('restoreVoteFocus fallbacks', () => {
    beforeAll(() => {
      initVoteForm({
        show() {},
      });
    });

    it('returns quietly without a focus record or a vote form', () => {
      sessionStorage.clear();
      window.dispatchEvent(new Event('pageshow'));

      sessionStorage.setItem(
        'postpony-vote-focus',
        JSON.stringify({ name: 'vote-x', value: 'Yes' }),
      );
      expect(() => window.dispatchEvent(new Event('pageshow'))).not.toThrow();
      expect(document.querySelector('.vote-radio-group')).toBe(null);
      sessionStorage.clear();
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
    vi.restoreAllMocks();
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
    document.dispatchEvent(new Event('htmx:afterSettle'));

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
    document.dispatchEvent(new Event('htmx:afterSettle'));

    expect(venue.value).toBe('3');
  });

  it('does not overwrite a non-empty (server-echoed) row', () => {
    localStorage.setItem(
      'postpony-generator-test',
      JSON.stringify({ times: { 0: { h: 18, m: 0 } } }),
    );
    const form = installGeneratorForm();
    form.querySelectorAll('input[name="time[]"]')[0].value = '07:00 pm';
    document.dispatchEvent(new Event('htmx:afterSettle'));

    expect(form.querySelectorAll('input[name="time[]"]')[0].value).toBe('07:00 pm');
  });

  it('prefills the stored limits, with and without a time in the row', () => {
    localStorage.setItem(
      'postpony-generator-test',
      JSON.stringify({ times: { 5: { h: 20, m: 0 } }, limits: { 2: 3, 5: 2 } }),
    );
    const form = installGeneratorForm();
    document.dispatchEvent(new Event('htmx:afterSettle'));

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
    document.dispatchEvent(new Event('htmx:afterSettle'));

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
    document.dispatchEvent(new Event('htmx:afterSettle'));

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
    document.dispatchEvent(new Event('htmx:afterSettle'));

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
    document.dispatchEvent(new Event('htmx:afterSettle'));

    expect(localStorage.length).toBe(1);
    expect(form.querySelectorAll('input[name="time[]"]')[0].value).toBe('');
  });

  it('leaves the form untouched when no slate is stored', () => {
    const form = installGeneratorForm();
    form.querySelector('#generateVenueNumber').value = '3';
    document.dispatchEvent(new Event('htmx:afterSettle'));

    expect(form.querySelectorAll('input[name="time[]"]')[0].value).toBe('');
    expect(form.querySelector('#generateVenueNumber').value).toBe('3');
  });

  it('prefills only the venue from a slate without times', () => {
    localStorage.setItem('postpony-generator-test', JSON.stringify({ venue: 3 }));
    const form = installGeneratorForm();
    document.dispatchEvent(new Event('htmx:afterSettle'));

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
    document.dispatchEvent(new Event('htmx:afterSettle'));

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
});
