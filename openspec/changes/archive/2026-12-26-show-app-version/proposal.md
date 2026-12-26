# Proposal

## Why

A bug report usually arrives as a screenshot, and nothing on it says which build it shows. The version exists only in `package.json`. Staging is worse: every push to `main` deploys there, and the version stays the same until the next release.

## What Changes

- Every page shows the version at the top, as plain text in the header beside the logo, and at the bottom, in the footer line.
- A release shows its number (`v1.1.0`). A development build adds the short commit hash (`v1.1.0-dev (878b182)`).
- The version in the footer links to that exact code on GitHub: a release to its tag page, a development build to its commit, a development build without a known commit to the repository's start page.
- Every visitor sees it, on production too.

## Capabilities

### New Capabilities

- `app-version`: which build a page comes from, where the page shows it, and where it links to.

### Modified Capabilities

None. The header and footer stay in the page column that `ui-conventions` requires.

## Non-goals

- A version that stays on screen while scrolling. A phone screenshot from the middle of a long page shows none.
- A copy button, a popup, a changelog or release notes.
- A link in the header.
- Updating the version of a tab that was open during a deploy, before its next full page load.
- The version in logs, response headers, plain-text answers or iCal files.
- Changing the version scheme or the release script.

## Impact

- **ADRs**: none is touched or contradicted. The version scheme and tag deploys of ADR-0028 and the cf build of ADR-0032 stay as they are and are used here. No new ADR: the change is easy to reverse.
- **Code**: page layout, view context, `buildApp` options, both server entries, `src/config.ts`, the locale files, header CSS.
- **Build and test setup**: `cloudflare.config.ts` (one text binding), `scripts/dev.sh`, `playwright.config.ts` (a fixed version).
- **Screenshot baselines**: all page baselines are regenerated once. Later releases do not change them.
- **Docs**: arc42 sections 5 and 7, `docs/ux-guidelines.md`, `.env-template`.
- **Dependencies and routes**: unchanged. The repository is public, so the links work for every visitor.
