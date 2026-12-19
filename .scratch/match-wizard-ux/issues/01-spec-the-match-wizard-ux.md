# 01: Spec the match-finding wizard UX

**What to build:** A spec for the UX of the four match-finding steps under `src/routes/create/scrape/`. It was left out of the organizer redesign (`.scratch/organizer-redesign/`, ADR-0030) on purpose and needs its own spec before implementation.

**Blocked by:** The organizer redesign, so the wizard inherits the new look and copy rules first.

**Status:** needs-triage

Starting points from the research in `docs/research/design-system-and-ux-with-claude.md` (O7, O8), not yet decided:

- [ ] Show progress, for example "Step 2 of 4", in the heading area and in `<title>`.
- [ ] Move Back to the top of each step.
- [ ] Replace the "Select" button that repeats on every match row with a named action or a row target, so its accessible name is unique in context.
- [ ] Remove the duplicate of `scrape_choose_match` (used as both `<h2>` and table caption).
- [ ] Replace the "team — group — league" line with layout instead of a separator string.
- [ ] Add screenshot baselines for the match-selection step.

## Comments

2026-12-19: Created during the organizer-redesign grilling. Owner decision: separate spec later.
