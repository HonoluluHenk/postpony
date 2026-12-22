# Design

## Context

See proposal.md for the motivation. What shapes the approach:

- `DateChips` (`src/routes/edit/id/proposed-dates-section.tsx`) renders one `ClashChip` per Clash; `OpponentDateChips` (`src/routes/opponent/opponent.tsx`) does the same for the own side, whose data `buildOpponentViewData` filters first. The at-limit Venue Occupancy chip is a `<details>`.
- `VenueChip` (`src/routes/partials/venues.tsx`) serves the vote page as a chip and the Organizer's rows as plain text. On the vote page it sits inside the week's `<h3>` or inside a date's `<legend>`.
- `StatusChip` is a `<p id="status-chip">` in three places: `HeadMeta` (Organizer, join, confirmed opponent head) and the opponent page's Status block.
- `DateClashes` is `{ home: Clash[]; away: Clash[] }`. `mergeOwnSideClashes` fills the side it did not fetch with `[]`, which reads as "checked and clear".
- `weekVenue` (`src/routes/join/vote.tsx`) drops the count when the dates of a week disagree, and `showsWeekChip` then hides the Venue as well.
- `schedule-check-times` lands first. It adds a `checkedAt` argument to the functions in `clashes.ts` and leaves the chips alone.

**Prototype (2026-12-22).** A throwaway page with the app's own CSS showed all chips before and after, with four variants of the Clash chip: A "Clash: Thun" / "Clash: both teams", B "1 clash" / "3 clashes", C "Clash: Thun 7:00 PM +2", D "Thun: clash · Ostermundigen: free". The user chose **B**. In Chromium at 390 px, every popup of all four variants opened inside the page in English and German.

## Goals / Non-Goals

**Goals:**

- One chip component. Whoever renders a chip has to supply its details, so a dead chip cannot be written.
- One schedule chip component for both captain pages.
- "Not checked" is a fact in the type, not an empty list.

**Non-Goals:**

- Script for the popup. The browser does open, close, Escape, outside click and focus.
- A general popover system for tooltips, dialogs or disclosures.

## Decisions

### D1. The popup is a native popover

`<button type="button" popovertarget="…">` with a sibling `<div popover>`. It gives light dismiss, Escape, focus return, one open popup at a time and operation without JavaScript.

- *`<dialog>`*: `ui.js` has to open it, and a modal is too heavy for three lines.
- *`<details>`*: it pushes the row down and does not close on an outside click, so it is not a popup.

### D2. One chip component

`src/routes/partials/chip.tsx`:

```tsx
export function Chip(props: {
  /** Unique on the page and stable across swaps, so HTMX returns focus to the chip. */
  id: string;
  label: string;
  /** Names the row for assistive tech when the chip repeats per row, e.g. the date. */
  rowLabel?: string | undefined;
  tone?: 'neutral' | 'clean' | 'error';
  title: string;
  children: Child; // the details
}): JSX.Element
```

It renders the button (label, visually hidden `rowLabel`, an `aria-hidden` `expand_more` icon) and the popover (`id` + `-details`, title line, children). `type="button"` keeps a chip inside the vote form from submitting it. Ids: `schedule-<dateId>`, `occupancy-<dateId>`, `venue-<dateId>`, `venue-week-<weekKey>`, `status-chip`.

The chevron is not decoration: it says "opens", which the text does not. The at-limit chip and the vote dots already use it. Neutral chips take `--outline`, the control border, instead of the hairline.

### D3. A side of the clash data may be absent

```ts
export interface DateClashes {
  /** Absent: this team's schedule was never checked for the date. */
  home?: Clash[];
  away?: Clash[];
}
```

`computeClashes` still sets both. `mergeOwnSideClashes` sets the fetched side and copies the other only when it exists. `ClashSchema`'s two sides become `v.exactOptional`. A new pure function next to `isDateClashing` is the single reading of this data:

```ts
export type ScheduleResult =
  | { state: 'clash'; count: number }
  | { state: 'clear' }
  | { state: 'not-checked' };
export function scheduleResult(clashes: DateClashes | undefined): ScheduleResult
```

Any Clash gives `clash`; both sides present and empty give `clear`; everything else is `not-checked`. `isDateClashing` becomes `scheduleResult(…).state === 'clash'`. Clashes are counted per team: a Match listed in both teams' schedules counts twice, and the popup shows it under both, so number and lines agree.

- *Derive it from the Check Times instead*: they are per Postponement. A date added after a failed check would look checked.
- *No schema version step*: every stored row already fits the wider type. A false `[]` stored by an earlier re-check cannot be recognised and stays until the next Organizer check.

### D4. One schedule chip for both captains

`src/routes/partials/schedule-chip.tsx` takes the date id and label, `clashes`, both team names (`teamName()` in `postponement.ts`, which falls back to "Home team") and `refreshFills: readonly Team[]`: the teams whose missing result the page's own refresh button would deliver.

| Page | `refreshFills` |
|---|---|
| Organizer, button shown | `['home', 'away']` |
| Opponent, button shown | `[opponentTeam(session)]` |
| Button not shown (Confirmed, no team identities) | `[]` |

The next step appears when a missing team is in the list. `buildOpponentViewData` passes `clashes` through instead of `ownClashes`; the row's `clash-row` class and group label follow `scheduleResult`.

### D5. Venue Occupancy popup

The match list and `venueMatchLine` move from the `<details>` into the chip's popup, followed by the limit. For "not checked", the next step needs to know whether a check can deliver a count at all. `fetchHomeClubMeetings` decides that today by club id and season window; the test becomes the exported pure function `canCheckVenueOccupancy(session)` in `clash-check.ts`, used by both.

### D6. Vote page: Venue beside the heading and the options

- The week chip becomes a sibling of the `<h3>` in a `div.week-head` row; `RailGroupHeading` keeps its `trailing` prop and renders it outside the heading. The date chip becomes the first element after the `<legend>`. Inside either one, the popup's text would become part of the heading or the group's name.
- The Matches differ per date, so one week chip cannot list them. `weekVenue` returns a Venue only when all dates share it and none has other home Matches; otherwise every date names its own. This also fixes the dropped count.
- The address lines come from the stored Venue, skipping empty fields. `VenueChip` with `plain` (Organizer's rows) stays as it is.

### D7. Status steps

`StatusChip` takes a `role: 'organizer' | 'opponent' | 'player'`; the Organizer page also passes `planningWindowEnded`. The steps are a table with `satisfies Record<Role, Record<PostponementStatus, readonly TranslationKeys[]>>`, so a new Status is a compile error. An empty list renders the text as `<span id="status-chip">`. Organizer in Draft with an ended Planning Window resolves to the empty list. The Player's Confirmed list is empty: the join head shows no Status then.

`HeadMeta` gets the role from its three callers. The Status chip lives in the elements that are already swapped out of band, so no new target is needed.

### D8. Styling

One `.chip` rule set in `schedule.css` for `button.chip`, moved out of `.date-chips` so the head, the week row and the vote cards share it: 32 px minimum height, 8 px radius, 8 px gap between chips. The popup is placed with CSS anchor positioning: `position-area: block-end span-inline-end`, `position-try-fallbacks: flip-inline, flip-block, flip-block flip-inline`, `max-inline-size: min(20rem, 100vw - 2rem)`. A browser without anchor positioning shows the popover centred on the screen, which still works. The `.occupancy-matches` rules go.

### D9. Test seams

| Seam | Covers |
|---|---|
| `clashes.spec.ts` (pure) | `scheduleResult` for every combination of absent, empty and filled sides; `mergeOwnSideClashes` leaves the other side absent |
| `session-store.spec.ts` | a date with one absent side round-trips |
| `clash-check.spec.ts` | `canCheckVenueOccupancy` |
| View specs per page | chip text, popup content, `popovertarget` pointing at an existing id, unique ids, the plain-text cases |
| `target-size.spec.js` (browser project) | chip size; popup inside a 360 px viewport for a chip at either edge |
| e2e | keyboard and outside click once on the Organizer page; the opponent page's chip; a Venue chip that opens without saving a Vote |

No new seam is needed.

### UI text

Every text is new or changed. "Now" keys that disappear: `clash_line_home`, `clash_line_away`, `venue_occupancy_line`, `venue_occupancy_line_one`.

| Key | en | de | Page and state |
|---|---|---|---|
| `clash_count_one` | `1 clash` | `1 Überschneidung` | Both captain pages, chip, one Clash |
| `clash_count` | `<%= it.count %> clashes` | `<%= it.count %> Überschneidungen` | Same, several |
| `clash_check_clean` (unchanged) | `No other games` | `Keine anderen Spiele` | Same, both teams clear |
| `clash_check_not_checked` | `Schedule not checked` | `Spielplan nicht geprüft` | Same, a result is missing and no Clash is known |
| `clash_details_title` | `Other games around this time` | `Andere Spiele um diese Zeit` | Schedule popup, title |
| `clash_team_clean` | `No other game` | `Kein anderes Spiel` | Schedule popup, under a clear team |
| `clash_team_not_checked` | `Not checked` | `Nicht geprüft` | Schedule popup, under an unchecked team |
| `check_no_result` | `No result for this date yet.` | `Noch kein Ergebnis für diesen Termin.` | "Not checked" popups |
| `check_next_step` | `Next: choose 'Refresh schedule check'.` | `Nächster Schritt: Wähle «Spielplanprüfung aktualisieren».` | "Not checked" popups, when the button helps |
| `venue_limit_reached_one` | `Venue limit reached: 1 match` | `Hallenlimit erreicht: 1 Spiel` | Organizer, chip at the limit |
| `venue_limit_reached` | `Venue limit reached: <%= it.count %> matches` | `Hallenlimit erreicht: <%= it.count %> Spiele` | Same, several |
| `venue_occupancy_not_checked` | `Venue occupancy not checked` | `Hallenbelegung nicht geprüft` | Organizer, chip |
| `venue_occupancy_title` | `Venue occupancy` | `Hallenbelegung` | Popup title of that chip |
| `venue_occupancy_matches_title` | `Other home matches at this venue` | `Andere Heimspiele in dieser Halle` | At-limit popup title; heading above the Matches in the vote page's Venue popup |
| `venue_occupancy_your_limit` | `Your limit: <%= it.limit %>` | `Dein Limit: <%= it.limit %>` | At-limit popup, last line |
| `venue_occupancy_refresh_failed` | unchanged | `Hallenbelegung konnte nicht aktualisiert werden — der vorherige Stand wird angezeigt.` | Organizer, alert from `schedule-check-times`; German follows the chip's word |
| `venue_unknown` | `Venue <%= it.number %>` | `Halle <%= it.number %>` | Vote page, Venue not known |
| `status_steps_title` | `Next steps` | `Nächste Schritte` | Status popup, title |
| `status_steps_organizer_draft` | `Propose dates.` | `Schlag Termine vor.` | Organizer, Draft |
| `status_steps_organizer_voting_1` | `Share both links.` | `Teile beide Links.` | Organizer, Voting |
| `status_steps_organizer_voting_2` | `Wait until the opponent captain accepts a date.` | `Warte, bis der Gegner-Kapitän einen Termin annimmt.` | Organizer, Voting |
| `status_steps_organizer_voting_3` | `Confirm an accepted date.` | `Bestätige einen angenommenen Termin.` | Organizer, Voting |
| `status_steps_export` | `Export the date to your calendar.` | `Exportiere den Termin in deinen Kalender.` | Organizer and opponent page, Confirmed |
| `status_steps_organizer_confirmed_reopen` | `To change it, reopen the postponement.` | `Willst du ihn ändern, öffne die Verschiebung wieder.` | Organizer, Confirmed |
| `status_steps_wait_for_dates` | `Wait until the organizer proposes dates.` | `Warte, bis der Organisator Termine vorschlägt.` | Opponent page and join page, Draft |
| `status_steps_opponent_voting_1` | `Switch off 'Votable' for dates that don't work.` | `Schalte «Abstimmbar» bei unpassenden Terminen aus.` | Opponent page, Voting |
| `status_steps_opponent_voting_2` | `Share your team's invitation link.` | `Teile den Einladungslink deines Teams.` | Opponent page, Voting |
| `status_steps_opponent_voting_3` | `Accept the dates your team can play.` | `Nimm die Termine an, die dein Team spielen kann.` | Opponent page, Voting |
| `status_steps_player_voting_1` | `Vote on each date.` | `Stimm bei jedem Termin ab.` | Join page, Voting |
| `status_steps_player_voting_2` | `The organizer then confirms one date.` | `Danach bestätigt der Organisator einen Termin.` | Join page, Voting |

"Hallenlimit" and "Hallenbelegung" follow the generator's existing "Hallenbelegungslimit" and the label "Halle". "Austragungsort" disappears from the UI.

### Decisions without an ADR

The two reversals of recorded decisions are dated notes in ADR-0026 and ADR-0030. Everything else here is easy to reverse: the popover, the component split, the count as the chip's text, the absent side in the stored clash data.

### Assumptions

- The user saw and approved the prototype's texts. Not shown there, and decided here: the Draft steps of the Opponent Captain and the Player, the opponent page's Confirmed step, "Venue 1" for an unknown Venue, and the missing next step where a re-check cannot help.
- The prototype showed a busy week's Venue at the week heading, in a week with one date. D6 puts it on the date, because the popup names that date's Matches.
- A popup is not reopened after a partial update: its data may have changed.

## Risks / Trade-offs

- [Time and opponent of a Clash now need a click] → accepted (user decision); the count and the red chip stay visible.
- [An older release cannot read a date with an absent side: its schema requires both, so the whole Postponement fails to load] → only Postponements touched by an Opponent Captain's first check after the deploy. Roll forward instead of back; an Organizer check on the new release fills both sides.
- [Anchor positioning differs between browsers; the prototype ran in Chromium only] → the fallback is a centred popover. Task 1.3 checks Firefox and WebKit by hand.
- [The Status popup repeats part of "How it works"] → accepted (user decision). Both texts change together; the table in D7 and `workflow_*` keys are named in the UX guidelines.
- [Many specs and baselines assert the old texts and markup] → each group updates its own; baselines are regenerated once at the end.

## Migration Plan

1. Start after `schedule-check-times` is archived.
2. Deploy. No schema version step, no DDL, no operator step.
3. Rollback: see the risk above; prefer a fix forward.
