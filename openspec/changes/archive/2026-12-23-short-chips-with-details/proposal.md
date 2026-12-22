# Proposal

## Why

The chips on a Proposed Date carry whole sentences ("Überschneidung im Team-Spielplan (Heim): 19:00 gegen Port"), one per Clash, so a busy date shows four long red boxes on a phone. And only one of them, Venue Occupancy at its limit, tells more when it is clicked. User decision (2026-12-22): every chip text is short and self-describing, and a click on a chip shows the details in a popup.

## What Changes

- **Every chip becomes a button that opens a small popup** with its details. The popup closes on Escape and on a click outside, and it works with touch, keyboard and without JavaScript. What has no details to show is plain text, not a chip.
- **One Clash chip per Proposed Date for both teams**, showing the count: "1 clash", "3 clashes". The popup lists each team with its Matches, time and opponent.
- **"No other matches", "Schedule not checked", "Venue occupancy not checked" and "Venue limit reached: 2 matches"** are the other check chips. Their popups name the teams, the next step where one exists, and the occupying Matches with the limit. A "not checked" with neither a next step nor a team to name is plain text.
- **The Status chip lists the next steps** for the reader's role: Organizer, Opponent Captain or Player.
- **The Venue chip on the vote page** opens to the Venue's address and names the other home Matches around that time. The spec allowed only their number so far; the Matches are public.
- **The opponent page shows both teams' Clashes**, in the same chip as the Organizer page. Its re-check still refreshes the Opponent Captain's own side only.
- **Fix: a team that was never checked no longer counts as clear.** Today an Opponent Captain's re-check stores "no Clash" for the Organizer's unchecked team, and the Organizer can read "No other matches".
- **Fix: the vote page no longer drops the count of a busy Venue** when dates in one week share the Venue but not the count. A week with a busy date names the Venue on each date.
- **"Postponed" in the match-finding wizard becomes plain text.** It has no details and no next step.
- **English UI text says "match", never "game"**: the all-clear chip becomes "No other matches" (GLOSSARY.md, Match).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `clash-check`: one schedule chip for both teams with a count; a team without a result counts as not checked; new chip texts; the occupying Matches move from a disclosure to a popup.
- `opponent-page`: both teams' Clashes instead of the own team's only; "Schedule not checked" is shown there too.
- `join-page`: the Venue chip opens the address and the Matches; a week with a busy date names the Venue per date.
- `ui-conventions`: how a chip's details open and close; the Status chip's next steps; the Venue Occupancy example leaves the disclosure rule; match-ups use the reader's language.
- `ical-export`: the German event title says "gegen".

The Postponed label in `match-creation` and the Status text in `organizer-page` keep their requirements: both specify the text, which does not change.

## Non-goals

- **No Check Time in a popup.** `schedule-check-times` keeps it in the refresh tooltip and nowhere else.
- **No reason for "not checked".** The app does not store one.
- **No "not checked" on the vote page**, and no Clash chips there.
- **No change to what a check fetches**, to the Clash window, to auto-deselect or to the Venue Occupancy Limit.
- **No repair of stored data.** A Postponement that already stores a false "no Clash" keeps it until the next Organizer check; the stored data cannot tell the two apart.
- **No popups for the vote dots, tooltips or disclosures.** They keep their form.

## Impact

**Order:** this change starts after `schedule-check-times` is archived. Both edit the same chip code, the same functions in `src/lib/clashes.ts` and the same requirements; the deltas here are written against the specs as that change leaves them. It is independent of `normalized-postponement-storage`, which stores the clash data of a date as one JSON value.

**ADRs** (both notes are already on `main`)

- **ADR-0026** is **contradicted in part**: it kept each side's Clashes from the other captain. A dated note records the change. Its own-side re-check stands.
- **ADR-0030** is amended by a dated note: short chips with popups, one chip for both teams. Its rule on which chips appear stands.
- **ADR-0023**, **ADR-0029** and **ADR-0035** are untouched.

**Code**

- `src/lib/clashes.ts`, `src/lib/session-store.ts`: a side of a date's clash data may be absent.
- `src/lib/clash-check.ts`: a pure test whether a re-check can deliver Venue Occupancy.
- `src/routes/partials/`: a new chip component; `venues.tsx`, `sort-control.tsx`, `match-head.tsx`.
- `src/routes/edit/id/`: `proposed-dates-section.tsx`, `status-chip.tsx`, `render-edit-partials.tsx`.
- `src/routes/opponent/`: `opponent.tsx`, `render-opponent.tsx`.
- `src/routes/join/`: `vote.tsx`, `join.tsx`. `src/routes/create/scrape/matches.tsx`.
- `src/public/assets/css/schedule.css`, `src/locales/en.json`, `src/locales/de.json`.

**Tests**: specs of the files above, `target-size.spec.js`, the e2e journeys that read chip texts, and the screenshot baselines that show a chip.

**Docs**: `docs/ux-guidelines.md`, arc42 §1, §5, §6 and §8.

**Dependencies and deploy shape**: none added, unchanged. The popup uses the browser's own popover.
