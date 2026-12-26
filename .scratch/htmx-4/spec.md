# htmx-4: migrate from htmx 1.9.12 to 4.0.2

Status: ready-for-agent

Decisions grilled with the maintainer on 2026-12-25. Every fact under *Measured facts* was measured that day in a throwaway prototype against htmx 4.0.2, not taken from the docs alone.

A review against the htmx 4.0.2 source on the same day added the section *Read from the source* and the decisions that refer to it. Those facts are not measured: the ticket that relies on one proves it with a test.

## Problem Statement

PostPony updates its pages through htmx 1.9.12, a hand-copied file. The 1.x line is no longer developed, and the app carries behaviour and code that exist only because of it:

- The back button shows a snapshot of the page that htmx stored in the browser, not the page as the server has it. A Participant who goes back can see Votes as they were before the last save.
- Those snapshots stay in the browser's `localStorage`, up to ten of them, with URLs that carry a Captain Password or a Player Password. On a shared device the next person can read them.
- A request that never answers leaves the spinner running forever.
- A client-side handler decides for every error answer whether it may be swapped, because htmx 1.x does not swap 4xx and 5xx answers. It was added after refused requests showed nothing.
- The vote form saves through about 130 lines of hand-written code: a debounce timer, an in-flight guard, the disabling of every control during a save, and a focus record in `sessionStorage` that repairs the focus the disabling destroyed.
- "Set all" does nothing without JavaScript.
- The htmx configuration is set from a script after the page has loaded, so a request sent before that uses the wrong swap style.
- The agents' htmx guidance describes old versions, so new code would be written in old idioms.

## Solution

PostPony moves to htmx 4.0.2 in its native idioms, with no compatibility extension and no revert flags.

A user sees the same pages. Four things change for them:

1. The back button loads the page fresh from the server.
2. A request that never answers ends after 60 seconds and the spinner goes away.
3. The vote options stay usable while a save runs; a newer choice replaces the running save.
4. "Set all" works without JavaScript.

htmx leaves nothing in the browser's storage any more, and the snapshots of the old version are removed. What the app itself keeps there stays: the language, the Participant identity, the open state of "How it works" and the generator's times.

The work runs in six tickets and a release step: install htmx 4 and let the maintainer update the agents' htmx guidance (done); the core migration; second page regions as `<hx-partial>`; "Set all" as its own form; the vote auto-save on htmx attributes; docs and project-owned guidance; then the maintainer's staging pass and release. A grilling ticket for optional extras hangs off the core migration.

## User Stories

Stories 1 to 22 describe behaviour that exists today and must survive. Stories 23 to 48 are what the migration adds or changes.

1. As any user, I want a click on a link inside the app to replace the page content without a full page load, so that navigation stays fast.
2. As any user, I want the URL in the address bar to follow such a navigation, so that I can copy, bookmark or reload the page I am on.
3. As a keyboard or screen-reader user, I want focus to land on the page title after such a navigation, so that I know where I am.
4. As any user, I want links that must leave the app's page flow (the calendar download, the sharing links, "switch participant") to load normally, so that they do what a link does.
5. As any user, I want a spinner while a request runs, so that I know the app is working.
6. As any user, I want the spinner to go away when a request ends, fails or is aborted, so that the page never looks stuck.
7. As an Organizer, I want each change I make (propose dates, show or hide a date, delete a date, confirm, reopen, add a Player, re-check) answered with the updated page, so that I see the result without a page load.
8. As an Opponent Captain, I want each change I make (add or remove a Player, switch a date's Opponent Votable, mark a date Accepted, re-check) answered with the updated view, so that I see the result without a page load.
9. As a captain, I want focus to stay on the control I used after a change, or to land on a sensible heading when that control is gone, so that I can keep working by keyboard.
10. As a captain, I want a refused change (a missing or taken Player name, a failed Generate, a date outside the Planning Window) to show its message at the field and keep what I typed, so that I can correct it.
11. As any user, I want a thrown error (a wrong Captain Password, a wrong Player Password, an unknown Postponement, the Confirmed lock, a lost race) to show in the error container while the page stays as it is, so that I do not lose my place.
12. As any user, I want the address bar to stay unchanged after such an error, so that a reload does not take me to a failed page.
13. As an Organizer in the match-finding wizard, I want a failed scrape to show a retryable error in the step I am on, so that I can try again.
14. As an Organizer, I want the page header and the workflow instructions to follow a Status change, so that the page always describes the current Status.
15. As a screen-reader user, I want status messages ("Votes saved", "Schedule check refreshed") announced after a change, so that I know it worked.
16. As an Organizer, I want the date and time pickers to work after every partial update, so that I can propose further dates without reloading.
17. As an Organizer, I want the Proposed Dates Generator to remember my times and limits, so that I do not retype them after an update.
18. As an Organizer, I want a changed sort order of the date list to update the list and the URL, so that a reload keeps my order.
19. As any user, I want the "How it works" block to stay open or closed as I left it, so that an update does not undo my choice.
20. As a keyboard user, I want a tooltip I dismissed with Escape to stay dismissed on the control that keeps focus across an update, so that it does not cover the page again.
21. As a Participant, I want a Vote saved at once when I pick an option, with "Votes saved" announced and focus still on that option, without the page scrolling.
22. As a Participant without JavaScript, I want a "Save votes" button, so that I can still vote.
23. As any user, I want the back button to show the page as the server has it now, so that I never see Votes or Proposed Dates from before my last change.
24. As any user, I want the back button to show the whole page with its header, so that I never land on a page fragment.
25. As a user on a shared device, I want no copy of my pages or of URLs with my Captain Password or Player Password left in the browser's storage, so that the next person cannot read them.
26. As a returning user, I want the snapshots that the old version stored on my device removed, so that the old copies do not stay behind.
27. As any user, I want a request that never answers to end after 60 seconds, so that the spinner does not run forever.
28. As any user, I want an action I take right after the page appears to behave like any later one, so that a slow image or font does not change what a click does.
29. As a Participant, I want the vote options to stay usable while a save runs, so that I am not locked out of my own form.
30. As a Participant, I want a choice I make while a save runs to be the one that is saved and shown, so that the screen and the server agree.
31. As a Participant using the arrow keys, I want moving through the options to save once when I settle, so that I do not send a save per key press.
32. As a Participant, I want a choice I made just before leaving the page to be saved, so that a quick tap is not lost.
33. As a Participant, I want a choice I made before the page's script was ready to be saved, so that an early tap is not lost.
34. As a Participant, I want "Set all" to set every listed date and save directly, as today.
35. As a Participant without JavaScript, I want "Set all" to set every listed date, so that I do not have to pick each one.
36. As a Participant, I want Enter on a vote option never to change another date, so that a key press cannot overwrite my Votes.
37. As a Participant, I want focus to stay on the "Set all" button I used, so that I can continue by keyboard.
38. As a Participant on a Confirmed Postponement, I want "Set all" to be answered as a Vote is today, so that the lock holds.
39. As a maintainer, I want no code left that only works around htmx 1.x, so that the next reader does not have to learn why it is there.
40. As a maintainer, I want the htmx version pinned in one place that the served file is copied from, so that I can see and change which version runs.
41. As a maintainer, I want to install the htmx 4 guidance myself before any code changes, so that no agent invents guidance and every later ticket is written against the right one.
42. As an implementing agent, I want the htmx 4 names, payloads and measured behaviour in the spec, so that I do not have to rediscover them.
43. As a maintainer, I want the reasons for the back-button choice, the error routing, the vote form and the rejection of morph swaps recorded in an ADR, so that nobody reopens them without new facts.
44. As a maintainer, I want the full gate, e2e included, to pass after each code ticket, so that a break is found in the ticket that caused it.
45. As a maintainer, I want to walk through all four flows on staging with a phone before a production release, so that device behaviour the tests do not see is checked.
46. As a Participant, I want "Set all" to leave alone a date that was not on my page, so that I never give a Vote on a date I have not seen.
47. As a Participant, I want "Set all" and a single choice made shortly one after the other to end with the screen showing what the server holds, so that I can trust what I see.
48. As a maintainer, I want every update of a second page region written as `<hx-partial>`, so that old and new code use the one form the htmx 4 guidance prefers.

## Implementation Decisions

### Version and shape

- The target is htmx 4.0.2, the newest stable release. npm still tags 2.0.11 as `latest`; the maintainers plan to move the tag in 2027. The 2.x line is skipped: it would mean migrating twice over the same lines.
- htmx becomes a devDependency pinned to exactly 4.0.2. The served file stays a committed copy among the vendored assets, byte for byte the minified build from that package. The dependency exists to pin the version and to carry the package's guidance files: the four htmx skills (`htmx-guidance`, `htmx-upgrade-from-htmx2`, `htmx-debugging`, `htmx-extension-authoring`) are links into the package, so they always match the pinned version. They resolve only after `npm ci`. BeerCSS and air-datepicker stay as they are.
- Native idioms only: no htmx 2 compatibility extension, no implicit inheritance, no "do not swap errors" setting.
- A workaround stays only when a test goes red without it. It then carries a `// ponytail:` comment that says what htmx 4 lacks.
- The first ticket only installed htmx 4 and ran no gate. The maintainer then replaced the old htmx skill with the four skills from the package. Both are done (2026-12-25). No later ticket installs, writes or edits htmx guidance.

### Configuration

- The configuration moves into the page head, in a `htmx-config` meta element that htmx reads when it starts: default swap `outerHTML`, history `reload`. The script no longer sets it.
- The new default request timeout of 60 seconds is accepted. The slowest server path is the click-tt fetch with its 10-second limit.

### Inheritance

htmx 4 inherits an attribute from an ancestor only when it is marked `:inherited`. Two places rely on inheritance today: the layout container that boosts every link and names the page's main content as target and `outerHTML` as swap, and the wrapper of the sharing links that switches boosting off. Both get the suffix. Every other "do not boost" mark sits on the link or form itself and stays. Attribute names stay typed, not assembled from strings where they are used.

### Events

Every htmx listener in the client script moves to the htmx 4 name and payload (see *htmx 4 reference*). The spinner shows when a request starts and hides on the one event that fires however the request ends; the listeners that hid it one failure mode at a time go away.

The spinner hides only when no htmx request is in flight. A plain on/off is not enough: when a save replaces a running one, htmx reports the end of the aborted request after the start of the new one (*Read from the source* 3), and the spinner would go away while the new save runs.

### Error answers

The app answers a failed HTMX request in two ways, and only the server knows which one it is:

- A **refused** change answers 400 with a page partial for the request's normal target, the message at the field.
- A **thrown** error (403, 404, 409, 5xx through the app's one error handler) answers with the error container.

htmx 4 swaps 4xx and 5xx answers by default, so the client-side handler that decided about error swaps is deleted, with the predicate it used.

Thrown errors keep reaching the error container through the response headers the error handler already sends (`HX-Retarget`, `HX-Reswap`, `HX-Push-Url`). They are current htmx 4 API. The markup alternative, `hx-status:4xx` on the layout, is rejected: it overrides the headers and cannot tell a thrown error from a refused change (*Measured facts* 5). Keeping it would mean moving every refusal from 400 to 422, against the status the captain command module settled on.

### Second page regions

Decided by the maintainer on 2026-12-25, after the review. Every element that an answer sends for a second region of the page moves from `hx-swap-oob` to `<hx-partial>`, the form the htmx 4 guidance prefers. Today these are the header title, the error container of a page partial, the Organizer's and the Opponent Captain's page head, the workflow instructions and the status announcement.

- Each partial names its target and keeps today's swap, `outerHTML`: the element in the page is replaced as before.
- A full page never contains `<hx-partial>`. The wrapper is rendered only where the out-of-band attribute is rendered today.
- One typed component writes the wrapper. No template writes the tag by hand.
- Thrown errors are not touched: they reach the error container through the response headers.
- It is its own ticket after the core migration. The existing tests first prove parity with `hx-swap-oob`, then they prove the new form. The mechanics are read from the source and not measured (*Read from the source* 5); that ticket's gate is the proof.

### Back button

The history setting is `reload`: a back or forward step over an entry that htmx pushed reloads the page from the server. htmx 4 keeps no snapshots. Its default, fetching the page and swapping the whole body, is not used: the server answers every HTMX request with a partial, and BeerCSS and the date pickers would have to survive a body swap.

> Note (2026-12-26): the first reason is wrong. In htmx 4.0.2 the history request carries no `HX-Request` header, so the server answers it with the full page (measured). The setting stays, for the second reason, which is not tested.

The listeners for the old history events go away. What they did for the sort radios still happens after such a reload.

A forward step after such a reload is a normal page load of a URL that htmx last fetched as a partial, and the server sends neither `Vary` nor `Cache-Control` (*Read from the source* 7). The new back-button tests therefore also step forward again. If a browser then shows a fragment, the server adds `Vary: HX-Request` to its HTML answers. Without a red test nothing is added.

htmx 4 handles a back step on one of two code paths, by browser (*Read from the source* 6), and Firefox restores form controls on a reload. The e2e suite runs Chromium only. The back-button tests are therefore run once in Firefox and WebKit as well, by hand, as the prototype did for the Enter trap.

At startup the app removes the old version's snapshot key (`htmx-history-cache`) from `localStorage`. The line carries a `// ponytail:` comment naming 2027-12-31 as the date after which it can go.

### Vote form

- The vote form saves through htmx attributes. From the prototype: `hx-trigger="change delay:400ms, submit"` and `hx-sync="this:replace"` on the form.
- Every vote option gets a stable, unique id. htmx then puts focus back on the option used after the swap, without scrolling. No application code restores focus.
- The controls are no longer disabled while a save runs, and the form no longer marks itself busy. Disabling the focused control is what lost the focus. The join-page spec asks for neither.
- Deleted: the debounce timer, the in-flight guard, the control disabling, the focus record in `sessionStorage`, the "Set all" click handler and the vote form's own htmx listeners.
- One small helper stays for a choice htmx cannot know about. On page leave, a choice that differs from the server's rendering is sent as a beacon. On page start, such a choice is submitted through the form. "Differs" means an option whose checked state is not the one the server rendered.
- Known and accepted: a replaced save may already have reached the server. The newer save can then lose the optimistic-lock race (ADR-0028) and show the "reload" message. It needs two choices within one network round trip after the 400 ms pause.
- Known and accepted: after a save that failed (the 409 above, a lost connection), the unsaved choice still differs from the server's rendering. A reload then sends it as a beacon, and the server can render the reloaded page before the beacon arrives. The page then shows the old Vote and the server holds the new one until the next load.

### "Set all"

- "Set all" becomes its own form beside the vote form, inside the region a save replaces. Its three buttons are submit buttons that carry the vote value under the name `setAll`. Each has a stable id, its full accessible name and its tooltip as today.
- It is a separate form because of the Enter trap (*Measured facts* 4).
- The server applies it, to the listed dates only. The form names the dates the page shows in hidden fields. When the vote POST carries `setAll`, each of those dates that is still in the team's poll gets that value. A date that came into the poll after the page was rendered keeps its state and appears in the returned region. Any single-date vote value in the same request is ignored.
- The value is parsed into the closed vote type. An unknown value is dropped, as an unknown single Vote is today: no Vote changes, and the POST answers like any vote POST. There is no 400 and no new UI text.
- A Confirmed Postponement answers as it does for a Vote today.
- The POST answers an HTMX request with the vote region and a plain request with the full page, as the vote POST does.
- The two forms must not overtake each other. A "Set all" and a single choice made shortly one after the other, in either order and on a slow answer, end with the screen showing what the server holds. Without a guard they can differ: each form has its own request queue, and an answer whose target was replaced meanwhile is not swapped (*Read from the source* 2). Today the disabled controls prevent it.
  - First candidate: each form disables the other form's controls while its own request runs (`hx-disable`). Focus is in the form that sent the request, so it is not lost. htmx counts overlapping disables (*Read from the source* 4). A choice still waiting in the 400 ms delay is then sent without values and changes no Vote.
  - Two e2e tests on a delayed answer, one per order, decide what stays.
- No-JS "Set all" is a promise: one new scenario in the join-page spec, through a small OpenSpec change.

### Docs

- One new ADR records the version and shape, the back-button choice, the error routing, `<hx-partial>` for second page regions, the vote form with its accepted cases, "Set all" on the listed dates, and the rejection of morph swaps with the measured reasons.
- ADR-0028 gets a dated note where it describes htmx 1.9.12 dropping the out-of-band part of a cancelled swap.
- The arc42 sections that name htmx behaviour, the htmx lines of the agent guidelines, and the project-owned skills that name htmx events, attributes or config are brought to htmx 4.
- The agent guidelines' paragraph on the skills tooling says that the four htmx skills are links into the npm package and resolve only after `npm ci`.
- The last step of the docs ticket tells the maintainer which guidance files changed.

### Rejected

- **Morph swaps**, everywhere or targeted. They would delete only the date-picker re-mount, and they add two faults (*Measured facts* 2). Closed; no follow-up ticket.
- **Queueing or dropping** a choice made during a save. Both end with a wrong screen or a lost choice (*Measured facts* 3).
- **Disabling the vote options through htmx** during a vote save. It keeps the focus loss and with it the focus record. Disabling the other form's controls is a different case: see *"Set all"*.
- **Keeping `hx-swap-oob`.** It still works in htmx 4. The guidance prefers `<hx-partial>`, and old and new code shall use one form.
- **"Set all" on the whole poll.** It would give a Vote on a date the Participant has not seen.
- **A 400 for an unknown `setAll` value.** It needs a new message. An unknown single Vote is dropped without one today.
- **View transitions, link preloading, the browser's own loading indicator.** Each changes what a user sees or feels. A grilling ticket decides.

## htmx 4 reference

For implementers, next to the htmx guidance the maintainer installs in the first ticket. This section holds what matters for this app. It comes from the htmx 4.0.2 source and the prototype.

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
| `htmx:historyCacheMiss`, `htmx:historyRestore` | not needed with history `reload` | |

- There is no `detail.elt` and no `detail.xhr`. The request context is `detail.ctx`: `ctx.sourceElement`, `ctx.target`, `ctx.response.status`, `ctx.text`.
- `htmx:after:request` does not fire when the network fails; `htmx:finally:request` always fires.

**Requests and answers**

- Request headers still sent: `HX-Request`, `HX-Current-URL`, `HX-Target`. The server reads only the first two. The request header `HX-Trigger` is gone (`HX-Source` replaces it).
- Response headers unchanged: `HX-Redirect`, `HX-Refresh`, `HX-Push-Url`, `HX-Retarget`, `HX-Reswap`.
- Every answer is swapped except 204 and 304. An answer whose body holds only out-of-band elements or partials skips the main swap.
- Out-of-band swaps and partials run after the main swap.
- Without `hx-sync`, an element lets one later request wait behind the running one and drops further ones (`queue first`). Each element has its own queue; `hx-sync` with a selector shares one.
- The swap target is resolved to an element when the request is created. An answer whose target has left the page meanwhile is not swapped.

**Swaps**

- After an `outerHTML` or `innerHTML` swap htmx puts focus back on the element with the same id, without scrolling. An element without an id loses focus.
- Inline script elements in swapped content run.
- The settle delay is 1 ms (was 20 ms).
- `<hx-partial hx-target="…">` holds content for another region. Without `hx-swap` it uses the default swap. Without `hx-target` it targets the element that has the partial's own id. It fires the same settle events as the main swap, once per partial.

**API and attributes**

- `htmx.ajax(verb, path, {target})` keeps its shape. `htmx.logAll()` becomes the config value `logAll`.
- `hx-disable` now disables elements during a request (it was `hx-disabled-elt`); the old meaning of `hx-disable` is `hx-ignore`. The app uses neither today; `hx-disable` is the first candidate for the guard between the two vote forms.
- JSX allows one colon in an attribute name (`hx-boost:inherited`). The prototype used an object spread and did not try the direct form.

## Measured facts

Prototype of 2026-12-25 on htmx 4.0.2, run in the e2e container (Chromium; the Enter trap also in Firefox and WebKit). The prototype is deleted; the numbers below are its result.

1. **htmx 4 with `outerHTML` swaps is green.** New file, config in the head, `:inherited` on the two places, renamed events, response headers kept: 220 of 220 e2e tests pass.
2. **Morph swaps everywhere are not.** With every swap on `outerMorph`, 4 e2e tests fail: heading focus after a navigation and after Confirm, and a popup that must close stays open. Beyond the tests:
   - an "add" form keeps its typed text after the save;
   - when the server answers a different value than the user chose or typed, the screen keeps the user's value;
   - focus is still lost when the focused control was disabled during the save;
   - attributes set by client code (the open state of a details block, the tooltip-dismissed mark) are still removed;
   - only the date picker survives a morph swap.
3. **Vote form strategies**, for a choice made while a save is running:

   | `hx-sync` | Requests | End state |
   |---|---|---|
   | `this:replace` | first aborted, second sent | correct |
   | `this:queue last` | both sent | server holds the second choice, screen shows the first |
   | `this:drop` | second never sent | choice lost |

   With `hx-trigger="change delay:400ms, submit"`, two arrow keys inside 400 ms send one request, and focus returns to the option by its id. `this:drop` is not what htmx does without `hx-sync`: see *Read from the source* 1.
4. **Enter trap.** With "Set all" as submit buttons inside the vote form, Enter on a vote option submits through the form's first submit button and overwrites every date. Chromium, Firefox and WebKit all do it. A named submit button's value arrives in the request (`setAll=No`).
5. **`hx-status:4xx:inherited` on the layout** routes a thrown error into the error container without pushing a URL, but it also takes the refused 400 partials away from their fields: 8 of 220 e2e tests fail, among them "a failed Generate keeps the forms open, the error at the field and focus on Generate" and "a name already on the team is refused at the field".

## Read from the source

Review of 2026-12-25 against the unminified build in the package (`dist/htmx.js`, 4.0.2) and the app's own code. Nothing here was run. The function names say where to look.

1. **Default sync.** Without `hx-sync` the strategy is `queue first` (`#determineSyncStrategy`), not `drop`.
2. **Two forms, two queues.** The request queue belongs to the element that sends, or to the element an `hx-sync` selector names (`#getRequestQueue`). The swap target is resolved to an element when the request is created, and `#issueRequest` skips the swap when that element has left the page. So two requests from two forms can both reach the server, and the answer that arrives second is dropped when the first one replaced its target.
3. **Event order on `replace`.** The new request's `htmx:before:request` fires in the same turn as the abort. The aborted request's `htmx:finally:request` fires after it. Every `htmx:before:request` is followed by one `htmx:finally:request`; a `htmx:finally:request` without one comes only after a declined `hx-confirm`, which the app does not use.
4. **`hx-disable` counts.** An element disabled by two overlapping requests is enabled again when the last one ends (`#disableElements`, `#enableElements`).
5. **`<hx-partial>`.** htmx rewrites the tag to a `<template>` before it parses the answer (`#makeFragment`), finds it anywhere in the answer, and takes it out of the main content (`#processPartials`). Target: `hx-target`, else the element with the partial's own id. Swap: `hx-swap`, else the default swap. An answer that holds only partials skips the main swap.
6. **Back step.** htmx uses the Navigation API where the browser has it (Chromium; Firefox from version 159) and `popstate` elsewhere (`initialize`). On both paths it reloads only when it has marked the history entry, and it marks the current entry at the first swap after a page load (`#restoreHistory`, `#handleHistoryUpdate`).
7. **No cache headers.** The server sets neither `Vary` nor `Cache-Control` on its HTML answers, and it answers the same URL with a full page or a partial, by `HX-Request`.

## Testing Decisions

A good test here checks what a user or a screen reader gets: the visible page, the announced status, the focused element, the address bar, the HTTP answer. It does not check which htmx event fired or which attribute a template carries. An htmx upgrade must be able to change every internal and leave these tests green.

**Seams.** No new seam is needed. The three existing ones are used, the highest first:

1. **The page in a real browser** (Playwright e2e through the page objects). htmx behaviour exists only here, so this is the main seam. The 220 existing tests are the proof of parity for the core migration and pass unchanged; a test may change only where it calls an htmx API that was renamed. New tests:
   - back button on the Organizer page and on the join page: after a navigation that htmx pushed into the history, back shows the full page with its header and the earlier content, and forward shows the full page again;
   - "Set all" without JavaScript;
   - a choice made during a delayed save ends saved and shown;
   - Enter on a vote option changes no other date;
   - "Set all" on a delayed answer followed by a single choice, and a single choice on a delayed answer followed by "Set all": the screen shows what a reload shows.
   The existing tests pass unchanged a second time after the move to `<hx-partial>`.
   Prior art: the focus-management tests, the error-handling tests, and the two no-JS tests among the join voting tests.
2. **The app's HTTP interface** (handler specs that send a request to the built app and read the answer). The server-side "Set all" rule is tested here: an HTMX and a plain request, a poll date the form did not list, a listed date that is no longer in the poll, the unknown value (no Vote changes), the Confirmed lock. The error answers keep their existing cases for status, headers and body. Specs that name the out-of-band attribute in an answer follow the markup in the `<hx-partial>` ticket; most of them go through the one announcement helper. Prior art: the join handler spec and the spec of the app's error handler.
3. **The client script in a browser** (the Vitest browser project). Used only for what already lives there: the spinner wiring moves to the new event names and gets a case for two overlapping requests, the specs of deleted code are deleted with it, and the small unsaved-choice helper gets its cases. Prior art: the existing browser specs of the client script.

**Gates.** Tickets 01, 07, 02, 03 and 04 each end with the full `npm run verify`, e2e included. The usual "e2e once, on the integration branch" rule is lifted for this work: htmx sits under every page. Ticket 00 runs no gate: it leaves the app on htmx 4 with htmx 1.9 code. Coverage stays at or above 95% for all metrics.

**Review.** The vote view changes in tickets 02 and 03 and is reviewed by the UX reviewer before each counts as done.

## Out of Scope

- Morph swaps: measured and rejected, no follow-up ticket.
- View transitions, link preloading, the browser's own loading indicator: a grilling ticket decides.
- Serving the vendored libraries from npm, or adding BeerCSS and air-datepicker as dependencies.
- Writing or installing htmx guidance by an agent: the maintainer does that in the first ticket.
- Any change to what a page shows, to UI text, or to the screenshot baselines.
- A Content Security Policy.

## Further Notes

- Order: tickets 00 (done), 01, 07, 02, 03, 04 on one integration branch, then 06 by the maintainer. Ticket 07 (`<hx-partial>`) has a late number because it was added after the review; the *Blocked by* lines give the order. Ticket 05 (the grilling ticket) can be taken any time after 01.
- Release (ticket 06): after the merge to `main` deploys staging, the maintainer walks through create, edit, join and opponent on staging with a phone (back button, slow network). Only then `npm run release`.
- The skills tooling (version 1.11.0) found no skill in the htmx 4.0.2 package on 2026-12-25, neither through its sync from `node_modules` nor through an add from the package folder or the htmx repository. The package ships flat guidance files, not skill folders. The maintainer therefore linked the four files as skills from `node_modules` (commit `7368fbdf`) and removed the old htmx skill with its lock entry.
- ADRs this work rests on: ADR-0003 (htmx as part of the core stack), ADR-0002 and ADR-0025 (passwords travel in URLs, which is why stored snapshots matter), ADR-0013 (Participant identity in `localStorage`, untouched), ADR-0028 (optimistic locking, the source of the accepted 409 case).
