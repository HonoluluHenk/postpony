# Design

## Context

See proposal.md (Why) for the motivation. The current state of the code:

- The Planning Window rule lives in `src/lib/proposed-dates-generator.ts`: `MAX_FORWARD_WEEKS_FROM_ORIGINAL`, `planningWindowEnd`, `planningWindowEnded` and `isBeforeToday`. Callers: `proposed-dates-post.ts` (single-date schema, generator range, ended guard), `render-edit-partials.tsx` (From/To defaults, `today`, `planningWindowLastDay`), `proposed-dates-section.tsx` (picker `minDate={props.today}`), `edit.tsx`, `workflow-instructions.tsx`, and the matches step (`matches-get.tsx` and `matches.tsx`, for the "Too late" flag).
- The lower bound is "today", written as `isBeforeToday` in two places: the single-date schema and the generator's From check. The upper bound is `planningWindowEnd`, with message keys picked by "has an anchor or not" (`proposed_date_after_planning_window[_no_anchor]`, `proposed_dates_generate_to_invalid[_no_anchor]`). The ended note uses `planning_window_ended`.
- The matches step maps every scraped Match to a `ScrapeMatchRow` with `planningWindowEnded`. The view renders a Note column for it. `match-post.ts` creates a Postponement for any posted Match, without any date check.
- "Today" comes from the `nowPlainDateTimeIso()` seam (Europe/Zurich wall clock, pinned by `APP_FIXED_NOW` in e2e to 2026-12-20).

## Goals / Non-Goals

**Goals:**

- One module owns every league date rule, behind the `LeagueRules` interfaces. Handlers and views ask it questions through those interfaces and never do date arithmetic or read offsets of their own.
- A second league's rules can be added later with a new `LeagueRules` implementation and a resolver change, without touching callers.
- The server applies each rule. The UI (list filter, picker min, From default) only mirrors it.

**Non-Goals:**

- Moving the rule from day precision to minute precision. Every window compares days (`Temporal.PlainDate`), like today.
- Changing `generateProposedDates` itself: it already takes `fromIso` and `toIso` and clamps to today.

## Decisions

### D1: The league rules sit behind interfaces in `src/lib/league-rules.ts`

The rules are expected to differ per league later. So callers depend on interfaces, never on offsets or on the one implementation:

```ts
interface SelectionWindow {
  includes(originalMatchDate: Temporal.PlainDate, today: Temporal.PlainDate): boolean;
}

interface PlanningWindowRule {
  windowFor(originalMatchDateTime: string | undefined, today: Temporal.PlainDate): PlanningWindow;
}

interface LeagueRules {
  readonly selectionWindow: SelectionWindow;
  readonly planningWindow: PlanningWindowRule;
}

interface PlanningWindow {
  readonly first: LowerBound;
  readonly last: UpperBound;
  readonly ended: boolean; // last.day <= today
}

// first = July–December (Vorrunde), second = January–June (Rückrunde)
type SeasonHalf = 'first' | 'second';

type LowerBound =
  | { kind: 'today'; day: Temporal.PlainDate }
  | { kind: 'halfYearStart'; day: Temporal.PlainDate; seasonHalf: SeasonHalf };

type UpperBound =
  | { kind: 'fourWeeks'; day: Temporal.PlainDate }
  | { kind: 'fourWeeksNoAnchor'; day: Temporal.PlainDate }
  | { kind: 'halfYearEnd'; day: Temporal.PlainDate; seasonHalf: SeasonHalf };

function leagueRulesFor(championship: string | undefined): LeagueRules;
```

- **One implementation today**, `halfYearLeagueRules: LeagueRules`. It holds the constants as private module values: `MAX_FORWARD_WEEKS_FROM_ORIGINAL` (moved from the generator), `HALF_YEAR_START_MONTHS = [1, 7] as const`, and a private `halfYearOf(date)` that returns `{ start, end, seasonHalf }`.
  - Selection Window: the original date is on or after today.
  - Planning Window: the first day is the later of today and the half-year start; the last day is the earlier of original + 4 weeks and the half-year end. Without an anchor, the window runs from today to today + 4 weeks.
  - A tie (original + 4 weeks equals the half-year end) reports `fourWeeks`, so the familiar sentence wins.
- **The resolver `leagueRulesFor` is pure and returns that implementation for every championship.** It carries `// ponytail: one league; upgrade to a championship → LeagueRules map when a second league's rules arrive`. Callers pass the championship they already hold:
  - `matches-get.tsx`: the `championship` query parameter.
  - `match-post.ts`: `m.championship`.
  - Edit handlers and `render-edit-partials.tsx`: `session.homeTeamIdentity?.championship`. Both teams play in the same group, so the home identity is enough.
- **The bound kinds are the reason vocabulary that message keys map from.** Callers map `kind` to a key with an exhaustive `switch` (`assertNever` in the default branch). A future league that adds a kind then fails to compile until its messages exist: the type is change-proof.
- **Only the interfaces, the bound types and `leagueRulesFor` are exported.** `planningWindowEnd`, `planningWindowEnded` and `isBeforeToday` go away. Callers read `windowFor(...).last.day`, `.first.day` and `.ended`.
- `proposed-dates-generator.ts` keeps only generation (tuples, dedupe, `MAX_TUPLES`).

*Alternatives:*

- (a) Free functions plus constants: what the first draft had. Rejected: per-league rules would mean touching every caller.
- (b) Inject `LeagueRules` through `App` (`app.leagueRules`). Rejected for now: the choice depends on the Match's championship, not on the request, so a pure resolver is simpler. Handler tests run against the real rules with the pinned clock.
- (c) Put a per-league table in `src/config.ts`. Rejected, as the user decided: constants until a second league exists.

### D2: Drop the "6 months before the original date" bound

The half-year start is always at or after original − 6 months. The proof: for a Match from July to December, original − 6 months falls from January to June of the same year, which is before 1 July. For a Match from January to June, it falls from July to December of the year before, which is before 1 January. So `max(today, halfYearStart, original − 6 months)` always equals `max(today, halfYearStart)`. A dead rule would be untested code that looks meaningful, so it is not built. The league-rules module carries a `// ponytail:` note saying the 6-month bound is subsumed and must come back only if the half-year rule goes.

### D3: The Selection Window filter runs in the handler, and the server re-checks it on POST

`matches-get.tsx` filters the scraped Matches with `leagueRulesFor(championship).selectionWindow.includes` before mapping them to rows. `ScrapeMatchRow.planningWindowEnded` and the view's Note column, chip and tooltip are deleted. An empty filtered list renders the new "no upcoming matches" sentence. The existing `scrape_no_matches` text stays for a team with no Matches at all, so the two cases stay apart.

`match-post.ts` checks `leagueRulesFor(m.championship).selectionWindow.includes` on the parsed `originalMatchDateTime`. It runs right after Valibot validation and before any scraping, so a refused request costs no click-tt round trip. On failure it calls `app.failure(app.t('scrape_match_not_selectable'), 409)`. 409 matches the existing stale-state refusals, such as `planning_window_ended`. On the boosted page, the existing `onError` retargeting puts the message in `#error-container`.

A Match whose date does not parse (`parseClickTtDateTime` returns `undefined`) counts as outside the Selection Window: it is hidden and refused. The scraper guarantees `dd.mm.yyyy`, so this happens only with hand-made input.

*Alternative:* filter in the view. Rejected: the view should not know league rules, and a handler unit test covers the rule without rendering.

### D4: Both bounds in both forms, and the message chosen by which bound decides

The single-date schema and the generator's range check both call `leagueRulesFor(...).planningWindow.windowFor(...)` once and compare against `first.day` and `last.day`. The error keys come from the `kind`:

- Lower bound, at the single date or at From:
  - `today`: the existing `proposed_dates_generate_from_invalid` ("Date must be today or later").
  - `halfYearStart`: the new `proposed_date_before_half_year`.
- Upper bound, at the single date:
  - `fourWeeks` and `fourWeeksNoAnchor`: the existing `proposed_date_after_planning_window[_no_anchor]`.
  - `halfYearEnd`: the new `proposed_date_after_half_year`.
- Upper bound, at To:
  - `fourWeeks` and `fourWeeksNoAnchor`: the existing `proposed_dates_generate_to_invalid[_no_anchor]`.
  - `halfYearEnd`: the new `proposed_dates_generate_to_after_half_year`.
- The ended note: `fourWeeks` and `fourWeeksNoAnchor` keep `planning_window_ended`. `halfYearEnd` uses the new `planning_window_ended_half_year`. The section and the 409 refusal in `proposed-dates-post.ts` both read the kind, so the note is the same in the initial render, in partials and in the refusal.

Every half-year message takes `<%= it.date %>`, formatted by the existing date-only locale formatter, and `<%= it.round %>`, the round named from the bound's `seasonHalf` (`season_half_first`: "first half of the season" / "Vorrunde"; `season_half_second`: "second half of the season" / "Rückrunde"), mapped by an exhaustive `switch` in `planning-window-messages.ts`. The texts lead with the reason: "Date must be in the second half of the season: 01/01/2027 or later". The note uses `dayLine`, like today.

A To not after From gets the To cap's message for the window's last-day `kind`, so it names the bound that applies (4 weeks, no anchor, or the half-year end); every To message starts with "Date must be after 'From' and …".

The ended-window guard (`windowFor(...).ended`) keeps its rule: the last day is today or earlier. The first day is never after the last day while the window is open. The reason: the half-year start ≤ the original date ≤ the half-year end, and the original date < original + 4 weeks. So when the first day is today, the window is open only if today ≤ last day. When the first day is the half-year start, that start ≤ the original date ≤ the last day.

### D5: Defaults and the picker read the clamped window

- `defaultGeneratorDateRange` sets From from `windowFor(...).first.day` and To from `.last.day`.
- `EditPartialsData.today` is renamed `planningWindowFirstDay` (ISO date) and feeds the picker's `minDate`. `planningWindowLastDay` and the kind give way to `planningWindowLast`, the clamped `UpperBound` itself: its day feeds the picker's `maxDate`, and its `kind` and `seasonHalf` let the note pick its sentence and round. The doc comments change to match.

All of them sit in the initial render and in every partial, because they go through the shared `render-edit-partials.tsx` path.

### D6: Locale keys (en and de)

- Add `scrape_no_upcoming_matches`, `scrape_match_not_selectable`, `proposed_date_before_half_year`, `proposed_date_after_half_year`, `proposed_dates_generate_to_after_half_year`, `planning_window_ended_half_year`, `season_half_first` and `season_half_second`. The texts are fixed in the delta specs. German uses "du" where a pronoun appears.
- Remove `scrape_match_window_ended`, `scrape_match_window_ended_tooltip` and `scrape_match_note`. `TranslationKeys` derives from en.json, so the compiler finds every leftover use.

### No ADR

These are league domain constants, and the GLOSSARY plus the specs already record them, as for the Planning Window today. The design decisions above (one rules module, the filter in the handler, a server re-check) follow existing patterns: the Planning Window module, server-side refusal with 409, and ADR-0024's scraped list. No decision here reaches beyond this feature, so no ADR is written.

## Risks / Trade-offs

- [Short windows late in a half-year] → A Match on 20.12 gets 12 days, and a Match on 31.12 seen that day gets none: its Postponement opens with the ended note (the user decided to keep it listed). This is the league rule. The note says why.
- [E2E and unit tests assume From = today] → At the pinned clock, the default Match (14.01.2027) gets From = 01.01.2027. Its last day stays 11.02.2027 (well before 30.06.2027). Update the assertions that read the From default. Tests that add dates from 11.01.2027 keep passing. Check `e2e-tests/fixed-now.ts`'s comment and update it.
- [The scraping e2e loses its "Too late" fixture rows] → The fixture team still has 2026 Matches before the pinned day. They now prove "played Matches are not listed". No fixture refresh is needed.
- [Screenshot baselines of the matches step change] → Regenerate them with `npm run e2e-baseline` and review the diff: no Note column, fewer rows.
- [A Match that click-tt moved to a later date after it was due] → The step lists the date click-tt shows now, so a Match moved into the future becomes selectable again. That is intended: it has not been played.
- [Midnight edge: a matches step loaded at 23:59 and posted at 00:01] → The server refuses the Match with a clear message. That is acceptable.

## Migration Plan

No data migration. Stored Postponements keep their `originalMatchDateTime`. Their Planning Window gets the clamped bounds the next time it is computed. Deploy through the normal pipeline (`main` → staging → tag → production). To roll back, revert the commits. No state depends on the new rule.
