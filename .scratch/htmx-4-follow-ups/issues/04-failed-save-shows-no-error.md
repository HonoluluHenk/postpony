# 04: A change that fails on the network says so

Status: ready-for-agent

**What to build:** When a change cannot reach the server, or gets no answer within 60 seconds, the user is told that it was not saved. Today nothing is said: the spinner goes away and the page looks as if all went well.

**Worst on the vote page:** A Vote saves by itself, so there is no button to press again. The option the Participant picked stays selected, and "Votes saved" from an earlier save stays on the page. The Participant believes the Vote is in.

**Seen on:** Vote page, UX review of `.scratch/htmx-4/issues/02-set-all-as-its-own-form.md`, 2026-12-26. It existed before that ticket.

**Cause (from the code):** An answer with an error status shows in the error container, because the server sends the message. A lost connection or a timeout has no answer. htmx reports it as `htmx:error`, and no listener in `src/public/assets/js/ui.js` handles that event. So every htmx change on every page is affected, not only Votes. Only the vote page was looked at.

**Decided by the maintainer on 2026-12-26:**

- The text: "Your change was not saved. Check your connection and try again." / "Deine Änderung wurde nicht gespeichert. Prüfe deine Verbindung und versuche es nochmals."
- It applies to every htmx change on every page, in the error container.
- After a failed Vote save the vote options keep the choice that was not saved. The page does not go back to the last saved Vote.

**Blocked by:** `.scratch/htmx-4/issues/03-votes-save-through-htmx-attributes.md`, which rewrites how a Vote is saved.

- [ ] After a lost connection and after a timeout, the message shows in the error container and is announced to a screen reader.
- [ ] After a failed Vote save, the option the Participant picked is still selected, and picking an option again saves it.
- [ ] "Votes saved" from an earlier save is gone when a later save fails.
- [ ] The next successful change removes the message. The same holds for a message the server sent: today it stays on the vote page after a successful retry (UX review of htmx-4 ticket 03, 2026-12-26).
- [ ] A save that a newer choice replaced shows no message: htmx aborts it on purpose.
- [ ] The text comes from the locale files; no text is written in the script.
- [ ] One e2e test loses the connection during a Vote, one during a change on a captain page. Model: the lost-connection test in `e2e-tests/interaction-timing.e2e.ts`.
- [ ] The `ux-reviewer` agent has reviewed the message.

## Comments

- Text, scope and the state of the vote options decided by the maintainer on 2026-12-26.
- A choice that was not saved still differs from the server's rendering. When the Participant leaves the page, it is sent once more as a beacon (`.scratch/htmx-4/spec.md`, *Vote form*). That is wanted.
- The text speaks of a change. A lost connection while following a link is no change: check what the user sees there, and ask the maintainer if the text does not fit.
