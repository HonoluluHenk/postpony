# 04: Single-column Organizer page

**What to build:** The Organizer's page becomes one column, designed for a phone first and centred at about 46rem on wider screens. This ticket moves the existing blocks into that column and reshapes the page head; it does not yet hide or redesign blocks per status. It is the prefactor for tickets 05 to 11.

**Blocked by:** 02.

**Status:** done

- [x] The sidebar and two-column grid are gone; all existing blocks render in one column at 390 px and at 1280 px.
- [x] The page title is the match-up; the original match date and the status sit on the line beneath it, without a separator-dot headline.
- [x] The bookmark reminder is one line under the title with the copy-link button, without a box, a heading or an exclamation mark, and is shown in every status.
- [x] Page sections are separated by headings and space; cards remain only around repeated items such as Proposed Dates.
- [x] Exactly one `h1` and no skipped heading level in Draft, Voting and Confirmed.
- [x] No horizontal overflow at 390 px with twenty Proposed Dates.
- [x] HTMX updates still re-render the edit content correctly; everything a partial renders also exists in the initial render.
- [x] E2E covers the three statuses at 390×844 and 1280 px by role and name, with one screenshot baseline per status and width and the axe matcher per status.
- [x] The arc42 section describing the edit page is updated.

## Comments

Structure for tickets 05–11:

- **Where the h1 lives:** in the content, not the site header. `EditPage` passes `HEADING_IN_CONTENT` (`src/routes/layouts/main.tsx`) to `pageLayout`, so the layout renders no header `h1`. `EditHead` (`header#edit-head` in `edit.tsx`) holds the `h1` (match-up) and `.edit-head-meta` (original date, `StatusChip`, reopen count).
- **Reaching it from partials:** the head sits outside `#edit-grid`. `renderEditGridPartial` re-sends it out of band (`<EditHead isOob/>`) together with "How it works" whenever `statusChanged` is set (renamed from `renderWorkflowInstructions`; `runEditCommand` sets it when the status differs). Ticket 10's "confirmed date as h1" only changes `EditHead`; confirm/reopen already re-ship it. The original-date display moved into `buildEditPartialsData` (`originalMatchDateTimeDisplay`), so partials and the no-JS full render have it.
- **Page order:** `.edit-redesign` (46rem column) → `EditHead` → bookmark line (initial render only; partials have no page URL to bookmark) → status announcement → "How it works" → `#edit-grid` (one-column grid, also the `container-type` for the generator's container query): Reopen form (Confirmed), Organizer actions row (until 07), sharing links (`section.edit-section` + h2 "Sharing links", reusing `sharing_links`), Proposed Dates rail (h2), generator `details.edit-section`, players `details.edit-section`, Organizer actions dialog.
- **Headings:** Home/Away team in `TeamSection` are now h3 (Draft would otherwise jump h2 → h4). Players and generator stay `<details>` with plain-text summaries (ticket 09 owns the Players disclosure).
- **Focus:** after an `#edit-grid` swap with nothing to restore, `initFocusManagement` now lands on `#proposed-dates-management h2`, not the first heading (which is "Sharing links" now).
- **Boost:** the sharing links carry `hx-boost="false"`. A boosted swap only replaces `<main>`, so the opponent page's header h1 never arrived (no h1 at all after clicking the opponent captain link). Re the ticket-03 finding: putting a page's h1 in `<main>` fixes the stale h1 for boosted navigation *to* that page, but it does not fix it in general (the previous page's header h1 stays) or the nested `main#main-content`. Edit is always reached by a full load (`HX-Redirect` from the wizard), so nothing more is needed here.

Other:

- Locale: `bookmark_edit_hint` is now the one-line copy from the UX-guidelines table; `bookmark_edit_title`, `copy_edit_url_label` and `invite_link_label` deleted from both files. The bookmark line lost `role="status"` (static text, not an announcement). `sharing_links` is now used by the h2, so 07 keeps it when deleting the dialog.
- CSS: sidebar grid, sticky sidebar, `.bookmark-toast`, `.redesign-headline-date`, `--sidebar-width` removed; `--edit-max-width` is 46rem. "How it works" loses its card only inside `.edit-redesign` (the opponent page shares the component). The Organizer actions row lost its card. Generator From/To fields widened from 9rem to 11rem: in the wider column they no longer stack and truncated the date. The language select gets `margin-inline-start: auto` so it stays at the end of the header without an h1.
- `initRedesignDisclosures` kept (still collapses generator/players on phones; 07 removes it with the dialog).
- E2E: new `organizer-page.e2e.ts` (Draft/Voting/Confirmed at 390×844 and 1280, by role/name, axe, six baselines `organizer-{status}-{phone,desktop}`); it replaces `organizer-edit-heading-separation.e2e.ts`. The twenty-date no-overflow check went into the existing 20-date test in `organizer-workflow-guidance.e2e.ts`. The duplicated desktop baselines `edit-empty`, `edit-with-dates`, `edit-confirmed` were dropped; `edit-with-votes` was regenerated.
- Left for later tickets (visible in the baselines): generator rows are tall with big gaps in the wide column (06); vote tally disclosures are still cards (09); "How it works" opens on desktop by default (11).
- ux-reviewer, fixed: Generator and Players summaries now hold an `h2` (the vote-summary pattern), so Home/Away `h3` file under "Players"; "How it works" summary matches the section labels; new heading rules use weight 500 (also the "Proposed dates" h2); buttons in the column lose BeerCSS's side margin so every block starts on the left edge.
- ux-reviewer, left open: the head date format ("Th, Jan 14, 2027, 12:00 AM") differs from the row format ("Th March 5 8:00 PM"); align in 08 when the row format is settled. Phone header: the language select sits slightly below the logo's centre. Open questions for the user: should the status stay a bordered chip ("Status: Voting") or become plain text, and may the bookmark line use a text copy button instead of the 40 px icon button?
- The vote tally disclosures and the generator grid are known leftovers (09, 06); the generator grid at 1280 px looks broken since it left the 300 px sidebar, so 06 should land before a release.
