# 01: PostPony runs on htmx 4 as before

Status: ready-for-agent

**What to build:** PostPony runs on htmx 4.0.2 in its native idioms. Every page and partial update behaves as today, with two intended differences: the back button loads a fresh page from the server, and a request that never answers ends after 60 seconds. The vote form keeps its hand-written save logic here; tickets 02 and 03 replace it. Read `.scratch/htmx-4/spec.md` first: it holds the decisions, the htmx 4 reference and the measured facts.

**Blocked by:** 00 (Install htmx 4, then the maintainer updates the htmx guidance)

- [ ] The vendored htmx file and the devDependency are as ticket 00 left them. No extension file is added.
- [ ] The page head carries the htmx configuration in a `htmx-config` meta element before the htmx script: default swap `outerHTML`, history `reload`. The client script no longer sets any htmx configuration.
- [ ] The layout container's boost, target and swap attributes and the sharing-links wrapper's "do not boost" carry the `:inherited` suffix. The attribute names stay typed, not assembled from strings where they are used.
- [ ] Every htmx listener in the client script uses the htmx 4 name and payload. None reads `detail.elt` or `detail.xhr`.
- [ ] The spinner shows when a request starts and hides when it ends, also after a failed request, an aborted request and a timeout. With two overlapping requests it stays until the last one ends (spec, *Read from the source* 3).
- [ ] The client-side handler that decided whether an error answer is swapped, and its predicate `shouldSwapErrorBody`, are deleted with their specs.
- [ ] A thrown error on an HTMX request (403, 404, 409, 5xx) shows in the error container, leaves the page content in place and pushes no URL. A refused change (400 with a page partial) lands in the request's normal target with its message at the field. Both as today.
- [ ] Thrown errors keep reaching the error container through the response headers of `ERROR_RETARGET_HEADERS`. No `hx-status` attribute is added: it cannot tell a thrown error from a refused change (spec, *Measured facts* 5).
- [ ] The back button over an entry that htmx pushed reloads the page from the server and shows the full page with its header. The listeners for the old history events are gone; what they did for the sort radios still happens after such a reload.
- [ ] At startup the app removes the old version's snapshot key (`htmx-history-cache`) from `localStorage`. A `// ponytail:` comment names 2027-12-31 as the date after which the line can go.
- [ ] Code comments no longer describe htmx 1.9 behaviour.
- [ ] Elements for a second page region stay on `hx-swap-oob` here. Ticket 07 moves them to `<hx-partial>`.
- [ ] New e2e tests: on the Organizer page and on the join page, after a navigation that htmx pushed into the history, the back button shows the full page with its header and the earlier content. The forward button then shows the full page again, not a fragment. Only if that step is red: the server adds `Vary: HX-Request` to its HTML answers (spec, *Back button*).
- [ ] The new back-button tests have run once in Firefox and WebKit too, by hand in the e2e container. They are not added to the suite. The result is written under *Comments*.
- [ ] The existing e2e tests pass unchanged. A test may change only where it calls an htmx API that was renamed.
- [ ] The browser specs of the client script use the new event names and payloads. One case covers the spinner with two overlapping requests.
- [ ] `npm run verify` passes; coverage stays at or above 95% for all metrics.

## Comments

- Decisions grilled with the maintainer on 2026-12-25.
- A rough version of this ticket (new file, config in the head, `:inherited`, renamed events, headers kept) passed 220 of 220 e2e tests in a throwaway prototype on 2026-12-25.
- JSX allows one colon in an attribute name (`hx-boost:inherited`). The prototype used an object spread and did not try the direct form; pick the one that type-checks and reads best.
- Review of 2026-12-25 against the htmx 4.0.2 source added the spinner rule for overlapping requests, the forward step and the run in two more browsers. None of the three is measured.
