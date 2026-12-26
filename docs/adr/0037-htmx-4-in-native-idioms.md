# ADR 0037: htmx 4 in Its Native Idioms

## Status

Accepted (2026-12-26)

## Context

PostPony ran on htmx 1.9.12, a hand-copied file. The 1.x line is no longer
developed. It kept page snapshots, with passwords in their URLs, in
`localStorage`; it did not swap error answers; and it needed about 130 lines of
own code to save a Vote.

A prototype on htmx 4.0.2 (2026-12-25) and tests during the migration measured
the facts below. Where a fact is only read from the htmx source, the text says so.

## Decision

### Version and shape

PostPony runs htmx 4.0.2 in its native idioms: no htmx 2 compatibility extension,
no implicit inheritance, no setting that brings old behaviour back. The 2.x line
is skipped, because it would mean migrating the same lines twice.

htmx is a devDependency pinned to exactly 4.0.2. The served file
(`src/public/assets/vendor/js/htmx.min.js`) is a committed copy of the package's
minified build. The package pins the version, types the configuration and carries
the four htmx skills, so guidance and code have the same version.

The configuration is a `htmx-config` meta element in the page head, before the
htmx script: `defaultSwap: outerHTML` and `history: reload`.

A workaround for something htmx 4 lacks stays only when a test is red without it,
and carries a `// ponytail:` comment.

### Back button

Back and Forward over an entry that htmx pushed reload the page from the server.
htmx keeps no snapshots, so no old Votes show and no password stays in the
browser's storage.

htmx's default fetches the page and swaps the whole body. BeerCSS and the date
pickers would have to survive that swap; this was not tested. The default would not
bring a fragment: in htmx 4.0.2 its history request carries no `HX-Request` header,
so the server answers with the full page (measured).

htmx listens for these steps only from `DOMContentLoaded` (read from the source). A step
before that changed the address and left the old page, in Chromium, Firefox and WebKit
(measured). A small inline script in the head reloads the page on such a step.

### Error answers

htmx 4 swaps 4xx and 5xx answers by default. The app has two kinds:

- A **refused** change answers 400 with a partial for the request's own target,
  the message at the field.
- A **thrown** error answers with the error container and the response headers
  `HX-Retarget`, `HX-Reswap` and `HX-Push-Url`, set by the central `onError`.

Only the server knows which one it is, so the server decides where it goes.

An error that comes while the page is in use lies over the page. When it pushed the
content down, the next tap on a vote option missed (measured: always in WebKit, at the
top of the page in Chromium too), because the options stay usable during a save.

A request that gets **no answer** (connection lost, or htmx's default timeout of 60
seconds) has no server text. The page carries two alerts in `<template>` elements, one
for a change and one for a link or a new sort order, and `initNoAnswerMessage` in
`ui.js` puts the right one into the error container on `htmx:error`.
Firefox and WebKit report the same event for a request that ends because the user
leaves the page, before `pagehide` (measured), so nothing shows after `beforeunload`.

### Second page regions

Content for a region outside the main swap target travels in `<hx-partial>`. One
typed component, `HxPartial`, writes the tag; its target is a closed set of ids.
A full page never contains the tag.

### Tabs open during a deploy

A tab keeps its scripts until it loads anew, and may not understand the answers of a newer
server. A tab with htmx 1.9 added the `<hx-partial>` regions of every new sort order to the
page instead of replacing them (measured). So every htmx request names the build of its
page in the header `PostPony-Build` (`hx-headers:inherited` on the body).
`stalePageMiddleware` compares it with the running build. When they differ, a GET answers
`HX-Redirect` with the requested address, and a change is carried out and answers
`HX-Refresh`. htmx 1.9 understands both headers. A request without the header comes from
before this check and counts as old.

Accepted costs: after every deploy each open tab reloads once, on its next request. Text
typed and not sent is lost then, and so is the message of a change refused in that answer.

### Vote form

The vote form saves through `hx-trigger="change delay:400ms, submit"`. The options
stay usable during a save, and each has a stable id, so htmx puts focus back.

The vote form and the "Set all" form share one request queue:
`hx-sync="#vote-region:replace"` on both. The newest save replaces a running one,
whichever form sent it.

Two small helpers in `ui.js` cover what no attribute can:

- `initNewestVoteWins` makes the newest action win. It does not show the answer to
  an older save while a newer choice waits in the 400 ms delay; the swap would drop
  the waiting trigger and lose the choice. A choice still waiting when "Set all" is
  sent is never sent by its own trigger, also when the "Set all" fails.
- `initSaveVoteOnLeaveAndStart` sends an unsaved choice as a beacon when the page
  goes away, or when a link that htmx follows swaps the form away
  (`htmx:before:cleanup`; no `pagehide` fires then). It also submits one made before
  htmx was ready. A click on an unsaved option
  that is already selected fires no `change` event, so the helper fires one: the retry
  waits in the same trigger as every other choice. A choice is unsaved when it
  differs from the last save the form sent, or when that save was refused or lost.
  Before the first save it is compared with the server's rendering. The rendering
  alone is not enough: a Participant who goes back to the rendered choice while
  another one is being saved would leave the other one on the server.

A save still running when the page goes away is not sent again, so the form sets
`keepalive` on its requests (`hx-config`): without it the browser drops the request
with the page and the Vote is lost (red e2e test).

Both forms name a small indicator (`hx-indicator="#vote-saving"`), because the page
stays usable during a save. htmx counts overlapping requests on it and hides it
after the last one. `initRequestSpinner`, which shows the page spinner for all other
requests, leaves out a request whose element has `hx-indicator`. CSS shows the
indicator 300 ms late, so it does not flash on a fast save, and hides it 400 ms late,
so it does not blink when an older save ends while a choice still waits.

### "Set all"

"Set all" is a form of its own. As submit buttons inside the vote form, Enter on a
vote option presses the first one and overwrites every date (measured in Chromium,
Firefox and WebKit). As a form it also works without JavaScript.

The server applies it, to the dates the form lists and that are still in the
team's poll. A date the Participant has not seen gets no Vote. An unknown value is
dropped, as an unknown single Vote is.

While "Set all" saves, `hx-disable="#vote-form input"` locks the vote options, so
no choice overtakes it. The vote form does not lock the "Set all" buttons in
return: that took the focus from a Participant who had moved on to one.

## Consequences

Accepted cases on the vote page:

- A replaced save may already have reached the server. The newer save, a choice or
  a "Set all", can then lose the optimistic-lock race (ADR-0028) and show the
  "reload" message. It needs two saves within one network round trip.
- A beacon can overrule a save that is still running. Normally the server has stored
  that save, and the beacon wins. When the server handles both at the same time, the
  optimistic lock refuses the one that ends second. When the save arrives after the
  beacon, the save wins. In both cases the older choice can stay, and nobody is told,
  because the page is gone. It needs a change of mind and a page leave within 400 ms
  while a save is running.
- After a failed save the unsaved choice is still selected. A reload sends it as a
  beacon, and the server can render the page first: the page then shows the old
  Vote until the next load.
- When "Set all" fails, a choice it dropped stays selected but unsaved until it is
  picked again, until the next change, or until the page is left.

## Alternatives considered

- **Morph swaps**, everywhere or targeted. Rejected: they would only save
  re-mounting the date pickers. With every swap on `outerMorph` 4 of 220 e2e tests
  failed (heading focus after a navigation and after Confirm, a popup that must
  close). An "add" form also kept its typed text after the save, and the screen
  kept the user's value where the server had answered another one.
- **`hx-status:4xx` on the layout** for thrown errors. Rejected: it overrides the
  response headers and cannot tell a thrown error from a refused change; 8 of 220
  e2e tests failed. Keeping it would move every refusal from 400 to 422.
- **A cookie for the build of the page.** Rejected: all tabs share it, so one new tab
  makes the old ones look current.
- **A number raised by hand for incompatible changes.** Rejected: fewer reloads, but
  forgetting it brings the fault back.
- **`hx-swap-oob`** for second regions. It still works in htmx 4. Rejected: the
  htmx 4 guidance prefers `<hx-partial>`, and the code shall use one form.
- **`hx-sync` with `queue last` or `drop`** on the vote form. Rejected: `queue
  last` saves the second choice but shows the first, `drop` loses it.
- **A queue per form, each form locking the other.** Built first, and dropped: it
  is the lock that took the focus from the "Set all" buttons.
- **"Set all" on the whole poll.** Rejected: it would give a Vote on a date the
  Participant has not seen.
- **A 400 for an unknown "Set all" value.** Rejected: it needs a new message, and
  an unknown single Vote is dropped without one.
- **View transitions** (`transitions`). Rejected: a fade on every change is
  decoration, which the UX guidelines rule out on task pages. htmx runs the
  transitions one after the other (read from the source), so quick actions such as
  saving Votes would wait for each other.
- **The `hx-preload` extension.** Rejected: it saves only the time between press and
  release, on links that are nearly all in the create wizard. It also starts on
  `touchstart` (read from the source), so a finger that only scrolls a list of
  leagues, groups or teams can cause a request to click-tt.ch.
- **The `hx-browser-indicator` extension.** Rejected: the page spinner already shows
  for every request except Vote saves, which have their own. The extension starts a
  navigation to the same page for each request (read from the source), next to the
  history handling the back button relies on. Without the Navigation API it does
  nothing, so the spinner would have to stay.
