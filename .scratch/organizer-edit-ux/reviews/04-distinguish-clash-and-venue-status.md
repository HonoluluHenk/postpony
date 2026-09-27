# Review: 04-distinguish-clash-and-venue-status

Reviewed diff: `git diff 978b543...HEAD`

Commit: `956a5ea ticket done: 04-distinguish-clash-and-venue-status`

## Standards

- **Hard — arc42 updates omitted:** `AGENTS.md` requires updating matching sections and the verified-commit line; `.agents/skills/app-arc42-docs/SKILL.md` maps these changes to sections 05 and 08. No arc42 changes were made because the dispatch explicitly forbids them and assigns the integration update to ticket 01.
- **Hard — German status terminology:** `src/locales/de.json` uses “Team-Spielplan-Kollision” / “Terminkollisionen” and “Hallenbelegung … in dieser Halle,” conflicting with `CONTEXT.md`'s avoid terms for Clash and Venue.
- **Smells:** none found.

## Spec

No missing or partial requirements, scope creep, or incorrect behavior found. E2E coverage checks clean, clashing, and occupied-but-votable states.

## Summary

Standards: 2 findings (one explicitly deferred by dispatch); Spec: 0 findings.
