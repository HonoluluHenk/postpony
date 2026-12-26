# 08: Player names in the opponent roster wrap between words

Status: needs-triage

**What to build:** On the opponent page, "Your team roster" breaks Player names only between words or at a hyphen at 320 px.

**Seen on:** Opponent page, Voting, 320 px, German and English. Today: "Alexan / dra". Severity: medium. Already on `main` before tickets 01 to 07 (UX review of the built pages, 2026-12-26).

**Cause:** The person icon and the row padding leave a very narrow column for the name.

**Idea:** Tried in the browser: remove the person icon in `Roster` (`src/routes/opponent/opponent.tsx`) and set `#opponent-roster .list > li { padding-inline: 0; }`. This changes the look at every width, so baselines change.

**Blocked by:** None.

- [ ] At 320 px in German and English, a name with short words does not break inside a word.

## Comments
