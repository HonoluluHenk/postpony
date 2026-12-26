# 10: A link or a new sort order that gets no answer says so

Status: ready-for-agent

**What to build:** When a user follows a link inside the app or changes the sort order of the dates, and the request gets no answer (connection lost, or 60 seconds without one), the page says that it could not be loaded. Today the spinner goes away, the page stays as it is, and nothing is said.

**Decided by the maintainer on 2026-12-26:** a text of its own, because nothing was to be saved: "The page could not be loaded. Check your connection and try again." / "Die Seite konnte nicht geladen werden. Prüfe deine Verbindung und versuche es nochmals."

**Where it is today:** `initChangeNotSaved` (`src/public/assets/js/ui.js`) shows the message for a failed change and leaves out every `GET`. The text comes from a `<template>` in the layout (`ChangeNotSavedTemplate`, `src/routes/partials/error-container.tsx`).

**Blocked by:** None. `06-webkit-tap-misses-after-refused-vote.md` is about the error container this message uses.

- [ ] After a lost connection and after a timeout, a followed link and a new sort order show the message in the error container.
- [ ] A failed change still shows "Your change was not saved. …", not this text.
- [ ] Leaving the page, and a request that a newer one replaced, show no message.
- [ ] The next page or sort order that loads removes the message.
- [ ] After a failed sort, the selected sort option matches the order the list shows.
- [ ] The text comes from the locale files in both languages.
- [ ] One e2e test for a link and one for the sort order.
- [ ] The `ux-reviewer` agent has reviewed the message.

## Comments

- Found on 2026-12-26 while working on `04-failed-save-shows-no-error.md`. That the page stays silent was checked for links in Chromium, Firefox and WebKit.
- The sort option after a failed sort is not checked yet: whether it shows the new order over the old list is a guess.
