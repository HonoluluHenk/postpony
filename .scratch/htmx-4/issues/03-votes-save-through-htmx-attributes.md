# 03: Votes save through htmx attributes

Status: ready-for-agent

**What to build:** A Vote saves at once through htmx attributes instead of hand-written timers, guards and focus records. A Participant sees today's behaviour with one difference: the vote options stay usable while a save runs, and a choice made during a save is the one that is saved and shown. Read `.scratch/htmx-4/spec.md` first: *Vote form* under Implementation Decisions and *Measured facts* 3.

**Blocked by:** 02 ("Set all" as its own form, applied by the server)

- [ ] The vote form saves through htmx attributes. From the prototype: `hx-trigger="change delay:400ms, submit"` and `hx-sync="this:replace"` on the form. It keeps its target, its swap, `autocomplete="off"` and the "Save votes" button for a Participant without JavaScript.
- [ ] Every vote option has a stable, unique id. After a save htmx puts focus back on the option used, without scrolling the page. No application code restores that focus.
- [ ] Deleted from the client script: the debounce timer, the in-flight guard, the disabling of controls, the busy mark on the form, the focus record in `sessionStorage` with its two functions, and the vote form's own htmx listeners.
- [ ] Kept, as one small helper: on page leave a choice that differs from the server's rendering is sent as a beacon; on page start such a choice is submitted through the form. "Differs" means an option whose checked state is not the one the server rendered. A `// ponytail:` comment says that htmx 4 offers no hook for a save still waiting in a trigger delay.
- [ ] Moving through the options with the arrow keys saves once, when the Participant settles.
- [ ] A choice made while a save is running ends saved and shown: the newer request replaces the running one. The spinner stays until the newer save ends.
- [ ] The two tests of ticket 02 for "Set all" and a single choice on a delayed answer still pass, now with the vote form on htmx attributes.
- [ ] A tooltip dismissed with Escape stays dismissed on the option that keeps focus across a save, as today.
- [ ] Tests: one e2e test covers a choice made during a delayed save. The existing voting e2e tests pass unchanged. The helper has its cases in the browser specs; specs of deleted code are deleted with it.
- [ ] The `ux-reviewer` agent has reviewed the vote view.
- [ ] `npm run verify` passes; coverage stays at or above 95% for all metrics.

## Comments

- Decisions grilled with the maintainer on 2026-12-25.
- Split from the former ticket "Vote form on htmx attributes" on 2026-12-25.
- Known and accepted: a replaced save may already have reached the server. The newer save can then lose the optimistic-lock race and show the "reload" message (409). It needs two choices within one network round trip after the 400 ms pause.
- Known and accepted: after a save that failed, the unsaved choice still differs from the server's rendering. A reload sends it as a beacon, and the server can render the reloaded page first. The page then shows the old Vote and the server holds the new one until the next load.
