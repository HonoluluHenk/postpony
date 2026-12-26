# 15: A failed "Select" in the wizard does not speak of a change

Status: needs-triage

**What to build:** When choosing a match in the create wizard gets no answer, the page says "The page could not be loaded. …". Today it says "Your change was not saved. …", but the user only chose a match.

**Seen on:** Wizard, matches step, all widths (UX review of `06-webkit-tap-misses-after-refused-vote.md`, 2026-12-26). It is older than that ticket. Severity: low.

**Cause (from the code):** `initNoAnswerMessage` (`src/public/assets/js/ui.js`) counts every POST as a change, and "Select" is a POST. The maintainer decided on 2026-12-26 that "Refresh schedule check", also a POST, keeps this message (`04-failed-save-shows-no-error.md`).

**Blocked by:** None.

- [ ] A failed "Select" shows the text for a page that could not be loaded.
- [ ] Every other POST keeps its message.

## Comments
