# Proposal

## Why

PostPony has two date rules, and neither one matches the league rules:

- **Which Matches can be postponed.** The matches step lists every Match, played ones included. A Match is marked "Too late" only 4 weeks after it was played, and it stays selectable. The league allows postponing only a Match that has not been played yet: today or later.
- **Where its new date may fall.** The Planning Window runs from today to 4 weeks after the original Match. The league also forbids moving a Match out of its half-year: a Match from January to June must stay between 1 January and 30 June, and a Match from July to December between 1 July and 31 December.

The scratch note `.scratch/postponement-period-rule/spec.md` raised both rules and asked for better names.

## What Changes

- **New term: Selection Window.** A Match is in the Selection Window when its original date is today or later. Only the day counts, so a Match earlier today still qualifies.
- **BREAKING (UI):** the matches step lists only Matches in the Selection Window. Played Matches are no longer shown. The "Too late" label, its tooltip and the table's Note column go away.
- When no Match of the team is in the Selection Window, the matches step says so in one sentence instead of showing the table.
- The server refuses to create a Postponement for a Match outside the Selection Window. This covers a stale tab or a hand-made request. The refusal message names the reason and creates nothing.
- **The Planning Window is clamped to the original Match's half-year** (1 January–30 June, or 1 July–31 December):
  - Its first day is the later of today and the half-year's start.
  - Its last day is the earlier of original Match + 4 weeks and the half-year's end.
  - A Postponement without an original Match keeps today to today + 4 weeks.
- The generator's From and To defaults, the single-date picker's bounds, and both forms' refusals follow the clamped window. A date outside the window gets a half-year message when the half-year boundary is what decides it.
- The ended-window note names its reason. If the half-year end was the last day, the note says the original Match's half-year ran until that day. Otherwise it keeps the 4-week sentence.
- A Match on the half-year's last day (30.06 or 31.12), seen on that same day, stays listed. Its Postponement opens with the window already ended, and the ended-window note explains why. You decided this case does not need a filter of its own.
- The scratch note's "half a year before the original date" bound does not need a rule of its own. The half-year start always falls on or after that day, so it can never decide anything (design.md, D2).
- The Selection Window and the Planning Window sit behind interfaces (`LeagueRules`), because the rules are expected to differ per league later. Callers ask a resolver for the rules of a Match's championship. Today the resolver returns the one implementation for every league, and that implementation holds the offsets (half-year boundaries, 4-week end) as private constants. Adding a league later means a new implementation and a resolver change, with no caller touched.
- GLOSSARY.md: a new "Selection Window" entry, and an updated "Planning Window" entry with its first day.

## Non-goals

- Rules that actually differ per league, or offsets set by environment variable. This change builds only the interface seam and one implementation: there is one league today.
- Changing the 4-week span itself.
- Touching existing Postponements. A Postponement whose Match is now outside the Selection Window keeps working, and its Planning Window gets the new first day like any other.
- Renaming "Planning Window" in code, specs or UI.
- A Postponement without an original Match: it keeps today as the first day and today + 4 weeks as the last day.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `match-creation`: the matches step lists only Matches in the Selection Window. The "Too late" marking is removed. The server refuses a Match outside the Selection Window. The phone layout loses the "Too late" line.
- `proposed-dates`: the Planning Window is clamped to the original Match's half-year at both ends. The generator's defaults, its range validation, the single-date form's refusals, the date picker and the ended-window note follow the clamped window.

## Impact

- **Code:** `src/lib/proposed-dates-generator.ts` (Planning Window rule moves behind the `LeagueRules` interfaces in a new `src/lib/league-rules.ts`, with one implementation that clamps both ends to the half-year). Also `src/routes/create/scrape/matches-get.tsx`, `matches.tsx` and `match-post.ts` (filter and refusal), and `src/routes/edit/id/proposed-dates-post.ts`, `render-edit-partials.tsx` and `proposed-dates-section.tsx` (both bounds, From/To defaults, picker min/max, ended-window note).
- **Locales:** new keys in `en.json` and `de.json` for the half-year refusals (single date before the start, single date after the end, generator To after the end), the half-year ended-window note, the empty Selection Window and the refused Match pick. `scrape_match_window_ended*` and `scrape_match_note` are removed.
- **Tests:** unit specs for the league-rules module, the generator, and the matches and match-post handlers. E2E: `scraping-flow.e2e.ts` replaces the "Too late" checks with "played Matches are not listed". At the pinned e2e clock (2026-12-20), the default Match (14.01.2027) gets a Planning Window from 01.01.2027 to 11.02.2027, so the generator's From default moves from today to 01.01.2027. Screenshot baselines of the matches step change (no Note column, fewer rows).
- **Docs:** GLOSSARY.md and arc42 (domain rules section, per the `app-arc42-docs` skill).
- **ADRs:** consistent with ADR-0024 (scrape-only creation: the Selection Window filters the scraped list) and ADR-0015/0016 (date inputs: the picker's min comes from the server). No ADR is contradicted. No new ADR is needed: the rules are domain constants, not an architectural choice.
