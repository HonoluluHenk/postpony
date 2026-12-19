# 02: Copy pass and locale check

**What to build:** All UI text reads as plain language: sentence case in buttons, headings and labels (glossary terms included), German addresses the user with "du" throughout, and nothing ends in an exclamation mark. A test keeps it that way.

**Blocked by:** 01 (the look regenerates every baseline first).

**Status:** done

- [x] Buttons, headings and labels in both locale files use sentence case.
- [x] The German locale file contains no "Sie", "Ihr" or "Ihnen" form of address.
- [x] Neither locale file contains an exclamation mark.
- [x] English and German keys stay aligned; French and Italian keep using the English text.
- [x] A locale unit test fails on an exclamation mark in either file and on a formal form of address in the German one, with an explicit allowlist for legitimate cases.
- [x] Tests that asserted the old wording are updated; affected screenshot baselines are regenerated; `npm run verify` passes.

## Comments

- Copy pass limited to the three rules (sentence case, "du", no "!"); English glossary terms in labels and running text are now lower case ("Proposed dates", "opponent captain", "postponement"). Quoted labels inside the "How it works" steps follow the new label text. `confirm_not_accepted` now ends "while the postponement is in voting" (the status chip itself stays "Voting").
- Extra fix: `de.json` `proposed_dates_generate_to_invalid_no_anchor` said "4 weeks" → "4 Wochen".
- Locale test lives in `src/locales/translations.spec.ts` ("copy rules"). The allowlist is per key and per exact phrase (`workflow_opponent_step2`: "Sie verschwinden"), so any other formal form in that key still fails. Sentence case is not machine-checked (no reliable heuristic); it was reviewed by hand and by the ux-reviewer.
- Hard-coded developer fallbacks `'Internal Server Error'` in `src/lib/errors.ts` and `src/build-app.tsx` are left as they are (they aren't locale text).
- Baselines regenerated: `edit-{empty,with-dates,with-votes,confirmed}` and `join` (start/scrape-leagues text unchanged).
- ux-reviewer: no rule violations. Its optional findings are left for the page tickets, being rewording outside this ticket: de `workflow_opponent_step4` lacks "notify the organizing captain"; de organizer steps 3/4 say "Gegenkapitän" where every other key says "Gegner-Kapitän"; en `workflow_organizer_step4` "captains" lacks its apostrophe; `layouts/main.tsx` hard-codes `aria-label="PostPony home"` (not localized).
