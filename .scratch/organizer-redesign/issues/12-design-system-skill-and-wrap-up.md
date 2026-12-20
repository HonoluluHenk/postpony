# 12: Design-system skill and wrap-up

**What to build:** Later agent sessions follow the redesign without being told: `docs/ux-guidelines.md` matches what was built, the CSS skill points to it instead of repeating it, the docs match the code, and every touched page has passed the anti-slop gate and the `ux-reviewer` agent.

**Blocked by:** 03, 11, 16 and 17.

**Status:** done

- [x] `docs/ux-guidelines.md` is checked against the finished pages; any rule that changed during implementation is updated there, and its note that the rules describe a target is removed.
- [x] The CSS skill points to `docs/ux-guidelines.md` for direction, action hierarchy, page patterns and copy rules, and keeps only how the CSS is organised.
- [x] Token tables duplicated in the skill are replaced by a pointer to the design-token layer.
- [x] The arc42 sections for the edit page, the UI concepts and the decisions list match the code; the "last verified" line is bumped.
- [x] ~~The superseded issues of the `organizer-edit-ux` spec (01, 02, 08, 09, 10, and the per-row reason of 03 and the clear chips of 04) carry a comment pointing to this spec.~~ Dropped by user decision (2026-12-19): the user deleted the `organizer-edit-ux` folder.
- [x] Design Slop Cop is run on the start page and on the Organizer page in Draft, Voting and Confirmed; each scores 0 or its remaining flags are listed as named false positives.
- [x] The `ux-reviewer` agent has reviewed those pages at both widths; its findings are fixed or answered in the ticket comments.
- [x] `npm run verify` passes and every coverage metric is at 90% or above.

## Comments

**Docs.**
- `docs/ux-guidelines.md`: the "rules describe a target" note is gone. Updated to match the built pages: two text roles (`#6b7487` is a border colour, 4.4:1 is too light for small text); disclosure buttons ("Add dates"); leave out what would be empty; the server refuses what a status locks (ticket 15); focus stays on the control used; condensed numerals in date rows; the one date format; the Venue Occupancy chip only at the limit; one word per concept ("angenommen", "wieder öffnen"). New section "Page patterns" (head, bookmark line, sharing row, section heading with its action, date row, unavailable reason, hidden item, votes table). "Titles are left-aligned" now says that the shared header still centres the `h1` on the start page, the wizard, and the Opponent Captain and Participant pages.
- `css-styling` skill: reduced to how the CSS is organised (files, cascade, token facts that `design-tokens.css` doesn't tell you, conventions, accessibility mechanics, gotchas). The token tables became a pointer to `design-tokens.css`; direction, actions, page patterns and copy point to `docs/ux-guidelines.md`. Stale facts removed: the sidebar width, the 72rem edit width, the spinner values.
- arc42: 05 (layout title swap, `addFormDefaults`), 08 (boost swap and `#site-title`, `formatHint`, picker parsing, Generate focus id, focus rings and select chevron, weights), 11 (pre-redesign look left on the other pages); README "last verified" bumped. ADR-0030 status is now "implemented".

**Hand-offs to 12.**
- 03: boosted swaps no longer nest `main#main-content` (the container sets `hx-swap="outerHTML"`). A boosted page partial re-sends the header `h1` out of band (`#site-title`; an empty hidden slot on the edit page) and the `<title>`. The start button is boosted again, since its `hx-boost="false"` was only a workaround. The logo link's name is localized (`logo_home_label`: "PostPony home" / "PostPony Startseite").
- 06: field selects show a chevron (a CSS mask, `--icon-chevron-down`) and focus with the 2 px indigo border like text inputs. The outline ring now applies only to selects outside a field.
- 06/11: the en placeholder reads "hh:mm am" (`formatHint`). "am/pm" does not fit the generator's time fields at 390 px; the narrow fields also lost 8 px of picker padding. The Generate submit has `id="generate-submit"`, so focus stays on it after a failed Generate.
- 15: `confirmed_date_creation_closed` is shorter ("Reopen the postponement to add proposed dates." / "Öffne die Verschiebung wieder, bevor du Termine vorschlägst."). German now uses "Wieder öffnen" and "Wieder geöffnet: N Mal".

**Beyond the hand-offs.**
- The guidelines say weights 400/500. The Organizer page had 600 on the week head, the date numerals, the sort label and the clash warning; these are now 500. Weight 600 remains on the Opponent Captain and Participant pages (out of scope, recorded in arc42 §11).

**ux-reviewer** (start page; Organizer page in Draft, Voting, Voting with votes and a hidden date, reopened, and Confirmed; 390 and 1280; en and de).
- Fixed:
  - The de date picker read the server's `11.02.2027` as 2 November, so Generate failed with its own defaults. This bug was already on `main`; it is the 06 → anyone hand-off. `ui.js` now parses the value in the locale's token order. Covered by a browser spec and a German e2e test.
  - The generator's form-level error was a filled red block; it and the two schedule-check errors are now red text (`error-text`).
  - The To field's error ran over the Venue label. Generator field errors now take room under their field.
  - The single-date field emptied after a failed Generate. The failed-Generate responses now carry the initial render's start values (`addFormDefaults`). I first applied the defaults to every partial, but that let air-datepicker's re-init write the default back over a just-typed date (an e2e race), so it is limited to the generator's error responses. After a successful single add the field still starts empty.
  - German error copy quotes «Von».
  - The sort options were 12 px; they now match the "Sort by" label.
  - The language select is now an outlined control in the app font. It is shared header, so this changed every baseline.
- Answered:
  - German "Termine hinzufügen" wraps under its heading at 390. I kept the label and wrote the wrap into the "Section heading with its action" pattern.
- Left open:
  - The de/en date placeholders are still tokens (`dd.MM.yyyy`, `HH:mm`, `MM/dd/yyyy`). Words like "TT.MM.JJJJ" are a copy decision.
  - The "Refresh schedule check" tooltip fails the removal test; earlier tickets kept it.
- Design Slop Cop (run by the reviewer): start page 0, Draft 0, Voting 7, Confirmed 7. The only flag on Voting and Confirmed is `faq_accordion` on the native `<details>` (a date's vote dots, "Votes by player", "Other proposed dates"). It is a false positive: these are the disclosures the guidelines require for secondary material, not an FAQ.

**Open questions for the user** (not decided here):
1. The status chip ("Status: Voting") is a chip that is not an exception (checklist 9). Keep it as a chip or make it plain text? (from 04)
2. Swap test (checklist 13) in Draft, where there are no rows or dots yet: exempt Draft? (from 05)
3. Should vote dots needing a non-colour cue become a Signature rule? The code already has one (from 09).
4. Keep "How it works" in Confirmed, closed? Its Draft steps name links that appear only in Voting. Should the guidelines list "open in Draft" as an exception to "closed by default"? (from 11 and the reviewer)
5. Confirmed head: the vote dots sit between the match-up and the meta line. Add them to the Head pattern, or move them?
6. Voting with two accepted dates shows two filled "Confirm date" buttons, and disabled Confirms are grey filled blocks. Is the rule "one filled button per view" or "one filled action per date row"?
7. "One date format per page": the votes table rows (no year), the week range ("Mar 2 – Mar 8") and the row's screen-reader heading ("Th, Mar 5, 2026, 8:00 PM") use other formats. Write these exceptions into the guidelines?
8. Header titles on the start page, wizard, Opponent Captain and Participant pages are still centred. Fix this in the second redesign phase?
9. Older questions still open: the "Add dates" label when open, "Venue match limit" vs the glossary term, "–" vs "No limit", 40 px rows, the list `aria-label` on the occupancy conflicts, Remove player in Confirmed on the Opponent page.

**Not done, found:**
- The Draft baselines show today's date in From. They stay within the 2 % tolerance today, but this is time-dependent (pre-existing).
- "Player name is required" is still English on the German page (09 → fix pass, not addressed to 12).
- Not reformatted: the IDE formatter acts on the main checkout (brief).


## Review fixes

Branch `organizer-redesign-review-fixes`. Fixes the standards and spec review of the integration branch, plus the user decisions of 2026-12-20.

- **Confirmed lock in the domain** (spec 1, smell 5): `PostponementRules.addPlayer/removePlayer/setVotable/setOpponentVotable/setAccepted/deleteProposedDate` throw `ConfirmedLockError` (409) on a Confirmed Postponement. `runEditCommand` and `runOpponentCommand` reword it per role (new key `opponent_confirmed_changes_closed`). `POST /edit/:id/refresh-clashes` is rejected before scraping, and `applyClashCheckResult` never closes a date while Confirmed. The handler-level guards are gone.
- **User decisions:** the Opponent page has no Votable/Accepted toggles in Confirmed (the server rejects them too), and its "How it works" is closed there. The status chip is recorded as the accepted chip exception. Header titles are left-aligned on every page. Confirm is filled on each confirmable row and outlined while disabled; the e2e counts filled buttons. Date placeholders show "TT.MM.JJJJ" / "MM/DD/YYYY". fr-CH/it-CH show "DD.MM.YYYY": they use the day-first format, spelled in English letters (ADR-0016), so "MM/DD/YYYY" would be wrong for them. The parser tokens stay internal; dead `inputFormat` is removed.
- **Standards (a):** removed the committed Vitest failure screenshots and gitignored them. The organizer baselines mask the server-filled From/To. The listed CSS selectors in e2e are now accessible locators (vote-dot text alternative, "N/M voted", the players list, add-player forms named by their team heading). The voting list is a `div` (its h2 shares the head row). "Matches at this venue" / `.occupancy-matches` replace the conflict wording. GLOSSARY: Calendar Export and Opponent Votable now match the page. The redundant check icons are dropped. New `--picker-btn-size` token. `PostponementStatus` is typed in e2e. Nine dead locale keys are deleted. Ponytail notes on `parsePickerDate` and `initDisclosureButtons`. The focus fallback uses `data-focus-heading`. `formatHint` and the O(P²·D) `joined()` are gone.
- **Spec 3–9:** "Votes by player" is left out when neither team has players. The Confirmed history is in date order and shows no refresh/stale alerts. The label is now "Venue occupancy limit" (de "Hallenbelegungslimit", matching the existing validation message). "Player name is required" is localized (de "Spielername fehlt").
- **Smells:** `opponentTeam` / `storedTeamName` / `teamName` moved to `lib/postponement.ts`. `joined` is now a flag on `ownTeamResults`' vote cells. `ProposedDates` is split into `VotingDates` / `ConfirmedHistory` with shared `DateGroups` / `DateRow`. One `renderAddDates` helper. `WorkflowInstructions` takes only `confirmedNote`. `route-classes.spec.ts` has no empty registries and no unit-spec-only hooks. Shared `AddPlayerForm` (the Opponent page's Add player is now bordered and inline, like the Organizer's). Renames: `TeamVotesView`/`buildTeamVotesView` (`team-votes-view.ts`), `ProposedDates`, `.dates-list`, `.organizer-page`. `EditGrid` is kept: it is tied to the `#edit-grid` HTMX target throughout. Dropped the two tests guarding deleted features.
- **Baselines:** regenerated the start, wizard (scrape-leagues), join, organizer Draft/Voting and edit-with-votes baselines and looked at each. The Confirmed baselines did not change. The Draft phone generator header wraps to two lines; the headers are now bottom-aligned. The gap above "Proposed dates" is 16 px smaller since it is no longer a `<section>`; it now follows the grid gap.
- **Open / found:** the join page shows "Join the postponement" twice (header h1 and content h1; pre-existing, now more visible since the header title is left-aligned). The Opponent page's schedule refresh still runs in Confirmed; it never changes Votable, so it was left alone. The `confirmed_date_creation_closed` wording and the German Reopen label (15 → fix pass) are not addressed.
- **UX review (ux-reviewer, browser, 390/1280, en/de)** — fixed: the disabled Confirm kept a grey fill, so it is now transparent with a border. The header logo and title sat at x=0 on phones once the title was left-aligned; `.site-header__inner` now has the content's inline padding (all baselines regenerated and checked). The Opponent roster's Remove buttons were filled; they are now text buttons. "Your votes have been saved" now reads "Votes saved" / "Stimmen gespeichert", because without its icon it read as part of the hint. False positives: the date hints show only on an empty field (the fields are prefilled), and Slop Cop's `faq_accordion` flags the required native disclosures.
- **Open for the user (from the UX review):**
  1. The Opponent page in Confirmed does not say which date was confirmed; the only note sits in the now-closed "How it works", and Refresh/Sort still show. Mirror the Organizer page (confirmed date on top, other dates in a closed disclosure)?
  2. At 1280 the header title starts beside the logo (x≈219) while the content starts at x=48: two left edges. Should the title go under the logo at all widths?
  3. The start page's single button is still centred under a left-aligned title.
  4. The Opponent page is not held to the 46rem column at 1280 (pre-existing).
