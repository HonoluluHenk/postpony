# Organizer Redesign

**Status:** ready-for-agent

## Problem Statement

The Organizer's page is confusing. It shows every block in every status: a bookmark box, workflow instructions, the status, sharing links, both player lists and the Proposed Dates Generator. The order does not follow the work. The generator, which is the first thing a new Postponement needs, is the last block of a sidebar. Sharing links and player lists appear before there is a date anyone could vote on.

The page compensates with text: a five-step "How it works" list, helper paragraphs, a reason repeated under every Proposed Date, and an "Organizer actions" dialog that only jumps to other parts of the same page. Up to seven buttons have the same weight, so nothing says what to do next.

The app also looks like a framework default and, in places, machine-made: tinted surfaces, pill-shaped controls everywhere, every block in a card, two different field styles, Title Case, an exclamation mark, and German text that mixes "Sie" and "du".

## Solution

The Organizer's page keeps its one bookmarked URL and shows what the current status needs.

- **Draft:** the page is for proposing dates. The generator leads and a single date is the secondary option.
- **Voting:** the page is for checking votes and confirming. Sharing links are a compact row, then come the Proposed Dates with their votes.
- **Confirmed:** the confirmed date is the page heading.

The page is one column, designed for a phone first and centred on wider screens. The layout carries the meaning; text that only explained the layout goes. Each view has one primary action.

The whole app gets one look, the "fixture sheet": neutral cool-grey surfaces, the brand indigo as the only accent, modestly rounded controls, outlined fields, sentence case, and vote dots as the recurring detail. The start page is reduced to one line and one button.

Decisions and rejected alternatives are recorded in ADR-0030.

## User Stories

### Page structure

1. As an Organizer, I want the same bookmarked link to work in every status, so that I never lose access to my Postponement.
2. As an Organizer, I want the page to show only what the current status needs, so that I can see what to do next without reading instructions.
3. As an Organizer on a phone, I want everything in one column in working order, so that I do not hunt through a sidebar stacked below the content.
4. As an Organizer on a desktop, I want the same column centred at a readable width, so that the page looks the same as on my phone.
5. As an Organizer, I want the match-up as the page title with the original match date and the status beneath it, so that I know which Postponement I am looking at.
6. As an Organizer, I want one line reminding me to bookmark the page with a copy-link button, so that I am warned without a box taking up the top of the page.
7. As an Organizer, I want the bookmark reminder in every status, so that I can still copy the link later.
8. As an Organizer, I want exactly one primary action per view, so that the next step is obvious.
9. As a keyboard user, I want focus to stay on or near the control I used after the page updates, so that I do not lose my place.
10. As a screen-reader user, I want one `h1` and a heading order without gaps in every status, so that I can navigate by headings.

### "How it works"

11. As a new Organizer, I want "How it works" open at the top while my Postponement is a Draft, so that I learn the workflow once.
12. As a returning Organizer, I want "How it works" closed from Voting on, so that it does not sit between me and the dates.
13. As an Organizer, I want the page to remember when I open or close "How it works" myself, so that my choice holds across my Postponements in this browser.
14. As an Organizer without JavaScript, I want "How it works" to follow the status default, so that the page still works.

### Draft

15. As an Organizer with a new Postponement, I want the Proposed Dates Generator as the main content, so that I can propose a set of dates in one step.
16. As an Organizer, I want "Add one date" as a secondary option below the generator, so that I can add a single date without the generator.
17. As an Organizer, I want sharing links hidden until a Proposed Date exists, so that I do not share a link to an empty vote.
18. As an Organizer, I want player lists hidden until a Proposed Date exists, so that the Draft page has one job.
19. As an Organizer, I want "Generate" to be the one filled button in Draft, so that it is clear how to proceed.
20. As an Organizer, I want the page to switch to the Voting view as soon as my first date is added, so that I continue without reloading.

### Proposed Dates Generator

21. As an Organizer, I want one row per weekday with the time and the venue limit side by side, so that a limit stays next to the time it applies to.
22. As an Organizer, I want the column headers to name "Time" and the limit once, so that the label is not repeated on seven rows.
23. As an Organizer, I want days without a time to be skipped without a sentence telling me so, so that the form stays short.
24. As a screen-reader user, I want every time and limit control to have an accessible name that includes its weekday, so that I know which row I am in.
25. As an Organizer, I want the From, To and Venue fields above the weekday rows, so that I set the range before the times.
26. As an Organizer, I want generator errors shown at the field they concern, so that I can fix them directly.
27. As an Organizer on a 390 px wide phone, I want the generator to fit without horizontal scrolling, so that I can use it one-handed.

### Voting: sharing and adding

28. As an Organizer, I want my team's Participant join link and the Opponent Captain link as one compact row above the dates, so that I can share them right after proposing.
29. As an Organizer, I want each link named for whom it is for and paired with a copy button, so that I send the right link to the right people.
30. As an Organizer, I want the sharing row in the same place on every visit, so that I can find it again.
31. As an Organizer, I want an "Add dates" button next to the "Proposed dates" heading, so that I can add dates without scrolling past twenty of them.
32. As an Organizer, I want "Add dates" to open the generator and the single-date form inline under the heading, so that new dates appear right below what I filled in.
33. As an Organizer, I want "Add dates" to close again, so that the form does not stay in the way.
34. As a keyboard user, I want focus to move into the opened form, so that I can start typing.
35. As an Organizer, I want "Export calendar" and "Refresh schedule check" as secondary buttons under the heading, so that they are near the top without competing with Confirm.
36. As an Organizer, I want the sort control for date or availability kept, so that I can still order dates by how well they suit my team.

### Voting: each Proposed Date

37. As an Organizer, I want each Proposed Date to show weekday, date and time most prominently, so that I can scan the list.
38. As an Organizer, I want the venue on each date, so that I know where it would be played.
39. As an Organizer, I want one dot per player of my team coloured by vote, with a count, so that I see my team's availability at a glance.
40. As a screen-reader user, I want the dots to have a text alternative with the count of votes, so that I get the same overview.
41. As an Organizer, I want to tap the dots to list my team's players and their votes for that date, so that I see who cannot play where the question arises.
42. As an Organizer, I want each date to say whether the Opponent Captain has accepted it, so that I know which dates can be confirmed.
43. As an Organizer, I want a chip only when something is wrong or unknown (a Clash, Venue Occupancy at its limit, or not checked), so that clear dates stay quiet.
44. As an Organizer, I want "not checked" to keep its chip, so that a missing chip always means checked and clear.
45. As an Organizer, I want "Hide" on a date to take it out of voting and "Show" to bring it back, so that the button says what will happen.
46. As an Organizer, I want a hidden date dimmed and marked "Hidden", so that I can tell its state without reading the button.
47. As an Organizer, I want "Delete" on each date with the existing confirmation, so that I do not remove a date and its votes by accident.
48. As an Organizer, I want Confirm enabled only on dates the Opponent Captain has accepted, so that I cannot confirm too early.
49. As an Organizer, I want the reason Confirm is unavailable stated once above the list, so that it is not repeated under every date.
50. As an Organizer, I want that reason shown only while at least one date cannot be confirmed, so that it disappears when it no longer applies.
51. As an Organizer, I want Confirm to be the only filled button on the Voting page, so that it stands out on the dates where it works.
52. As an Organizer with no dates left after deleting, I want the page to tell me there are no Proposed Dates and offer the add form, so that I am not left with an empty page.

### Voting: votes and players

53. As an Organizer, I want one closed "Votes by player" section below the dates with a date-by-player table per team, so that I can follow one player across all dates.
54. As an Organizer, I want the Opponent's votes by name in that table only, so that the date rows stay short.
55. As an Organizer, I want non-voters and players who have not joined still identifiable in the table, so that I know whom to remind.
56. As an Organizer, I want both teams' player lists in one closed "Players" section at the bottom, so that adding a missing player is possible but out of the way.
57. As an Organizer, I want "Add player" as a secondary button with a visible field label, so that it does not compete with Confirm.

### Confirmed

58. As an Organizer, I want the confirmed date as the page heading, so that the result is the first thing I see.
59. As an Organizer, I want calendar export as the primary action in Confirmed, so that I can put the match in my calendar.
60. As an Organizer, I want "Reopen" as a secondary action, so that I can go back to Voting if the date falls through.
61. As an Organizer, I want the other Proposed Dates in a closed section, so that history is available without cluttering the result.
62. As an Organizer, I want no add-date controls in Confirmed, so that the page matches the rule that dates can only be created in Draft or Voting.
63. As an Organizer who has reopened, I want to see that the Postponement was reopened, so that I understand why a previously confirmed date is listed.

### Look and copy

64. As any user, I want neutral surfaces with indigo used only for actions and selection, so that colour means something.
65. As any user, I want green, amber and red only on votes and exceptions, so that I can trust what a colour signals.
66. As any user, I want controls with a modest radius and one outlined field style, so that buttons, chips and fields are distinguishable.
67. As any user, I want cards only around repeated items such as Proposed Dates, so that page sections are separated by headings and space.
68. As any user, I want sentence case in buttons, headings and labels, so that the text reads like plain language.
69. As a German-speaking user, I want to be addressed with "du" throughout, so that the tone is consistent.
70. As a French- or Italian-speaking user reading the English text, I want short plain wording, so that I understand it as a non-native reader.
71. As any user, I want no exclamation marks and no text that only restates the layout, so that the interface does not shout or pad.
72. As any user, I want every field to keep a visible label and every control an accessible name, so that removing text does not remove meaning.
73. As a keyboard user, I want a visible focus ring on every control, so that I can see where I am.
74. As a user with low vision, I want text and controls to meet WCAG AA contrast on the new surfaces, so that I can read them.

### Start page

75. As a visitor, I want one line that says what PostPony does and one button to find my match, so that I can start without reading a welcome.
76. As a visitor, I want the product name shown once, so that the title does not repeat the logo.

### Other views

77. As an Opponent Captain or Participant, I want my page to keep working and to share the new look, so that the app feels like one product while my view awaits its own redesign.

## Implementation Decisions

- **One route, status-driven rendering.** No new routes, no API or persistence changes. The edit page's render branches on the Postponement status (Draft, Voting, Confirmed). The domain already moves Draft to Voting with the first Proposed Date and blocks date creation in Confirmed; the page follows those rules rather than adding its own.
- **Single column.** The two-column grid and sidebar are removed. The column is capped at about 46rem and centred. No separate desktop layout.
- **HTMX.** Updates keep swapping the edit content as a whole so a status change re-renders the right view. Everything a partial renders must also exist in the initial render. Default swap stays `outerHTML`.
- **Bookmark reminder.** One line under the title with the copy button. It remains part of the initial render only, as today.
- **"How it works".** A native disclosure under the bookmark line. The server renders it open in Draft and closed otherwise. A small client script stores the Organizer's own toggle per browser and applies it on load, following the existing remembered-values pattern of the generator. One key for all Postponements. Without JavaScript the status default applies.
- **Draft view.** Generator first, single-date form second. Sharing links, player lists, vote sections and list actions are not rendered.
- **Generator.** Seven fixed weekday rows remain (ADR-0021). Each row holds the time and the venue limit side by side (ADR-0029), under two column headers. The per-row visible limit label goes; the accessible name including the weekday stays. The "days without a time are skipped" help text is removed. Request shape and server-side mapping are unchanged.
- **Voting view order.** Title, bookmark line, "How it works", sharing row, "Proposed dates" heading with "Add dates", list actions ("Export calendar", "Refresh schedule check"), sort control, the single Confirm reason, the Proposed Dates, "Votes by player", "Players".
- **"Add dates".** A disclosure at the heading that reveals the generator and the single-date form inline. It replaces the "Organizer actions" dialog, which is removed together with its jump links and client script.
- **Sharing row.** The same two links as today (the Organizer team's Participant join link and the Opponent Captain link), each with a copy button. The other team's Participant join link is still not shown. The explanatory note under the links is removed.
- **Proposed Date row.** Weekday, date and time; venue; own-team vote dots with count; Opponent acceptance; exception chips; then Hide/Show, Delete and Confirm. Hide/Show uses the existing votable toggle endpoint; Delete keeps its confirmation dialog.
- **Dots expansion.** A native disclosure on the dots line listing the Organizer team's players with their votes for that date. Own team only.
- **Confirm.** Enabled only for votable dates accepted by the Opponent Captain, as today. The per-row reason paragraph is replaced by one sentence above the list, rendered only while at least one date is not confirmable. Server-side eligibility checks stay.
- **Check chips.** Team-schedule Clash and Venue Occupancy chips render only for exceptions and for "not checked". Clash and Venue Occupancy stay distinct chips when both apply.
- **Votes by player.** One closed disclosure with a date-by-player table per team, replacing the three separate vote sections. Non-voter and not-joined information is kept.
- **Players.** One closed disclosure at the bottom holding both teams and the add-player forms.
- **Confirmed view.** The confirmed date is the `h1`; the match-up moves to the line beneath it. Calendar export is the filled button, Reopen is secondary, other dates and votes are in closed disclosures. No add-date controls.
- **Design tokens.** The neutral ramp, single accent, control and card radii and the outlined field style are set in the design-token layer so the framework is re-themed from one place. Pill shapes and tinted surfaces are overridden there, not per component. Only classes that exist in the framework or the app stylesheets are used.
- **Buttons.** One filled button per view; secondary actions use the framework's bordered variant; row actions are text buttons.
- **Copy.** Sentence case in both locale files. German uses "du" throughout. No exclamation marks. Removed keys are deleted from both locale files; English and German stay aligned. French and Italian keep using the English text (ADR-0016).
- **Start page.** One line stating what the app does and the existing button. The welcome heading, the repeated product title and the "main actions" navigation landmark around a single button are removed.
- **UX guidelines.** The rules are in the UX guidelines document under `docs/`, applied through the UX-guidelines skill and checked by the `ux-reviewer` agent. The CSS skill points to that document and keeps only how the CSS is organised. The done gate (Design Slop Cop) applies to every page touched.
- **Docs.** The arc42 sections for the edit page, the UI concepts and the decisions list are updated; the "last verified" line is bumped on commit.

## Testing Decisions

A good test here checks what the Organizer or a screen reader perceives: roles, accessible names, visible text, focus and order. It does not assert CSS classes or markup structure, and it survives a refactor of the components.

- **Main seam: the rendered Organizer page in Playwright**, using the existing edit page object and session injection, at 390×844 and at 1280 px wide.
  - Draft: generator and single-date form present; sharing links, players and vote sections absent; "How it works" open; one filled button.
  - Voting: sharing row above the dates; "Add dates" opens the forms inline and moves focus into them; Hide becomes Show and marks the date hidden; Delete asks first; Confirm is enabled only on accepted dates; the reason appears once and disappears when every date is confirmable; chips appear only for exceptions and "not checked"; dots expand to the own team's votes; "Votes by player" shows both teams; "How it works" closed.
  - Confirmed: the confirmed date is the `h1`; export is primary; Reopen returns to the Voting view; no add-date controls.
  - Adding the first date in Draft switches the page to the Voting view without a reload.
  - No horizontal overflow at 390 px with twenty Proposed Dates.
  - The axe matcher runs once per status at a stable state.
  - One screenshot baseline per status and width. All existing baselines are regenerated once for the restyle.
- **Component render specs** for the edit page and the Proposed Dates section cover the status branches and row states that e2e does not reach cheaply, to keep every coverage metric at 90% or above.
- **Vitest browser project** covers the one new client behaviour: the remembered "How it works" state (default by status, stored choice wins, survives reload).
- **Start-page Playwright spec** asserts the single line and button, with its baseline updated.
- **One locale unit test** asserts no exclamation marks in either locale file and no "Sie", "Ihr" or "Ihnen" in the German one, with an explicit allowlist if a legitimate case exists.
- Prior art: the existing editing, generator, invitation-link, responsive and semantic-structure Playwright specs; the existing component specs for the edit page; the existing browser-project specs for client scripts.
- E2E tests that covered the "Organizer actions" dialog are removed with it; their intent (reaching add, generator and sharing on a phone with twenty dates) is covered by the new order and the "Add dates" test.

## Out of Scope

- The match-finding wizard. It only inherits the new look. Its UX is tracked in the `match-wizard-ux` feature folder for a separate spec.
- Layout and copy of the Opponent Captain view and the Participant views (join, vote, confirmed). They inherit the look here and are redesigned in a second phase.
- A wide date table for desktop. Deferred; to be raised as a follow-up if long lists prove awkward in the single column.
- New routes, changes to the security model, or showing the other team's Participant join link.
- Changes to domain rules: status transitions, confirm eligibility, Clash and Venue Occupancy behaviour.
- French and Italian translations.
- A dark theme.

## Further Notes

- This spec supersedes parts of the finished `organizer-edit-ux` spec: the "Organizer actions" dialog and its sub-issues (01, 08, 09, 10), the compact workflow guidance (02), the per-row confirm reason from issue 03, and the always-visible "clear" chips from issue 04. The domain rules those issues introduced stay.
- Use the glossary terms precisely in code and docs: **Organizer**, **Opponent Captain**, **Participant**, **Proposed Date**, **Postponement**, **Clash**, **Venue Occupancy**. UI text uses sentence case for them.
- The Organizer may manage either the home or the away team; "my team" in the sharing row is the Organizer's team, not necessarily the home team.
- Background and sources: the research note on design systems and UX, and ADR-0030.
- The layouts were chosen from throwaway prototypes during the design session. The prototypes were deleted; ADR-0030 and this spec carry the outcomes.
- A fix made just before this spec replaced a non-existent framework class with the bordered button variant. Its e2e run and baselines were not verified because the e2e container build failed on a browser download. The baseline regeneration in this spec covers it.
