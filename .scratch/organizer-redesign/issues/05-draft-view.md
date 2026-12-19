# 05: Draft view: propose dates first

**What to build:** An Organizer with a new Postponement sees a page with one job: propose dates. The Proposed Dates Generator leads, "Add one date" is the secondary option below it, and nothing that needs a date is shown yet.

**Blocked by:** 04.

**Status:** done

- [x] In Draft the generator is the main content and "Add one date" is available below it.
- [x] Sharing links, player lists, vote sections and list actions are not rendered in Draft.
- [x] "Generate" is the only filled button in Draft.
- [x] Adding the first Proposed Date, by generator or single form, switches the page to the Voting view without a reload.
- [x] Deleting the last Proposed Date in Voting leaves a page that says there are no Proposed Dates and offers the add forms.
- [x] E2E covers what is present and absent in Draft and the switch to Voting; the Draft baselines are updated.

## Comments

- **Draft view:** `EditGrid` branches on `status === 'Draft'` (the domain guarantees Draft ⇔ no Proposed Date). Draft renders a "Generate proposed dates" section (h2, plain section, not a disclosure) and an "Add one date" section (h2, `AddDateForm`, now exported). No sharing links, players, Organizer actions, rail, list actions or vote sections. The first date's `#edit-grid` swap plus the existing OOB head/"How it works" (`statusChanged`) switches to Voting without a reload.
- **Buttons:** the single-date submit is `button border` and left-aligned in every status (was filled, right-aligned), so Generate is the one filled button in Draft. This also changed the Voting baselines and `edit-with-votes`.
- **Venue options:** shared `venueOptionElements()` for both forms; fixes the generator's empty venue select in Voting without scraped venues (exploration Gotcha 12).
- **Phone:** the "stack date + venue below 600 px" rule now targets `.add-date-form` (was `.edit-rail form`), so it also holds in Draft.
- **Copy:** new key `add_one_date` (en "Add one date", de "Einen Termin vorschlagen"); de `proposed_dates_generate_section` "Termine vorschlagen (Generator)" → "Mehrere Termine vorschlagen" (ux-reviewer: the pair contrasts by number like the English, no bracketed jargon).
- **Tests:**
  - `EditPage.createSession(page)` without dates now returns only `{editPage}`, because Draft has no sharing links. With a non-empty date tuple it returns `{session, editPage}`. `editPage.readSession()` reads the links later, e.g. in `postponement-editing`, whose `beforeEach` stays a Draft.
  - E2E tests that relied on sharing links or players in a Draft now add one date first.
  - `edit-handlers.spec.ts` `seedSession` now derives Voting when it is given dates, because Draft with dates is impossible.
  - New `organizer-draft.e2e.ts` covers: present and absent in Draft at both widths, the one filled button, the switch to Voting by single date and by generator (same document), and deleting the last date in Voting.
  - Draft baselines regenerated.
- **Open question (ux-reviewer finding 1):** Voting with 0 dates, after deleting the last one, still shows the full Voting view, sharing links and Organizer actions included. The page follows the status as the spec says, and the ticket only asks that this state say there are no dates and offer the add forms, which it does. Should it instead fall back to the Draft layout (`proposedDates.length === 0`)? That is a product decision.
- **Open question (ux-reviewer):** checklist item 13 (swap test) cannot pass in Draft by design, because there are no date rows or vote dots yet. Exempt Draft, or preview the signature?
- Slop Cop was not run; the reviewer worked from the screenshots.
- **Update (ticket 10, user decision):** the "Voting with 0 dates" question is settled as a domain change: deleting the last date of a Voting Postponement moves it back to Draft (ADR-0030), so the page shows the Draft view. The "no dates left" test in `organizer-draft.e2e.ts` now checks the return to Draft; the Voting empty state is gone.
