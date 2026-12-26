# 10: A link or a new sort order that gets no answer says so

Status: done

**What to build:** When a user follows a link inside the app or changes the sort order of the dates, and the request gets no answer (connection lost, or 60 seconds without one), the page says that it could not be loaded. Today the spinner goes away, the page stays as it is, and nothing is said.

**Decided by the maintainer on 2026-12-26:** a text of its own, because nothing was to be saved: "The page could not be loaded. Check your connection and try again." / "Die Seite konnte nicht geladen werden. Prüfe deine Verbindung und versuche es nochmals."

**Where it is today:** `initChangeNotSaved` (`src/public/assets/js/ui.js`) shows the message for a failed change and leaves out every `GET`. The text comes from a `<template>` in the layout (`ChangeNotSavedTemplate`, `src/routes/partials/error-container.tsx`).

**Blocked by:** None. `06-webkit-tap-misses-after-refused-vote.md` is about the error container this message uses.

- [x] After a lost connection and after a timeout, a followed link and a new sort order show the message in the error container.
- [x] A failed change still shows "Your change was not saved. …", not this text.
- [x] Leaving the page, and a request that a newer one replaced, show no message.
- [x] The next page or sort order that loads removes the message.
- [x] After a failed sort, the selected sort option matches the order the list shows.
- [x] The text comes from the locale files in both languages.
- [x] One e2e test for a link and one for the sort order.
- [x] The `ux-reviewer` agent has reviewed the message.

## Comments

- Found on 2026-12-26 while working on `04-failed-save-shows-no-error.md`. That the page stays silent was checked for links in Chromium, Firefox and WebKit.
- The sort option after a failed sort is not checked yet: whether it shows the new order over the old list is a guess.
- 2026-12-26, implemented. `initChangeNotSaved` is now `initNoAnswerMessage` (`ui.js`), and `ChangeNotSavedTemplate` is `NoAnswerTemplates`: one listener, two templates. The guess about the sort option was right: it showed the new order over the old list. `resyncSortRadios` now runs after a failed link or sort.
- Focus in the sort control goes back with the selection (UX review): from an option that is not selected, the same arrow key did not try again, in WebKit never.
- htmx does not abort a link or sort order when the user chooses another one: each has its own queue. The script counts only the newest one, so an older one that fails later shows nothing.
- The message goes away with the next page or sort order without new code: those answers already clear the error container.
- Checked in Chromium, Firefox and WebKit, 20 times each. Leaving the page while a link loads was checked once in each. The timeout is tested with 0.5 and 2 seconds in place of htmx's 60. No real screen reader and no real Safari was used.
- Open, older than this ticket (UX review): after a sort that loads, focus is lost on the Opponent Captain page and goes to the "Proposed dates" heading on the Organizer page, because the sort options have no `id`. In Playwright's WebKit a sort option shows no focus ring.
