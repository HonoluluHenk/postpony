# 30: Grill: the Opponent Captain page after confirmation

**Type:** grilling

**What to decide:** Which of the ux-reviewer's open points on the Opponent Captain page (ticket 27, `## Comments`) to fix, and how. The output is a set of decisions under `## Answer` plus follow-up tickets.

**Start with a prototype:** before the grilling, build a throwaway prototype (`prototype` skill) of the Opponent Captain page with **all** the fixes below applied (Voting and Confirmed, 1280 and 390 px), so each question is answered while looking at the result, not in the abstract. The prototype is not merged.

**Blocked by:** None

**Status:** ready-for-human

## Fixes the prototype shows (recommendations, not decisions)

1. **Venue of the confirmed date:** it appears nowhere since ticket 27 took the confirmed row out of the list. Show it in the head, under the match-up.
2. **Calendar export in Confirmed:** the page has no filled button and no export. Add the same confirmed-only calendar export as the Organizer page, as the page's only filled button.
3. **Clash chips in the history:** chips such as "No other games" on the "Other proposed dates" rows can be stale once Confirmed. Hide them there, on both pages (shared `confirmed-history.tsx`).
4. **Roster in Confirmed:** the read-only roster is the biggest block on the page. Collapse it (closed disclosure).
5. **"How it works" in Confirmed:** drop it on both pages.
6. **Voting styles:** in Voting the `h1` (team name) is barely bigger than the `h2`s, and the page lacks the Organizer page's styling (condensed tabular numbers, body size). Use the Organizer page's styles in Voting too.

## Questions to grill

1. Which of fixes 1–6 to keep, change or drop?
2. Fixes 3 and 5 change the Organizer page too. Is that wanted?
3. Fix 6 changes the Voting view, which tickets 19 and 27 kept unchanged. Is that wanted?
4. Anything the prototype shows that should go into the same follow-up ticket?

## Answer

_(to be filled in during the grilling)_
