# 03: Find out whether WebKit users can act before the page has fully loaded

Status: done

**What to build:** An answer, and a fix only if users are affected: can someone in Safari use a page while its script or a header image is still loading? Three e2e tests that check this pass in Chromium and Firefox and fail in WebKit. It is not known whether the app, the browser or only the test tool causes that.

**Seen on:** Playwright's WebKit (Linux, e2e container), 2026-12-25, one run on `feat/htmx-4` and one on `main` with htmx 1.9.12, without retries. All three failed in both runs, at the same step. The htmx 4 migration did not cause it. CI runs Chromium only, so the suite does not show it. Not checked in Safari on a Mac or an iPhone.

**The three tests** (`e2e-tests/interaction-timing.e2e.ts`):

| Test | Held back | Click that hangs |
|---|---|---|
| "a Vote chosen before the script has loaded is saved" | `main.js` | the vote option "Yes" |
| "Delete and Copy work before the page has fully loaded" | `wordmark.svg` | "Delete" on the first date |
| "the generator keeps a Venue chosen before the page has fully loaded" | `wordmark.svg` | "Add dates" |

Each hangs on the first click after the resource is held back, with the same error:

```
Error: locator.click: Test timeout of 30000ms exceeded.
  - locator resolved to <the element>
  - attempting click action
    - waiting for element to be visible, enabled and stable
```

So the element is in the page, and Playwright never gets as far as clicking it.

**Cause:** Unknown. A guess, not tested: WebKit does not draw the page while the resource is missing. Playwright then never sees the element as stable. If so, a user would see an empty or frozen page for that time, and an early tap would not be possible at all.

**Reproduce:** Add WebKit to the e2e image (`npx playwright install --with-deps webkit`, in the version the image pins). Run the file with a temporary Playwright config that has a `webkit` project (`devices['Desktop Safari']`). Set `E2E_IGNORE_HTTPS_ERRORS=true`.

**Blocked by:** None. `.scratch/htmx-4/issues/03-votes-save-through-htmx-attributes.md` rewrites the code behind the first test: check on the finished migration.

- [x] It is proved whether WebKit draws the page while `main.js` or `wordmark.svg` is held back, for example with a screenshot taken during the hold. The result is written under *Comments*.
- [ ] The same is checked once in Safari on a real iPhone or Mac with a slow network.
- [ ] If users are affected: the page can be used in WebKit while these resources load, and the three tests pass there.
- [ ] If only the test tool is affected: the reason is written under *Comments*, and the ticket is closed as `wontfix`.

## Comments

- Found on 2026-12-25 while running tests in WebKit by hand for `.scratch/htmx-4/issues/01-postpony-runs-on-htmx-4.md`. The fourth failure of that run is a different fault: `01-webkit-page-jumps-when-hiding-a-date.md`.
- In the same WebKit run the other two tests of the file passed: "a Vote is saved when the Player leaves right after choosing" and the lost-connection test. They hold back no resource of the page.
- 2026-12-26, measured in Playwright's WebKit with a slow proxy in front of the server, so not a side effect of request interception. While `wordmark.svg` is held back, WebKit draws nothing: 0 animation frames and no first paint in 6 seconds. While `main.js` is held back it draws a page opened by address, but not the vote page after the join step. Chromium draws in all cases.
- So nobody can tap too early there, and no input is lost. The page only appears later.
- Decided by the maintainer on 2026-12-26: the logo loads lazily (`loading="lazy"`). WebKit then draws at once, and the second and third test pass there. They hold back the load event with an image of their own now, because a lazy logo does not delay it.
- Open: the first test still hangs in WebKit, because the vote page is not drawn before `main.js` has loaded. Not checked in a real Safari.
- In the same WebKit runs "a Vote is saved when the Player leaves before its save has reached the server" fails. That is the test tool: through a real slow proxy WebKit finishes the request and the Vote is saved.
