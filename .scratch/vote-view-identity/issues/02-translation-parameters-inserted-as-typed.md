# 02: Translation parameters are inserted as typed

Status: done

**What to build:** A value that a text takes as a parameter appears on the page exactly as it was typed, whatever characters it holds. Today the translation function inserts a parameter with a plain string replace, which reads `$&`, `$1`, `$$` and similar in the value as replacement patterns: a team name "A$&B" comes out with a piece of the template in the middle. Parameters already carry typed values (team names in the match-up, the Postponement's name), and ticket 03 adds a Player name in a heading. Read `.scratch/vote-view-identity/spec.md` first: *The name is inserted as text* under Implementation Decisions.

**Blocked by:** None (can start immediately). The block of the spec on htmx 4 does not hold for this ticket (maintainer decision, 2026-12-25): it changes only the translation function, which htmx 4 does not plan to change.

- [x] A parameter value that holds `$&`, `$1`, `$$`, `` $` `` or `$'` is inserted literally: the translated text holds the value character for character.
- [x] A text that uses one parameter in two places gets the value in both, as today.
- [x] A parameter that the text does not use changes nothing, as today.
- [x] The function still returns plain text and escapes no HTML: the views escape when they render, so nothing is escaped twice.
- [x] No text in the locale files changes, and no caller of the translation function changes.
- [x] Tests: the spec of the translation function covers a value with each of the patterns above. One case at a view that renders a typed value through a parameter (the match-up with a team name) shows the value as typed.
- [x] No OpenSpec change: the localization spec says nothing about how a parameter is inserted.
- [x] `npm run verify` passes; coverage stays at or above 95% for all metrics.

## Comments

- Found while writing the vote-view-identity spec on 2026-12-25, read from the code, not reproduced in the browser. It is not an HTML injection: the views escape the translated text.
- Split from the visible change (ticket 03) so that it can land before htmx 4 is on `main`.
- 2026-12-26, done: one pass with a replacer function. It also stops a value that holds a placeholder (`<%= it.guestTeam %>`) from being filled in by a later parameter. `$1` was already inserted literally before the fix.
