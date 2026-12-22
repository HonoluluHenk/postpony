# Tasks

Start only after the change `schedule-check-times` is archived: both edit the same functions and chips, and these deltas build on its specs.

Specs: `specs/clash-check`, `specs/opponent-page`, `specs/join-page`, `specs/ui-conventions`. Design decisions are cited as D1–D9. Every new text is in the design's UI text table.

## 1. The chip component, first used for Venue Occupancy

Blocked by: none

- [x] 1.1 `src/routes/partials/chip.tsx`: the `Chip` component (D1, D2). — verify: unit, `npx vitest run src/routes/partials/chip.spec.tsx` covers the button type, the popover target pointing at the popup's id, the hidden row label in the name, the icon hidden from assistive tech, and each tone.
- [x] 1.2 `src/public/assets/css/schedule.css`: the shared chip and popup rules (D8); remove `.occupancy-matches`. — verify: browser level because the evidence is layout, `npx vitest run src/public/assets/js/target-size.spec.js` covers a chip of at least 24 px and a popup inside a 360 px viewport for a chip at the left and at the right edge.
- [x] 1.3 Look at an open popup in Firefox and WebKit (Playwright's builds) at 390 px. — verify: a screenshot per browser shows the popup fully on screen; the result is noted under this task.
  - Result (2026-12-22): Playwright's Firefox 155.0 and WebKit 26.6, like Chromium 153, support anchor positioning and place the popup under the chip, fully on screen, at 390 px in English and German. Escape (focus back on the chip), a second click, an outside click and opening without JavaScript work in all three. Chips at the left edge, in mid-row, at the right edge and at the bottom of a 360 px screen stay on screen too. With the anchor rules taken out, the popup is centred on the screen in all three.
- [x] 1.4 `canCheckVenueOccupancy` in `src/lib/clash-check.ts` (D5). — verify: unit, `npx vitest run src/lib/clash-check.spec.ts` covers a known club, the default club, a championship without a season window, and no team identity.
- [x] 1.5 Organizer page: both Venue Occupancy chips use `Chip`, with the new texts and popups (D5). — verify: unit, `npx vitest run src/routes/edit/id/proposed-dates-section.spec.tsx src/locales` covers the scenarios of "Venue Occupancy is shown only as an exception", "The Venue Occupancy chip lists the occupying Matches" and the Venue Occupancy cases of ""Not checked" names the next step only where it helps". Includes the German refresh tooltip and alert, and "match" for "game" in the English texts.
- [x] 1.6 e2e, browser level because the evidence is keyboard and pointer behaviour: adapt the at-limit test in `e2e-tests/clash-checks.e2e.ts` and `occupancyMatches` in `e2e-tests/pages/EditPage.ts`; it opens the chip with Enter, reads the Match, closes it with Escape with focus on the chip, and closes it with an outside click; one `toBeAccessible()` scan with the popup open. — verify: green in the final `npm run verify` (5.3).
- [x] 1.7 `docs/ux-guidelines.md`: chips are buttons with details, everything else is text; the disclosure rule, the Date row pattern, checklist item 9, "Show exceptions, not the normal state", "Secondary actions use the bordered button" (chips are the exception) and "no icons beside text" (the chevron is an accepted exception) follow. — verify: no sentence of the guidelines contradicts `specs/ui-conventions`.

## 2. One schedule chip for both teams

Blocked by: 1

- [x] 2.1 `src/lib/clashes.ts` and `src/lib/session-store.ts`: a side may be absent, `scheduleResult`, `isDateClashing` on top of it, `mergeOwnSideClashes` without the invented side (D3). — verify: unit, `npx vitest run src/lib/clashes.spec.ts src/lib/session-store.spec.ts` covers every combination of absent, empty and filled sides, a first single-team merge, and the round-trip of a date with one side.
- [x] 2.2 `src/routes/partials/schedule-chip.tsx` (D4) replaces `ClashChip` and `ClashCheckCleanChip` on the Organizer page; remove `clash_line_home` and `clash_line_away`. — verify: unit, `npx vitest run src/routes/partials/schedule-chip.spec.tsx src/routes/edit/id/proposed-dates-section.spec.tsx src/locales` covers the scenarios of "The team schedule result is one chip" and "The schedule chip's popup names both teams".
- [x] 2.3 Opponent page: `buildOpponentViewData` passes both sides, the row uses the same chip and `refreshFills` holds the own side only (D4). — verify: unit, `npx vitest run src/routes/opponent` covers the scenarios of "Opponent sees both teams' Clashes", "A single-team re-check leaves the other team not checked" and "Opponent Captain, only the other team missing".
- [x] 2.4 e2e: adapt the chip expectations in `clash-checks`, `opponent-captain`, `organizer-date-row` and `responsive` and the page objects; the test that asserted hidden Organizer-side Clashes now asserts that both teams are shown. No new scan: the open popup is scanned in 1.6. — verify: green in the final `npm run verify` (5.3).
- [x] 2.5 arc42 §1 (Opponent Captain's view), §5 (chips of both captain pages) and §6 (opponent flow: both teams' Clashes shown, one side refreshed, the other left absent). — verify: `grep -n "never reach the template" docs/arc42` finds nothing.

## 3. Venue chip on the vote page

Blocked by: 1

- [x] 3.1 `src/routes/partials/venues.tsx`: the chip form of `VenueChip` uses `Chip` with the address and the date's Matches; plain "Venue 1" when there is nothing to open; an unknown busy Venue lists its Matches; the Organizer's plain form says "Venue 1" too. Move `venueMatchLine` to where both pages can import it. — verify: unit, `npx vitest run src/routes/join/vote-view.spec.tsx` covers the scenarios of "The Venue chip opens the address and the other Matches", including empty address fields.
- [x] 3.2 `src/routes/join/vote.tsx` and `src/routes/partials/sort-control.tsx`: the chip sits beside the `<h3>` and after the `<legend>`; a week with a busy date names the Venue per date (D6). — verify: unit, `vote-view.spec.tsx` covers the scenarios of "Venue on the vote view", with heading and legend free of the Venue.
- [x] 3.3 e2e, browser level because the evidence is that a click inside the form saves nothing: one test in `e2e-tests/join-voting.e2e.ts` opens a date's Venue chip, reads the address, closes it and finds no Vote saved; one `toBeAccessible()` scan with the popup open. — verify: green in the final `npm run verify` (5.3).
- [x] 3.4 arc42 §5: the vote page's Venue chip. — verify: the section says when the Venue is named per week and when per date.

## 4. Status steps and the wizard label

Blocked by: 1

- [x] 4.1 `src/routes/edit/id/status-chip.tsx`: role, step table, plain text without steps (D7); `HeadMeta` and its callers pass the role. — verify: unit, `npx vitest run src/routes/edit/id/status-chip.spec.tsx` covers every role and Status, the ended Planning Window for each role, the join page's name step and a vote step without visible dates; `npx vitest run src/routes/edit src/routes/opponent src/routes/join` is green.
- [x] 4.2 Status change without a reload: the swapped head and Status block carry the new steps. — verify: unit, `edit-handlers.spec.ts` (confirm and reopen) and `opponent-handlers.spec.ts` read the new steps in the partial, with one `id="status-chip"` per response.
- [x] 4.3 `src/routes/create/scrape/matches.tsx`: "Postponed" as plain text in primary ink, weight 500, with today's gap; remove `.match-picker .chip` from `style.css`. — verify: unit, `npx vitest run src/routes/create/scrape/matches.spec.ts`.
- [x] 4.4 `docs/ux-guidelines.md` (Head pattern: the Status chip lists next steps; its texts and "How it works" change together) and arc42 §5 and §8. — verify: both name the three roles.

## 5. Integration

Blocked by: 1, 2, 3, 4

- [x] 5.1 No leftover: every chip goes through `Chip`. — verify: `grep -rnE 'class="chip|chip chip--' src --include='*.tsx'` finds only `src/routes/partials/chip.tsx` and specs; `grep -n Austragungsort src/locales/de.json` finds nothing. The first grep also lists the helper classes `chip-text` and `chip-details-*`, which are no chips.
- [x] 5.2 Regenerate the screenshot baselines with `npm run e2e-baseline` and look at each changed image. — verify: the differences are chips and the "Postponed" label only.
- [x] 5.3 Run the full gate on the integration branch. — verify: `npm run verify` (lint → test → build → e2e) is green and coverage is at or above 95% for every metric.
- [x] 5.4 `ux-reviewer` agent on the Organizer, opponent, vote and wizard pages at 390 px and 1280 px, in German and English. — verify: every finding is fixed or answered in the report.

## 6. Follow-up decisions of 2026-12-23

Blocked by: 5

- [x] 6.1 The Organizer's Status popup starts with "Show a date." while every date is hidden, and the head follows Hide and Show. — verify: unit `status-chip.spec.tsx`, `edit-handlers.spec.ts`; e2e `organizer-date-row.e2e.ts`.
- [x] 6.2 Page heads and the join tab title say "gegen" in German. — verify: `join-utils.spec.ts`, and the German match-up in `vote-view.spec.tsx`.
- [x] 6.3 The calendar event and the name of a new Postponement say "gegen" in German. — verify: `ical.spec.ts`, `postponement.spec.ts`.
- [x] 6.4 The full gate is green again. — verify: `npm run verify`.

## Workflow follow-up

- The `ux-plan-review` lifecycle action ran on 2026-12-22; its 19 findings are folded into these artifacts.
- Implement by `.agents/skills/implement/SKILL.md`: one subagent per task group, a commit after each task. Groups 2, 3 and 4 can run in parallel.
- On archive: bump the "last verified against commit" line in `docs/arc42/README.md`, and add the ADR-0026 note to the references in `openspec/specs/opponent-page/spec.md`.
