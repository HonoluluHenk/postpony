# Design

## Context

See proposal.md for motivation and `specs/app-version/spec.md` for behavior.

Current state:

- `package.json` holds the version: `X.Y.Z-dev` between releases, `X.Y.Z` on the tagged commit (`scripts/release.mjs`). CI refuses a production deploy whose tag differs.
- Three ways to run the app: the Worker (`cf build`, staging and production), the Node build (`npm run start`, also what e2e runs), and `tsx watch` (`npm run dev`), which has no build step. A Vite `define` would miss the last one and Vitest.
- `.git` is not usable in the e2e container: a worktree's `.git` is a file that points outside the mount.
- `Layout` (`src/routes/layouts/main.tsx`) renders header and footer. A partial render re-sends neither, only the title.
- `.container` has `hx-boost:inherited="true"`, so every link inside it inherits boosting.
- `/edit/…` and `/join/…?token=` URLs carry passwords.

Measured in the real header (2026-12-26, 14 px text): the logo is 155 px wide, the language select 110 px, `v1.1.0` 40 px, `v1.1.0-dev (878b182)` 144 px, and `v10.10.10-dev (878b182)` 170 px. At 390 px the row is 350 px wide. A third item in the row pushes the language select to a second row for every development build at 390 px, and for a release at 360 px.

## Goals / Non-Goals

**Goals:**

- One version value, resolved once per process, that every page reads.
- Deterministic pages in e2e and unit tests.

**Non-Goals:**

- Detecting a dirty working tree.
- A commit hash for `npm run start` on a developer machine, unless `APP_COMMIT` is set.

## Decisions

### D1. The number comes from `package.json`, the commit from the environment

- **Number:** `import { version } from '../../package.json'`, a named import, so that only this value reaches the bundle. It works in Vite, `tsx` and Vitest alike.
- **Commit on the Worker:** `cloudflare.config.ts` gains the text binding `APP_COMMIT`, filled from `git rev-parse HEAD` when the config is evaluated. `worker.ts` reads it from `env`, like `TURSO_DB_URL`. If git fails, the binding is empty.
- **Commit in development:** `scripts/dev.sh` exports `APP_COMMIT` from the same command, unless it is already set.
- **Node entry:** two new convict keys, `app-version` (`APP_VERSION`, default `''`: use `package.json`) and `commit` (`APP_COMMIT`, default `''`). Their formats accept only a version (`X.Y.Z` or `X.Y.Z-dev`) and a full 40-character hex hash, or empty.

The full hash travels and the display cuts it to 7 characters: a shallow CI clone and a full clone can abbreviate the same hash to different lengths.

*Alternatives:* Vite `define`: rejected, `npm run dev` and Vitest do not run through it. A generated file: rejected, it adds a build step and a git-ignored source file. The Worker reading `process.env` through convict: rejected, the Worker takes its bindings from `env` today.

### D2. A pure module decides text and link

`src/lib/app-version.ts` exports `AppVersion` (`{ readonly label: string; readonly url: string }`) and `appVersion({ version, commit })`:

| Input | `label` | `url` |
|---|---|---|
| `1.1.0`, any commit | `v1.1.0` | `…/releases/tag/v1.1.0` |
| `1.1.0-dev`, commit | `v1.1.0-dev (878b182)` | `…/commit/<full hash>` |
| `1.1.0-dev`, no commit | `v1.1.0-dev` | repository start page |

A version without the `-dev` suffix is a release. The repository URL is a constant in this module. `appVersion` itself treats a malformed commit as not known. A running server never gets that far: the config (D1) refuses a malformed `APP_COMMIT` at start, on the Worker too, because convict reads the binding there. Only a hand-edited binding can cause this: the build writes a full hash or an empty string.

### D3. The value reaches the views through `buildApp`

`BuildAppOptions` gains `appVersion?: AppVersion`. Absent, `buildApp` uses `package.json` without a commit. It travels like `clickTT` (context variable, `App.create`) and ends as `ViewContext.appVersion`, a required field: every place that builds a view context fails to compile until it passes one. The error page takes the same path, so it shows the version too.

### D4. Header: a group that wraps on its own

Logo and version share a flex group that takes the space the language select leaves (`flex: 1 1 0`) and wraps inside itself. With room, the version sits beside the logo. Without room, it drops under the logo, while the language select keeps its place in the first row. No breakpoint is needed. The group has no `min-width: 0`: with enlarged text (browser font size 24 px on a phone) it would shrink below its content and the select would cover the logo. Without it, the select wraps to its own row.

The row aligns its items to the top (`align-items: flex-start`) instead of centring them, and the language nav gets the logo's height (`min-block-size: 2.5rem`; BeerCSS already centres a nav's content). `.site-header__lang` also needs `align-self: flex-start`, because BeerCSS sets `align-self` on every nav, which overrides the row's alignment. The select therefore stays centred on the logo when the version wraps. Inside the group, items are centred, with `gap: var(--space-1) var(--space-4)`: 4 px under the logo, 16 px beside it.

- `v1.1.0` sits beside the logo at 390 px and under it at 360 px.
- A development build sits under the logo at 390 px and beside it at 1280 px.
- The text does not break inside (`white-space: nowrap`). It uses `--font-size-sm` and the secondary text colour, 7.0:1 on the page.

*Alternatives:* a plain third item in the row: rejected, it moves the language select (measured above). The version always under the logo: rejected, it makes the header taller on desktop for no gain.

### D5. Footer: a plain link

`© 2026 PostPony` is followed by the version as a link. It carries:

- `aria-label` from the key below. It starts with the visible text, so speech-input users can say what they see.
- `hx-boost="false"`: the inherited boost must not touch a link to another site.
- `rel="noreferrer"`: page URLs hold passwords. Browsers already send only the origin by default; this makes it explicit.

No `target`: the link opens in the same tab.

### D6. Tests and seams

Existing seams only:

- **Unit:** `app-version.spec.ts` for the table in D2; `config.spec.ts` for the two keys; `main.spec.tsx` for header and footer in both languages; `build-app.spec.ts` for the start page and the error page, with and without the option.
- **e2e:** `playwright.config.ts` sets `APP_VERSION=1.2.3-dev` and a fixed `APP_COMMIT`, so neither a release nor a commit changes a baseline. The development form is the longer one, so it also tests the layout. Tests read the version in banner and footer, check the link's name and address without following it (tests run offline), and check the header row at 360, 390 and 1280 px. The header row check runs a second time with the header's version text replaced by `v1.1.0` in the page, because a release is laid out differently on a phone. One more test enlarges the text at 360 px and checks that the language select covers neither logo nor version. No extra baseline.
- **Worker:** `npm run worker:smoke` checks that the start page shows the current commit's first 7 characters while the version is a `-dev` one, and `v<version>` for a release.

No new page state, so no new accessibility scan: the existing scans cover header and footer.

### UI text

| Key | de | en | Page and state |
|---|---|---|---|
| `version_link_label` | `{version} auf GitHub` | `{version} on GitHub` | Every page, accessible name of the footer link |

The visible version text is the same in every Locale and has no key.

### UX guidelines

`docs/ux-guidelines.md` gets this bullet under Layout:

> **The version is on every page, top and bottom** (user decision, 2026-12-26): a bug report's screenshot then names its build. It is the accepted exception to the removal test. In the header it is plain secondary text beside the logo, or under it where the row is full; in the footer it is a link to the code on GitHub.

### Assumptions

- "Every page" means every HTML page of the app. Plain-text answers (`robots.txt`, the 403 for bots, the 404 of an unknown route) show no version.
- A tab that was open during a deploy keeps the version it loaded, although boosted navigation brings content from the new build.

No decision here needs an ADR: each is easy to reverse.

## Risks / Trade-offs

- [The commit page answers 404 until the commit is pushed] → affects local builds only: staging runs pushed commits.
- [Everyone can see which code runs in production] → accepted: the repository is public and holds no secrets.
- [`cf deploy --prebuilt` evaluates the config again or takes the recorded one] → both happen on the same checkout in CI, so the hash is the same.
- [A production build made by hand from a `-dev` commit] → it shows the `-dev` form with its commit, which is correct.
