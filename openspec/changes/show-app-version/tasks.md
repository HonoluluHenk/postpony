# Tasks

Gates for every group: `npm run lint` and `npx vitest run` green, coverage ≥ 95 % on every metric. No e2e run in a subagent; baselines and the full `npm run verify` run once, in group 3. One subagent per group, one commit per task (`.agents/skills/implement/SKILL.md`).

## 1. Every page shows the version and links to its code

Blocked by: none

- [x] 1.1 `src/lib/app-version.ts`: label and link from version and commit (design D2). — verify: unit cases in `app-version.spec.ts`, red first: release with and without a commit, development build with a commit, without one and with a malformed one
- [x] 1.2 `buildApp` takes the optional `appVersion` and carries it to `ViewContext.appVersion`; without it, the number comes from `package.json` (design D1, D3). Update the view contexts in the specs and `src/lib/__test-utils__/create-app.ts`. — verify: `npm run lint` and the touched specs are green
- [x] 1.3 `Layout` shows the version in the header as plain text and in the footer as a link with `aria-label`, `hx-boost="false"` and `rel="noreferrer"` (design D5); key `version_link_label` in `en.json` and `de.json`. — verify: unit cases in `main.spec.tsx` for both places and both languages; in `build-app.spec.ts` for the start page and the error page of an unknown Postponement, with and without the option; `translations.spec.ts` green
- [x] 1.4 Header CSS: logo and version share a group that wraps on its own, and the language select stays centred on the logo (design D4). — verify: with `npm run dev`, at 360, 390 and 1280 px, for `v1.1.0` and `v1.1.0-dev (878b182)`: the language select is on the logo's row, centred on the logo, and nothing scrolls sideways
- [x] 1.5 Docs: the Layout bullet in `docs/ux-guidelines.md` (text in design, "UX guidelines"); arc42 §5 (module, `buildApp` option, layout). — verify: the bullet matches the design word for word; §5 names `app-version.ts`

## 2. Each way to run the app knows its commit

Blocked by: 1

- [x] 2.1 Node: config keys `app-version` and `commit` with their formats, passed to `buildApp` in `src/index.ts`; `scripts/dev.sh` exports `APP_COMMIT` unless it is set (design D1). Add both variables to `.env-template` and to the config table of arc42 §7.3. — verify: unit cases in `config.spec.ts` (defaults, valid values, refused malformed version and commit); `npm run dev` shows the first 7 characters of `git rev-parse HEAD` in header and footer
- [x] 2.2 Worker: text binding `APP_COMMIT` in `cloudflare.config.ts`, empty when git fails; `Env` and `buildApp` call in `worker.ts`; a version check in `scripts/worker-local.sh` (design D1, D6); arc42 §7 names the binding. — verify: `npm run worker:smoke` is green and prints the version check as ok
- [ ] 2.3 e2e: `playwright.config.ts` sets `APP_VERSION=1.2.3-dev` and a fixed `APP_COMMIT`. Tests: the version in banner and footer on the start page, after a boosted navigation and on the error page; the footer link's name and address, not followed; the header row at 360, 390 and 1280 px, for the development text and for `v1.1.0` (design D6). Locators live in the Page Objects. No new accessibility scan: no page state is new. — verify: `npm run lint` is green; the tests run in 3.1

## 3. Integration

Blocked by: 1, 2

- [ ] 3.1 Run the new and changed e2e tests in the container. — verify: `npm run e2e -- <changed spec files>` is green apart from screenshot differences
- [ ] 3.2 Regenerate the screenshot baselines with `npm run e2e-baseline` and look at each changed image. — verify: header, footer and the shift they cause are the only differences; every page baseline shows `v1.2.3-dev` twice
- [ ] 3.3 The `ux-reviewer` agent reviews the built start page, Organizer page and error page at 360, 390 and 1280 px. — verify: no open finding
- [ ] 3.4 Run the full gate once. — verify: `npm run verify` is green, coverage ≥ 95 % on every metric

## Workflow follow-up

- After the push to `main`: staging shows the pushed commit's hash, and its footer link opens that commit.
- After the next release: production shows `vX.Y.Z`, and its footer link opens the tag page.
- Archive the change with `openspec-archive-change`.
