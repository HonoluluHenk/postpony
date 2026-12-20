# 32: Join page leftovers

**What to build:** A follow-up of ticket 29 (see its `## Comments`, open points). The user accepted all four proposals. (1) Vote view: the same join head as the pick/add player and Confirmed views (`JoinHead`/`joinLayout` in `src/routes/join/join.tsx`, shared `src/routes/partials/match-head.tsx`): the match-up `h1` with the original date and the status beneath, so they don't vanish when going from pick/add to vote. Exactly one `h1`, no repeated title; initial and boosted/partial renders consistent. (2) Accessibility bug: in the register error state the player radios' accessible names include the beer.css icon ligature ("radio_button_unchecked …"); the accessible name is only the player name. (3) "Not in the list?" fails the removal test of `docs/ux-guidelines.md`: remove or shorten it. (4) The error "Please select your name…" uses "please": reword per the copy rules (en/de, "du", no "!", no "please"/"bitte" filler).

**Blocked by:** None

**Status:** ready-for-agent

- [ ] Vote view: the join head (match-up `h1`, original date and status beneath) through `joinLayout`; exactly one `h1`, no content heading repeats it; the tab title, the boosted response's `<title>` and the out-of-band `#site-title` stay consistent; the HTMX vote save (partial `#vote-region`) is unchanged.
- [ ] Register error state: each player radio's accessible name is the player name only (no icon ligature); e2e asserts the names by role/name.
- [ ] "Not in the list?" is removed or shortened per the removal test.
- [ ] The required-name error is reworded in en and de without "please"/"bitte", "!" or formal address.
- [ ] Unit specs for each; e2e for each as the user / screen reader sees it; axe passes.
- [ ] Only the affected baselines are regenerated and looked at; the ux-reviewer has checked the join page (pick/add incl. error state, vote; 1280 and 390 px).
