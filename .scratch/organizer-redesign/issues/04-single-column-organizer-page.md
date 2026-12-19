# 04: Single-column Organizer page

**What to build:** The Organizer's page becomes one column, designed for a phone first and centred at about 46rem on wider screens. This ticket moves the existing blocks into that column and reshapes the page head; it does not yet hide or redesign blocks per status. It is the prefactor for tickets 05 to 11.

**Blocked by:** 02.

**Status:** ready-for-agent

- [ ] The sidebar and two-column grid are gone; all existing blocks render in one column at 390 px and at 1280 px.
- [ ] The page title is the match-up; the original match date and the status sit on the line beneath it, without a separator-dot headline.
- [ ] The bookmark reminder is one line under the title with the copy-link button, without a box, a heading or an exclamation mark, and is shown in every status.
- [ ] Page sections are separated by headings and space; cards remain only around repeated items such as Proposed Dates.
- [ ] Exactly one `h1` and no skipped heading level in Draft, Voting and Confirmed.
- [ ] No horizontal overflow at 390 px with twenty Proposed Dates.
- [ ] HTMX updates still re-render the edit content correctly; everything a partial renders also exists in the initial render.
- [ ] E2E covers the three statuses at 390×844 and 1280 px by role and name, with one screenshot baseline per status and width and the axe matcher per status.
- [ ] The arc42 section describing the edit page is updated.
