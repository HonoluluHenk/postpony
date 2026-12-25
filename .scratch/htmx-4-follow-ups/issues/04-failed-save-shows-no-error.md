# 04: A change that fails on the network says so

Status: needs-triage

**What to build:** When a change cannot reach the server, or gets no answer within 60 seconds, the user is told that it was not saved. Today nothing is said: the spinner goes away and the page looks as if all went well.

**Worst on the vote page:** A Vote saves by itself, so there is no button to press again. The option the Participant picked stays selected, and "Votes saved" from an earlier save stays on the page. The Participant believes the Vote is in.

**Seen on:** Vote page, UX review of `.scratch/htmx-4/issues/02-set-all-as-its-own-form.md`, 2026-12-26. It existed before that ticket.

**Cause (from the code):** An answer with an error status shows in the error container, because the server sends the message. A lost connection or a timeout has no answer. htmx reports it as `htmx:error`, and no listener in `src/public/assets/js/ui.js` handles that event. So every htmx change on every page is affected, not only Votes. Only the vote page was looked at.

**Decide first (maintainer):**

- The text, in English and German. Proposal: "Your change was not saved. Check your connection and try again." / "Deine Änderung wurde nicht gespeichert. Prüfe deine Verbindung und versuche es nochmals."
- Every page, or the vote page only. Proposal: every page, in the error container, since the cause is the same.
- What the vote options show after a failed save: the choice that was not saved (as today), or the last saved Vote.

**Blocked by:** `.scratch/htmx-4/issues/03-votes-save-through-htmx-attributes.md`, which rewrites how a Vote is saved.

- [ ] After a lost connection and after a timeout, the message shows in the error container and is announced to a screen reader.
- [ ] "Votes saved" from an earlier save is gone when a later save fails.
- [ ] The next successful change removes the message.
- [ ] A save that a newer choice replaced shows no message: htmx aborts it on purpose.
- [ ] The text comes from the locale files; no text is written in the script.
- [ ] An e2e test loses the connection during a Vote. Model: the lost-connection test in `e2e-tests/interaction-timing.e2e.ts`.
- [ ] The `ux-reviewer` agent has reviewed the message.

## Comments
