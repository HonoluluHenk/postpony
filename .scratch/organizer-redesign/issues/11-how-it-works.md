# 11: "How it works": status default and remembered choice

**What to build:** "How it works" sits at the top of the Organizer's page. It is open for a new Postponement, closed once voting has started, and the page remembers when the Organizer opens or closes it themselves.

**Blocked by:** 10.

**Status:** ready-for-agent

- [ ] "How it works" renders under the bookmark line as a native disclosure in every status.
- [ ] The server renders it open in Draft and closed in Voting and Confirmed.
- [ ] When the Organizer toggles it, the choice is stored per browser, one key for all Postponements, and wins over the status default on later visits.
- [ ] Without JavaScript the status default applies and the page works.
- [ ] The sort tip and the Confirmed sentence that restate what the page already shows are removed; the steps use the new wording.
- [ ] A Vitest browser spec covers default by status, stored choice wins, and survival across reload.
- [ ] E2E asserts the default state in Draft and in Voting.
