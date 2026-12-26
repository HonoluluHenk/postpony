# 03: Votes save through htmx attributes

Status: done

**What to build:** A Vote saves at once through htmx attributes instead of hand-written timers, guards and focus records. A Participant sees today's behaviour with one difference: the vote options stay usable while a save runs, and a choice made during a save is the one that is saved and shown. Read `.scratch/htmx-4/spec.md` first: *Vote form* under Implementation Decisions and *Measured facts* 3.

**Blocked by:** 02 ("Set all" as its own form, applied by the server)

- [x] The vote form saves through htmx attributes. From the prototype: `hx-trigger="change delay:400ms, submit"` and `hx-sync="this:replace"` on the form. It keeps its target, its swap, `autocomplete="off"` and the "Save votes" button for a Participant without JavaScript.
- [x] Every vote option has a stable, unique id. After a save htmx puts focus back on the option used, without scrolling the page. No application code restores that focus.
- [x] Deleted from the client script: the debounce timer, the in-flight guard, the disabling of controls, the busy mark on the form, the focus record in `sessionStorage` with its two functions, and the vote form's own htmx listeners.
- [x] Kept, as one small helper: on page leave a choice that differs from the server's rendering is sent as a beacon; on page start such a choice is submitted through the form. "Differs" means an option whose checked state is not the one the server rendered. A `// ponytail:` comment says that htmx 4 offers no hook for a save still waiting in a trigger delay.
- [x] Moving through the options with the arrow keys saves once, when the Participant settles.
- [x] A choice made while a save is running ends saved and shown: the newer request replaces the running one. The spinner stays until the newer save ends.
- [x] The two tests of ticket 02 for "Set all" and a single choice on a delayed answer still pass, now with the vote form on htmx attributes.
- [x] A tooltip dismissed with Escape stays dismissed on the option that keeps focus across a save, as today.
- [x] Tests: one e2e test covers a choice made during a delayed save. The helper has its cases in the browser specs; specs of deleted code are deleted with it.
- [ ] The existing voting e2e tests pass unchanged. Not met: see *Comments*, one test got a stricter end and the helpers moved.
- [x] The `ux-reviewer` agent has reviewed the vote view.
- [x] `npm run verify` passes; coverage stays at or above 95% for all metrics.

## Comments

- Decisions grilled with the maintainer on 2026-12-25.
- Split from the former ticket "Vote form on htmx attributes" on 2026-12-25.
- Known and accepted: a replaced save may already have reached the server. The newer save can then lose the optimistic-lock race and show the "reload" message (409). It needs two choices within one network round trip after the 400 ms pause.
- Known and accepted: after a save that failed, the unsaved choice still differs from the server's rendering. A reload sends it as a beacon, and the server can render the reloaded page first. The page then shows the old Vote and the server holds the new one until the next load.
- Done on 2026-12-26. `npm run verify` is green: 1950 unit and browser specs, 243 of 243 e2e tests without a retry, all metrics at or above 98.6%. The race tests (14 tests, 40 repeats each) passed 560 of 560 runs.
- The existing voting e2e tests pass. One of them ("Set all" chosen while a choice is saving) got a stricter end: every date shows "No". Their helpers moved out of the `describe` so the new tests can use them.
- **For ticket 04, the ADR on the vote form.** It differs from the spec in these points:
  - **One queue, not two locks.** Both forms have `hx-sync="#vote-region:replace"`: the newest save replaces a running one, whichever form sent it. The vote form no longer has `hx-disable`. Locking the "Set all" buttons during a vote save took the focus from a Participant who had moved on to one (red e2e test). "Set all" keeps `hx-disable="#vote-form input"`.
  - **A choice waiting while an older save is answered.** With the options usable during a save, the answer can arrive in the 400 ms before a newer choice is sent. htmx then replaces the form and drops the waiting trigger: the choice was lost (red e2e test). `initWaitingChoice` (`ui.js`) does not show the answer to a save when the form has changed since; the waiting choice sends the whole form. An error answer is still shown.
  - **A choice waiting when "Set all" is sent.** Measured: red when the "Set all" request reaches the server after the choice; the page then showed the Votes from before "Set all". `initWaitingChoice` sends nothing from a form whose options are locked. An attribute cannot do it: htmx 4 checks a trigger filter before the delay, not after.
  - Both listeners carry a `// ponytail:` comment. The unsaved-choice helper of the ticket is `initUnsavedChoice`; it ignores locked options, so it sends no beacon while "Set all" saves.
- **Accepted cases, for the ADR.** The 409 case now also covers a single choice followed by "Set all". When a choice waits and the older answer arrives first, the spinner goes off until the choice is sent (UX review: about 240 ms). When "Set all" fails, a choice it dropped stays selected but unsaved until the next change, or until the page is left.
- An arrow key and Enter within 400 ms no longer leaves the spinner on, and Enter keeps focus on the option: both have an e2e test. The calendar export link got an id, so it keeps focus across a save too.
- UX review of 2026-12-26, caused by this ticket and **not fixed**: in WebKit at 390 px, on a scrolled page, the tap after a refused save misses. The error bar pushes the options down 68 px, and WebKit moves the page back only at the next press (10 of 10 runs; 0 of 10 before this ticket). Chromium and Firefox are fine. The proposed fix, an error container that takes no space in the page, changes every page and was not tried. It needs a ticket.
- UX review, existed before and not fixed: the first "Votes saved" after a page load moves the options down 40 px; on a scrolled page it is off screen; the error bar stays after a successful retry; a Venue popup opened during a save closes with the answer; a reload within 400 ms of a choice can show the old Vote.
- Read from the code, existed before and not fixed: a choice followed within 400 ms by a boosted link (the logo) is lost, because the page does not go away and no beacon is sent.
