# 07: A Vote is saved when the Participant follows a link right after choosing

Status: done

**What to build:** A Participant who picks a vote option and within 400 ms clicks a link that stays inside the app, such as the header logo, finds the Vote saved. Today the Vote is lost without a word. When the Participant leaves the page for good, the Vote is already saved.

**Not proved yet:** Read from the code while working on `.scratch/htmx-4/issues/03-votes-save-through-htmx-attributes.md`, 2026-12-26. Nobody has run it. The first step is a test that shows the loss. By the same reading, the fault is older than the htmx 4 migration.

**Cause (from the code):** The vote form waits 400 ms before it saves (`hx-trigger="change delay:400ms, submit"` in `src/routes/join/vote.tsx`). htmx follows a boosted link by swapping the page content. The form goes away and its waiting save with it. The helper for this case, `initSaveVoteOnLeaveAndStart` (`src/public/assets/js/ui.js`), sends the choice only on `pagehide`, and a swap does not fire that event.

**Blocked by:** None. `.scratch/htmx-4/issues/04-docs-and-project-guidance.md` writes the ADR on the vote form: update it if the behaviour it describes changes.

- [x] An e2e test picks an option, clicks the header logo at once, opens the vote page again and sees the Vote. It is red before the fix. Model: "a Vote is saved when the Player leaves right after choosing" in `e2e-tests/interaction-timing.e2e.ts`.
- [ ] If that test is green without a fix, the finding is wrong: write that under *Comments* and close the ticket.
- [x] The choice is sent once, not twice.
- [x] A choice that "Set all" has overruled is not sent.
- [x] The existing vote tests pass unchanged.

## Comments

- 2026-12-26, implemented. The e2e test was red before the fix, so the finding is right and the second box does not apply. htmx clears the waiting trigger when it removes the form. `initSaveVoteOnLeaveAndStart` (`ui.js`) now listens for `htmx:before:cleanup` on the vote form and sends an unsaved choice as the same beacon as on `pagehide`.
