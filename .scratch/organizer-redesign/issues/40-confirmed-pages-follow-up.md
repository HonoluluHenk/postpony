# 40: Confirmed pages follow-up: head with venue and votes, Opponent page

**What to build:** The decisions of grilling ticket 30 (see its `## Answer`). Two parts that touch the same files, so one ticket. (1) The confirmed head, shared by the Organizer and Opponent Captain pages, gains the venue of the confirmed date and the team's votes on that date by name, always in view. (2) The Opponent Captain page gets its calendar export in Confirmed, the status in the head's meta line, no roster section in Confirmed, and the Organizer page's styles in Voting too.

The prototype is the reference for the look: branch `prototype/opponent-confirmed` (commit `c6d4250`). Check it out in a worktree, run `npm run dev`, open `/prototype-30/seed`; the default view is the decided state. It is throwaway code (no tests, flags threaded through the view context): rebuild each part properly, don't cherry-pick it.

Domain terms: Opponent Captain, Organizer, Proposed Date, Postponement (`GLOSSARY.md`).

**Blocked by:** None

**Status:** ready-for-agent

Confirmed head, both pages (one shared component each, no copies):

- [ ] Under the match-up, one line names the venue of the confirmed date: full name, address, postal code and city, built by the helper the calendar export uses for LOCATION (`venueLine`, `src/lib/ical.ts`, moved where both can reach it). The icon is decorative. No line when the venue does not resolve.
- [ ] Under the venue, the team's votes on the confirmed date by name: one player per line with the vote dot, the name and the vote word, and "(not joined)" where it applies today. Always visible: no disclosure, no dot summary row, no "N/M voted" count. The list has an accessible name; the dot is hidden from assistive tech, the vote word is real text.
- [ ] Organizer page: the list shows the Organizer's own team only and replaces the head's expandable dot row. The date rows keep their expandable dots; "Votes by player" is unchanged.
- [ ] Opponent page: the list shows the Opponent Captain's team and replaces the text tally in the head. The date rows keep their text tally.
- [ ] Head order: `h1` (confirmed date), match-up, venue, votes, meta line.

Opponent Captain page:

- [ ] Confirmed: the head ends with the shared meta line (`HeadMeta`): "Originally …", the status chip, the reopen count. The separate status card is not rendered in Confirmed. Voting keeps its status card and its team-name `h1`. A stale tab still gets the right head after the next swap (the head is re-sent out of band, as today).
- [ ] Confirmed: the calendar export is the page's only filled button, in its own block under "How it works", shown under the same condition as the Organizer page's Confirmed export.
- [ ] `GET /opponent/:id/calendar.ics`: guarded like the page (`requireOpponentCaptain`: 403 without or with a wrong password, 404 for an unknown id). The file holds only the confirmed date. Its link leads to the Opponent Captain's team's join page (`/join/:id/:team?token=…`), never to a password-protected page. It reuses `buildIcal`. No page links to the route outside Confirmed; there it refuses with the app's state error.
- [ ] Confirmed: the roster section is not rendered. The team's invite link (with its copy button) sits in a "Sharing links" section (`sharing_links`), with the Organizer page's markup. The Voting roster is unchanged.
- [ ] Voting and Confirmed: the page uses the Organizer page's surface (`.organizer-page`: condensed tabular date numerals, body size) and section styles (grid gap, section heading size), shared, not copied. In Voting the `h1` clearly leads the `h2`s.
- [ ] Unchanged by decision: "How it works" in both statuses; the history rows in "Other proposed dates" (chips as in Voting, closed disclosure, no row actions).

Checks:

- [ ] Component specs for the head (venue line and its fallback, votes list on both pages, meta line), the Confirmed view (export block, no roster, sharing link) and the Voting classes. Handler specs for the new route: 403, 404, confirmed date only, the link target, refusal outside Confirmed.
- [ ] e2e, as the user or a screen reader perceives it (by role and name): on both Confirmed pages the venue and each player's vote are visible without opening anything; on the Opponent page the export is the only filled button and downloads a file, no roster heading exists, the sharing link is there; Opponent Voting at 1280 and 390 px. axe passes.
- [ ] Only the affected baselines are regenerated and looked at (the Organizer Confirmed head changes).
- [ ] The ux-reviewer has checked the Opponent page (Voting and Confirmed) and the Organizer page (Confirmed) at 1280 and 390 px, en and de.
- [ ] `docs/ux-guidelines.md` (Head pattern: venue and votes by name in Confirmed) and the matching arc42 sections are updated.
