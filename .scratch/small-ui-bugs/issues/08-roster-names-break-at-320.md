# 08: Player names in the opponent roster wrap between words

Status: done

**What to build:** On the opponent page, "Your team roster" breaks Player names only between words or at a hyphen at 320 px.

**Seen on:** Opponent page, Voting, 320 px, German and English. Today: "Alexan / dra". Severity: medium. Already on `main` before tickets 01 to 07 (UX review of the built pages, 2026-12-26).

**Cause:** The person icon and the row padding leave a very narrow column for the name.

**Idea:** Tried in the browser: remove the person icon in `Roster` (`src/routes/opponent/opponent.tsx`) and set `#opponent-roster .list > li { padding-inline: 0; }`. This changes the look at every width, so baselines change.

**Blocked by:** None.

- [x] At 320 px in German and English, a name with short words does not break inside a word.

## Comments

- Done on 2026-12-27. The person icon and the row's side padding are gone at every width, so names start at the section's left edge. A name of one very long word still breaks.
- Evidence: `layout.e2e.ts`, "the names of the opponent roster wrap between words", was red in German at 320 px ("Alexandra", "Hohenstein-", "Wittgenstein", "Nemeth,", "Philippe-" split). Green now in German and English. Looked at in German at 320, 390 and 1280 px: "Remove" lines up in one column.
