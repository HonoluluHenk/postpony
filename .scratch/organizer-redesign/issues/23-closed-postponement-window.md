# 23: Closed postponement window

**What to build:** A follow-up of ticket 22 (see its `## Comments`, "Open point (product decision)"). The user's decision: the server only accepts Proposed Dates up to 4 weeks after the original match, and this is a league rule. Once that window has ended (no date could pass the server's existing validation any more), the Organizer page hides the Proposed Dates Generator and the single-date form and shows one short line instead, saying the 4-week window after the original match has ended. No instruction to do anything impossible; German uses "du", no "!".

**Blocked by:** None

**Status:** done

- [x] The "window ended" decision uses the same limit as the server validation (one shared function, no second copy of the 4-week rule); the server keeps rejecting late POSTs as today.
- [x] Applies wherever those forms render (initial page and every HTMX partial that re-renders them); no effect while the window is open or in Confirmed.
- [x] Ticket 22's fallback in `defaultGeneratorDateRange` ("anchored To not after From"): if it is now only reachable once the window has ended, it and its tests are deleted; otherwise it stays, with the reason.
- [x] Unit tests with a pinned clock (window open, last valid day, ended); one e2e asserting what the user sees (note visible, generator and single-date form absent by role/name) for a match long past; axe passes. No time-dependent baselines.
- [x] The rule is recorded in GLOSSARY.md (if the window is a domain term worth naming) and the matching arc42 section; the ux-reviewer has checked the Organizer page in that state.

## Comments

2026-12-20 (implementation):
- **One rule:** `planningWindowEnd(original, today)` in `proposed-dates-generator.ts` (original + 4 weeks; no original: today + 4 weeks) is the generator's To cap, the generator's default To and the base of `planningWindowEnded` (last day <= today). "Ended" follows the existing validation: From >= today and To > From, so on the last day itself no range passes and the note shows. If the window should only end after its last day, that is a change to the server rule, not just the UI.
- **Where:** `buildEditPartialsData` sets `planningWindowEnded`, so the GET and every partial agree. Draft: only the note (plain text, `data-focus-heading="#edit-head h1"`), "How it works" hidden (rendered `hidden`, so an OOB swap still replaces it). Voting: no "Add dates" button or panel; the note sits under the heading row, styled like the confirm reason. Confirmed: unchanged.
- **Ticket 22's fallback deleted:** "anchored To not after From" is exactly "window ended" (without an original match To = today + 4 weeks, always after today), and then the generator is not rendered. Default To is now just `planningWindowEnd`; the two ended cases of its test are gone.
- **Server:** a late Generate is still refused by the To cap (now answering with the note). ux-reviewer found that the single-date POST had no window check at all; it is now refused with a 409 once the window has ended. Inside an open window a single date after the last day is still accepted, as before: recorded in arc42 §11.2. Capping it too would be a further rule change.
- **e2e:** new test in `organizer-draft.e2e.ts` (29.08.2026 match: note visible, generator and single-date form absent, axe). Three tests that added dates to the 29.08.2026 match now fail by design and were moved: `clash-checks` uses `createSession` (14.01.2027; Thun is the away side there, so the chip reads "(away)"), the guest-side claim in `scraping-flow` moved to its own test via Thun's 20.01.2027 match, `postponement-creation` lost its Draft-generator step (covered in `organizer-draft`). No baselines changed.
- **Ceiling:** the e2e fixture's default match (14.01.2027) leaves its window on 11.02.2027; after that the add forms vanish and the suite fails. Refresh the fixtures before then (arc42 §11.2).
- **ux-reviewer** (Draft and Voting, 390/1280, en/de): fixed the single-date refusal, the hidden "How it works", focus fallback, Draft note in primary ink, Voting note styled like the other reason, en copy now says "you". Not done: hiding the bookmark line in ended Draft (it is still the only way back to the page); stating the last day in the note (optional). Added the hide-instead-of-disable exception to `docs/ux-guidelines.md`. Slop Cop: Draft 0; Voting one `faq_accordion` flag, a false positive (native disclosures required by the guidelines).
