# 14: The vote page works at 320 px with 200 % text

Status: wontfix

**What to build:** Nothing on the vote page is cut off or hidden at 320 px with 200 % text.

**Seen on:** Vote page, 320 px, 200 % text, mostly German. On `main` before tickets 08 to 12 too (UX review, 2026-12-27). Severity: low. WCAG 2.2 AA does not ask for both at once: it asks for 320 px, and for 200 % text.

- The calendar button is 305 px wide in a 240 px column, and its right border is off the screen. English: 266 px.
- The page title, "Abstimmungsübersicht" and the votes table are cut off.
- A week heading shows beside the two-line label of the pinned "Set all".
- The tooltip of a focused "Nein" can open below the screen: Tab scrolls only the option into view.

**Cause:** Not looked into.

**Decide first:** whether PostPony promises this combination at all.

**Blocked by:** None.

- [ ] The maintainer has decided whether 320 px with 200 % text is supported.
- [ ] If it is: every point above is fixed, and the layout check covers it.

## Comments

- 2026-12-27, closed by the maintainer as `wontfix`. PostPony does not promise 320 px together with 200 % text. Each alone is supported.
