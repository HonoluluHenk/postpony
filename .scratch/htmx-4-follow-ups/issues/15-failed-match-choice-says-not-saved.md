# 15: A failed "Select" in the wizard does not speak of a change

Status: done

**What to build:** When choosing a match in the create wizard gets no answer, the page says "The page could not be loaded. …". Today it says "Your change was not saved. …", but the user only chose a match.

**Seen on:** Wizard, matches step, all widths (UX review of `06-webkit-tap-misses-after-refused-vote.md`, 2026-12-26). It is older than that ticket. Severity: low.

**Cause (from the code):** `initNoAnswerMessage` (`src/public/assets/js/ui.js`) counts every POST as a change, and "Select" is a POST. The maintainer decided on 2026-12-26 that "Refresh schedule check", also a POST, keeps this message (`04-failed-save-shows-no-error.md`).

**Blocked by:** None.

- [x] A failed "Select" shows the text for a page that could not be loaded.
- [x] Every other POST keeps its message.

## Comments

- 2026-12-27, implemented: a request whose answer replaces `#main-content` counts as a page, whatever its method. "Select" is the only POST that does; every other POST has a target of its own and keeps its message.
- Correction: "Select" does change something. The server creates the Postponement and sends the user to its page. The text for a page still fits, because the user waits for the next page.
- Older, not changed: when the server created the Postponement and only its answer got lost, pressing "Select" again creates a second one.
