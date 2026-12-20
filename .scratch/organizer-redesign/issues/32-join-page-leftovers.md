# 32: Join page leftovers

**What to build:** A follow-up of ticket 29 (see its `## Comments`, open points). The user accepted all four proposals. (1) Vote view: the same join head as the pick/add player and Confirmed views (`JoinHead`/`joinLayout` in `src/routes/join/join.tsx`, shared `src/routes/partials/match-head.tsx`): the match-up `h1` with the original date and the status beneath, so they don't vanish when going from pick/add to vote. Exactly one `h1`, no repeated title; initial and boosted/partial renders consistent. (2) Accessibility bug: in the register error state the player radios' accessible names include the beer.css icon ligature ("radio_button_unchecked …"); the accessible name is only the player name. (3) "Not in the list?" fails the removal test of `docs/ux-guidelines.md`: remove or shorten it. (4) The error "Please select your name…" uses "please": reword per the copy rules (en/de, "du", no "!", no "please"/"bitte" filler).

**Blocked by:** None

**Status:** done

- [x] Vote view: the join head (match-up `h1`, original date and status beneath) through `joinLayout`; exactly one `h1`, no content heading repeats it; the tab title, the boosted response's `<title>` and the out-of-band `#site-title` stay consistent; the HTMX vote save (partial `#vote-region`) is unchanged.
- [x] Register error state: each player radio's accessible name is the player name only (no icon ligature); e2e asserts the names by role/name.
- [x] "Not in the list?" is removed or shortened per the removal test.
- [x] The required-name error is reworded in en and de without "please"/"bitte", "!" or formal address.
- [x] Unit specs for each; e2e for each as the user / screen reader sees it; axe passes.
- [x] Only the affected baselines are regenerated and looked at; the ux-reviewer has checked the join page (pick/add incl. error state, vote; 1280 and 390 px).

## Comments

2026-12-20 (implementation):
- **Vote view head:** `VotePage` renders through `joinLayout` (its `title` prop became `session: JoinHeadSession`), so pick/add, vote and Confirmed share one head; the header keeps the empty `#site-title` slot. The HTMX vote save still swaps only `#vote-region`, the head stays.
- **Radio names:** the ligature comes from BeerCSS's `.radio > span::before { content: "radio_button_unchecked" }`, and generated content counts toward the label's name. `style.css` re-declares both radio rules with empty alt text (`content: "…" / ""`), so every radio on the site (player and vote radios) is named by its label only. Needs Firefox 128+ / Safari 17.4+; older browsers ignore the rule and fall back to the old name. Only `.radio` is used; checkbox/switch would need the same.
- **"Not in the list?":** removed (key `join_or_new` deleted); the field label "Or enter your name" carries the "or".
- **Error copy:** "Select your name or enter a new one." / "Wähle deinen Namen oder gib einen neuen ein."
- **Tests:** `join-handlers.spec.ts` (vote view head, HTMX save without head, en/de error copy, list goes straight to the field); `vote-view.spec.tsx` updated; e2e `error state: the radios read the player names only…` (radio by exact name, alert text, no "Not in the list?", axe) and the vote step in `join and vote steps name the match…` (h1, one h1, original date, status, axe). Baseline regenerated: `join` only (looked at: the "Not in the list?" line is gone).
- **ux-reviewer** (pick/add, error state, vote; 1280/390; en/de): the four changes pass, accessible names checked in Chromium's tree. Open points:
  - *Caused by this change, needs a decision:* the vote view now shows two date formats: the head's "Th January 14 12:00 AM 2027" and the rows' / summary's "We, Jan 20, 2027, 8:00 PM" ("one format per page"). Adopt the Organizer date-row format on the join page, or show the head's original date in the row format?
  - *Pre-existing:* radios sit flush against the fieldset border, the focus ring runs into the name (add ~0.75rem inline padding to `.radio-group`); error box touches the head, square corners, redundant "error" icon; after the error POST focus lands on `<body>` and only the text field is marked invalid (autofocus first radio, `aria-describedby` on the fieldset); the vote view's intro, glossary and "Hint:" text fail the removal test; at 390 px the vote summary stacks into ~850 px (no vote dots); the default venue chip shows on every week heading; de 390: vote tooltip cut off at the left edge, "Set all" buttons wrap, legend ends in a colon.
  - Older: with no players listed, the field label still starts with "Or".
