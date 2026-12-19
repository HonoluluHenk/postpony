# 02: Copy pass and locale check

**What to build:** All UI text reads as plain language: sentence case in buttons, headings and labels (glossary terms included), German addresses the user with "du" throughout, and nothing ends in an exclamation mark. A test keeps it that way.

**Blocked by:** 01 (the look regenerates every baseline first).

**Status:** ready-for-agent

- [ ] Buttons, headings and labels in both locale files use sentence case.
- [ ] The German locale file contains no "Sie", "Ihr" or "Ihnen" form of address.
- [ ] Neither locale file contains an exclamation mark.
- [ ] English and German keys stay aligned; French and Italian keep using the English text.
- [ ] A locale unit test fails on an exclamation mark in either file and on a formal form of address in the German one, with an explicit allowlist for legitimate cases.
- [ ] Tests that asserted the old wording are updated; affected screenshot baselines are regenerated; `npm run verify` passes.
