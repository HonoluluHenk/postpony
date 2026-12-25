# 01: Core migration to htmx 4.0.2

Status: ready-for-agent

**What to build:** PostPony runs on htmx 4.0.2 in its native idioms. Every page and partial update behaves as today, with two intended differences: the back button loads a fresh page, and a request that never answers ends after 60 seconds. The vote form keeps its hand-written save logic in this ticket; ticket 02 replaces it. Read `.scratch/htmx-4/spec.md` first: it holds the decisions, the htmx 4 reference and the measured facts.

**Blocked by:** 00 (Install htmx 4, then ask the maintainer to update the htmx guidance)

- [ ] The vendored file and the `htmx.org` devDependency are as ticket 00 left them. No extension file is added.
- [ ] The layout carries `<meta name="htmx-config" content='{"defaultSwap":"outerHTML","history":"reload"}'>` before the htmx script. `ui.js` no longer sets `htmx.config`.
- [ ] The layout container's `hx-boost`, `hx-target` and `hx-swap`, and the sharing-links wrapper's `hx-boost="false"`, carry the `:inherited` suffix. The attribute names stay typed, not assembled from strings at the call site.
- [ ] Every htmx listener in `ui.js` uses the htmx 4 name and payload. None reads `detail.elt` or `detail.xhr`.
- [ ] The global spinner shows on `htmx:before:request` and hides on `htmx:finally:request`. It also hides after a failed request, an aborted request and a timeout.
- [ ] The `htmx:beforeOnLoad` handler and `shouldSwapErrorBody` are deleted, with their specs.
- [ ] A thrown error on an HTMX request (403, 404, 409, 5xx) shows in the error container, leaves the page content in place and pushes no URL. A refused change (400 with a page partial) lands in the request's normal target with its message at the field. Both as today.
- [ ] Thrown errors keep reaching the error container through the response headers in `ERROR_RETARGET_HEADERS` (`HX-Retarget`, `HX-Reswap`, `HX-Push-Url`). No `hx-status` attribute is added: it cannot tell a thrown error from a refused change (spec, *Measured facts* 5).
- [ ] The back button over an htmx-pushed entry reloads the page from the server. The listeners for `htmx:historyCacheMiss` and `htmx:historyRestore` are gone; what they did for the sort radios still happens after such a reload.
- [ ] At startup the app removes the `htmx-history-cache` key from `localStorage`. A `// ponytail:` comment names 2027-12-31 as the date after which the line can go.
- [ ] The comments in `src/lib/hx-headers.ts` and `src/routes/partials/error-container.tsx` no longer describe htmx 1.9.
- [ ] New e2e tests: on the Organizer page and on the join page, after a navigation that htmx pushed into the history, the back button shows the full page with its header and the earlier content.
- [ ] The existing e2e tests pass unchanged. A test may change only where it names an htmx event or calls an htmx API that was renamed.
- [ ] The browser specs of `ui.js` use the new event names and payloads.
- [ ] `npm run verify` passes; coverage stays at or above 95% for all metrics.

## Comments

- Decisions grilled with the maintainer on 2026-12-25.
- A rough version of this ticket (file swap, meta config, `:inherited`, renamed events, headers kept) passed 220 of 220 e2e tests in a throwaway spike on 2026-12-25.
- JSX accepts one colon in an attribute name (`hx-boost:inherited`). The spike used an object spread; pick the form that type-checks and reads best.
