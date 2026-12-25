# 02: Back and Forward show the right page while a page still loads

Status: needs-triage

**What to build:** When a user presses Back and then Forward (or Back twice) before the first page has finished loading, the page that ends up on the screen matches the address bar. Today the second step can change the URL and leave the other page in place, until the user reloads.

**Seen on:** The back-button e2e tests (`e2e-tests/back-button.e2e.ts`) in Chromium, in the e2e container (2026-12-25 and 2026-12-26): 14 of 120 runs failed. Nobody has seen it by hand. A slow network makes the time window longer.

**Reproduce:** Between two entries that htmx pushed, go back and then forward at once, before the page has loaded. The tests hide it now: their helper `expectFullPage` waits for the page's `load` event before the next step. With that wait, 0 of 200 runs failed.

**Cause (read from the htmx 4.0.2 source, supported by those runs):** With history `reload`, a Back step loads the page again. A step between two entries of the same document does not load anything by itself: htmx has to notice it and reload. htmx registers its listener (`navigate` or `popstate`) only at `DOMContentLoaded`. A step before that has no listener.

**Not checked:** Whether htmx 1.9.12 had the same gap, and how Firefox and WebKit behave.

**Options for triage, none tested:**

- Accept it as a limit of htmx, and record it in the htmx 4 ADR.
- A small script in the page head covers the time until htmx listens, and reloads the page on such a step.
- Report it to the htmx project and wait for a fix.

**Blocked by:** `.scratch/htmx-4/issues/04-docs-and-project-guidance.md`, so that the fix lands on the finished migration.

If it is fixed here:

- [ ] An e2e test holds back the page load, steps back and then forward, and sees the page that the URL names. It fails without the fix.
- [ ] The wait in `expectFullPage` is removed, and the back-button tests pass 100 runs in a row.
- [ ] A step after the page has loaded reloads once, not twice.
- [ ] Checked once by hand in Firefox and WebKit. The result is written under *Comments*.

## Comments

- Found on 2026-12-26 while working on `.scratch/htmx-4/issues/07-second-regions-as-hx-partial.md`. The gap came to light with ticket 01's tests, not with the move to `<hx-partial>`.
