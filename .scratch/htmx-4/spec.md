# htmx-4: migrate from htmx 1.9.12 to 4.0.2

Status: ready-for-agent

Decisions grilled with the maintainer on 2026-12-25. Every fact under *Measured facts* was measured that day in a throwaway spike against `htmx.org@4.0.2`, not taken from the docs alone.

## Problem Statement

PostPony runs htmx 1.9.12, a hand-copied file in `src/public/assets/vendor/js/htmx.min.js`. The 1.x line is no longer developed. Around it the app carries code that exists only because of 1.9.12:

- A client-side handler (`htmx:beforeOnLoad` with `shouldSwapErrorBody`) decides whether an error answer is swapped, because 1.x does not swap 4xx and 5xx answers.
- htmx 1.x stores up to ten page snapshots in `localStorage` (`htmx-history-cache`), including URLs that carry a Captain Password or an invitation token. The back button shows such a snapshot, which can be stale: votes as they were before the last save.
- The vote form saves through about 130 lines of hand-written debounce, in-flight guard, control disabling and a focus record in `sessionStorage`.
- The htmx configuration is set from JavaScript on `window.load`, so a request sent before `load` uses the wrong swap style.

## Solution

Move to htmx 4.0.2 in its native idioms, in four tickets: install htmx 4 and let the maintainer update the agents' htmx guidance, the core migration, the vote form on htmx attributes, then docs and project-owned guidance. No compatibility extension, no revert flags, no morph swaps.

A user sees the same pages. Four things change: the back button loads a fresh page instead of a stored snapshot; a request that never answers ends after 60 seconds instead of spinning forever; the vote options stay usable while a save runs; "Set all" works without JavaScript.

## User Stories

1. As any user, I want every page and partial update to behave as today, so that the migration is invisible to me.
2. As any user, I want the back button to show the page as the server has it now, so that I never see votes or dates from before my last change.
3. As a user on a shared device, I want no copy of my pages or password-bearing URLs left in the browser's storage.
4. As a Participant, I want a vote saved at once, "Votes saved" announced and focus kept on the option I used, as today.
5. As a Participant, I want a choice I make while the previous save is still running to be the one that is saved and shown.
6. As a Participant without JavaScript, I want "Set all" to save every listed date.
7. As a captain, I want a refused change (a missing Player name, a failed Generate) to show its message at the field, and a thrown error (wrong password, Confirmed lock, lost race) to show in the error container, as today.
8. As a maintainer, I want no code left that only works around htmx 1.x.

## Implementation Decisions

### Version and shape

- Target is `htmx.org@4.0.2`, the newest stable release. npm still tags 2.0.11 as `latest`; the maintainers plan to move the tag in 2027. The 2.x line is skipped.
- `htmx.org` becomes a devDependency pinned to exactly `4.0.2`. It puts the package's guidance files into `node_modules` for the maintainer, and it is the source of the served file. The served file stays a committed copy: `src/public/assets/vendor/js/htmx.min.js` is `node_modules/htmx.org/dist/htmx.min.js`, byte for byte.
- Native idioms only: no `htmx-2-compat.js`, no `implicitInheritance`, no `noSwap` for 4xx and 5xx.
- A workaround stays only when a test goes red without it. It then carries a `// ponytail:` comment that says what htmx 4 lacks.

### Configuration

- Configuration moves into `<meta name="htmx-config" content='{"defaultSwap":"outerHTML","history":"reload"}'>`, placed before the htmx script in the layout. `htmx.config.defaultSwapStyle` in `ui.js` goes away.
- The new default request timeout of 60 seconds is accepted. The slowest server path is the click-tt fetch with its 10-second limit.

### Inheritance

htmx 4 inherits an attribute only when it is marked `:inherited`. Two places rely on inheritance today: the layout container (`hx-boost`, `hx-target`, `hx-swap` in `src/routes/layouts/main.tsx`) and the sharing-links wrapper (`hx-boost="false"` in `src/routes/partials/sharing-links.tsx`). Both get the `:inherited` suffix. Every other `hx-boost="false"` sits on the link or form itself and stays as it is.

### Events

All listeners in `src/public/assets/js/ui.js` move to the htmx 4 names and payloads (see *htmx 4 reference*). The global spinner shows on `htmx:before:request` and hides on `htmx:finally:request`; the five listeners that hid it one failure mode at a time go away.

### Error answers

The app answers 4xx in two ways, and only the server knows which one it is:

- A **refused** change (status 400 from the captain command module and from the wizard's error step) is a page partial for the request's normal target, with the message at the field.
- A **thrown** error (403, 404, 409 and 5xx through `onError` in `src/build-app.tsx`) is the error container.

htmx 4 swaps 4xx and 5xx answers by default, so the `htmx:beforeOnLoad` handler and `shouldSwapErrorBody` are deleted. How a thrown error reaches the error container: see ticket 01.

### Back button

`history: "reload"`: a back or forward step over an htmx-pushed entry reloads the page. htmx 4 keeps no snapshots. Its default (fetch the page and swap `<body>`) is not used: the server answers every `HX-Request` with a partial, and BeerCSS and the date picker would have to survive a body swap.

The orphaned `htmx-history-cache` key is removed from `localStorage` once at startup.

### Vote form

- The form carries `hx-trigger="change delay:400ms, submit"` and `hx-sync="this:replace"`. The vote options get ids, so htmx restores focus by itself.
- The controls are no longer disabled while a save runs, and the form no longer sets `aria-busy`. Disabling the focused control is what lost the focus; the join-page spec asks for neither.
- "Set all" becomes its own form with three submit buttons named `setAll`. The server applies the value to every date of the team's poll. It is a separate form because of the Enter trap (see *Measured facts*).
- A small helper stays for a choice that htmx cannot know about: one still waiting in the 400 ms delay when the Participant leaves, and one clicked before the script ran.
- No-JS "Set all" is a promise: one new scenario in the join-page spec through an OpenSpec change.

### Rejected

- **Morph swaps (`outerMorph`)**, neither everywhere nor targeted. Measured: they would delete only the date-picker re-mount, and they add two faults (see *Measured facts*).
- **`hx-sync="this:queue last"` and the default `drop`** for the vote form: both end with a wrong screen or a lost choice.
- **View transitions, `hx-preload`, `hx-browser-indicator`**: out for now, see ticket 04.

## htmx 4 reference

For implementers, next to the htmx guidance the maintainer installs in ticket 00. This section holds what matters for this app.

**Events used here**

| htmx 1.9 | htmx 4 | Fires on, with `event.detail` |
|---|---|---|
| `htmx:beforeRequest` | `htmx:before:request` | source element, `{ctx}` |
| `htmx:afterRequest`, `htmx:responseError`, `htmx:sendError`, `htmx:timeout` | `htmx:finally:request` for "the request is over, whatever happened" | source element, `{ctx}` |
| `htmx:beforeOnLoad` | deleted here (`htmx:before:response` exists) | |
| `htmx:beforeSwap` | `htmx:before:swap` | source element, `{ctx, tasks}` |
| `htmx:afterSwap` | `htmx:after:swap` | source element, or the swapped-in element when the source is gone; `{ctx}` |
| `htmx:afterSettle` | `htmx:after:settle` | the swapped-in element (`event.target`); `{task, newContent, settleTasks}` |
| `htmx:load` | `htmx:after:process` | the processed root |
| `htmx:historyCacheMiss`, `htmx:historyRestore` | not needed with `history: "reload"` | |

- There is no `detail.elt` and no `detail.xhr`. The request context is `detail.ctx`: `ctx.sourceElement`, `ctx.target`, `ctx.response.status`, `ctx.text`.
- `htmx:after:request` does not fire when the network fails; `htmx:finally:request` always fires.

**Requests and answers**

- Request headers still sent: `HX-Request`, `HX-Current-URL`, `HX-Target`. The server reads only the first two. The request header `HX-Trigger` is gone (`HX-Source` replaces it).
- Response headers unchanged: `HX-Redirect`, `HX-Refresh`, `HX-Push-Url`, `HX-Retarget`, `HX-Reswap`.
- Every answer is swapped except 204 and 304. An answer whose body holds only out-of-band elements skips the main swap.
- Out-of-band swaps run after the main swap.
- `hx-status:<code>="target:… swap:… push:false"` sets the handling of a status code (`404`, `50x`, `5xx`) in markup. It can be inherited (`hx-status:4xx:inherited`) and it overrides the response headers.

**Swaps**

- After an `outerHTML` or `innerHTML` swap htmx puts focus back on the element with the same `id`, without scrolling. An element without an id loses focus.
- Inline `<script>` elements in swapped content run.
- The settle delay is 1 ms (was 20 ms).

**API and attributes**

- `htmx.ajax(verb, path, {target})` keeps its shape. `htmx.logAll()` is `htmx.config.logAll = true`.
- `hx-disable` now disables elements during a request (it was `hx-disabled-elt`); the old meaning of `hx-disable` is `hx-ignore`. The app uses neither today.

## Measured facts

Spike of 2026-12-25 on htmx 4.0.2, in the e2e container (Chromium; the Enter trap also in Firefox and WebKit).

1. **htmx 4 with `outerHTML` swaps is green.** File swap, meta config, `:inherited`, renamed events, response headers kept: 220 of 220 e2e tests pass.
2. **Morph everywhere is not.** All swaps on `outerMorph`: 4 e2e tests fail (heading focus after a navigation and after Confirm, a popup that must close stays open). Beyond the tests:
   - an "add" form keeps its typed text after the save;
   - when the server answers a different value than the user chose or typed, the screen keeps the user's value;
   - focus is still lost when the focused control was disabled during the save;
   - attributes set by client code (`open` on `<details>`, the tooltip-dismissed mark) are still removed;
   - only the date picker survives a morph swap.
3. **Vote form strategies**, for a choice made while a save is running:

   | `hx-sync` | Requests | End state |
   |---|---|---|
   | `this:replace` | first aborted, second sent | correct |
   | `this:queue last` | both sent | server holds the second choice, screen shows the first |
   | `this:drop` (default) | second never sent | choice lost |

   With `hx-trigger="change delay:400ms, submit"`, two arrow keys inside 400 ms send one request, and focus returns to the option by its id.
4. **Enter trap.** With "Set all" as submit buttons inside the vote form, Enter on a vote option submits through the form's first submit button and overwrites every date. Chromium, Firefox and WebKit all do it. A named submit button's value arrives in the request (`setAll=No`).
5. **`hx-status:4xx:inherited` on the layout** routes a thrown error into the error container without pushing a URL, but it also takes the refused 400 partials away from their fields: 8 of 220 e2e tests fail, among them "a failed Generate keeps the forms open, the error at the field and focus on Generate" and "a name already on the team is refused at the field".

## Testing Decisions

- Tickets 01, 02 and 03 each end with the full `npm run verify`. The usual "e2e once, on the integration branch" rule is lifted for this work: htmx sits under every page. Ticket 00 runs no gate: it leaves the app on htmx 4 with htmx 1.9 code.
- New e2e tests: the back button on the Organizer page and on the join page (after an htmx-pushed navigation, back shows the full page with its header and the earlier content); no-JS "Set all"; a choice made during a delayed save; Enter on a vote option.
- Existing e2e tests stay unchanged in ticket 01. They are the proof of parity.
- Browser specs of `ui.js` move to the new event names; specs of deleted code are deleted with it.

## Out of Scope

- Morph swaps: closed, no follow-up ticket.
- View transitions, `hx-preload`, `hx-browser-indicator`: ticket 04 decides.
- Serving the vendored libraries from npm, or adding BeerCSS and air-datepicker as dependencies.
- Writing or installing htmx guidance by an agent: the maintainer does that in ticket 00.

## Further Notes

- Order: tickets 00, 01, 02, 03 on one integration branch. Ticket 01 starts only when the maintainer has said the guidance is updated.
- Release: after the merge to `main` deploys staging, the maintainer walks through create, edit, join and opponent on staging with a phone (back button, slow network). Only then `npm run release`.
- `skills@1.11.0` finds no skill in `htmx.org@4.0.2`: the package ships flat files under `dist/skills/` (`htmx-guidance.md`, `htmx-upgrade-from-htmx2.md`, `htmx-debugging.md`), not `SKILL.md` folders.
