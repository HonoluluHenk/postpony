# 40: Confirmed pages follow-up: head with venue and votes, Opponent page

**What to build:** The decisions of grilling ticket 30 (see its `## Answer`). Two parts that touch the same files, so one ticket. (1) The confirmed head, shared by the Organizer and Opponent Captain pages, gains the venue of the confirmed date and the team's votes on that date by name, always in view. (2) The Opponent Captain page gets its calendar export in Confirmed, the status in the head's meta line, no roster section in Confirmed, and the Organizer page's styles in Voting too.

The prototype is the reference for the look: branch `prototype/opponent-confirmed` (commit `c6d4250`). Check it out in a worktree, run `npm run dev`, open `/prototype-30/seed`; the default view is the decided state. It is throwaway code (no tests, flags threaded through the view context): rebuild each part properly, don't cherry-pick it.

Domain terms: Opponent Captain, Organizer, Proposed Date, Postponement (`GLOSSARY.md`).

**Blocked by:** None

**Status:** done

Confirmed head, both pages (one shared component each, no copies):

- [x] Under the match-up, one line names the venue of the confirmed date: full name, address, postal code and city, built by the helper the calendar export uses for LOCATION (`venueLine`, `src/lib/ical.ts`, moved where both can reach it). The icon is decorative. No line when the venue does not resolve.
- [x] Under the venue, the team's votes on the confirmed date by name: one player per line with the vote dot, the name and the vote word, and "(not joined)" where it applies today. Always visible: no disclosure, no dot summary row, no "N/M voted" count. The list has an accessible name; the dot is hidden from assistive tech, the vote word is real text.
- [x] Organizer page: the list shows the Organizer's own team only and replaces the head's expandable dot row. The date rows keep their expandable dots; "Votes by player" is unchanged.
- [x] Opponent page: the list shows the Opponent Captain's team and replaces the text tally in the head. The date rows keep their text tally.
- [x] Head order: `h1` (confirmed date), match-up, venue, votes, meta line.

Opponent Captain page:

- [x] Confirmed: the head ends with the shared meta line (`HeadMeta`): "Originally …", the status chip, the reopen count. The separate status card is not rendered in Confirmed. Voting keeps its status card and its team-name `h1`. A stale tab still gets the right head after the next swap (the head is re-sent out of band, as today).
- [x] Confirmed: the calendar export is the page's only filled button, in its own block under "How it works", shown under the same condition as the Organizer page's Confirmed export.
- [x] `GET /opponent/:id/calendar.ics`: guarded like the page (`requireOpponentCaptain`: 403 without or with a wrong password, 404 for an unknown id). The file holds only the confirmed date. Its link leads to the Opponent Captain's team's join page (`/join/:id/:team?token=…`), never to a password-protected page. It reuses `buildIcal`. No page links to the route outside Confirmed; there it refuses with the app's state error.
- [x] Confirmed: the roster section is not rendered. The team's invite link (with its copy button) sits in a "Sharing links" section (`sharing_links`), with the Organizer page's markup. The Voting roster is unchanged.
- [x] Voting and Confirmed: the page uses the Organizer page's surface (`.organizer-page`: condensed tabular date numerals, body size) and section styles (grid gap, section heading size), shared, not copied. In Voting the `h1` clearly leads the `h2`s.
- [x] Unchanged by decision: "How it works" in both statuses; the history rows in "Other proposed dates" (chips as in Voting, closed disclosure, no row actions).

Checks:

- [x] Component specs for the head (venue line and its fallback, votes list on both pages, meta line), the Confirmed view (export block, no roster, sharing link) and the Voting classes. Handler specs for the new route: 403, 404, confirmed date only, the link target, refusal outside Confirmed.
- [x] e2e, as the user or a screen reader perceives it (by role and name): on both Confirmed pages the venue and each player's vote are visible without opening anything; on the Opponent page the export is the only filled button and downloads a file, no roster heading exists, the sharing link is there; Opponent Voting at 1280 and 390 px. axe passes.
- [x] Only the affected baselines are regenerated and looked at (the Organizer Confirmed head changes).
- [x] The ux-reviewer has checked the Opponent page (Voting and Confirmed) and the Organizer page (Confirmed) at 1280 and 390 px, en and de.
- [x] `docs/ux-guidelines.md` (Head pattern: venue and votes by name in Confirmed) and the matching arc42 sections are updated.

## Comments

2026-12-20 (implementation):
- **Shared head:** `HeadVenue` and `HeadVotes` (`src/routes/partials/match-head.tsx`) sit between `HeadTitle` and `HeadMeta` in `EditHead` and `OpponentHead`. `venueLine` moved from `ical.ts` to `src/lib/venues.ts`. The list markup is one component, `VoteNames` (`proposed-dates-section.tsx`): the body of a date row's vote dots and, with its accessible name, the head's list ("Your team votes" / "Votes team Thun"). A team without players renders no list.
- **Opponent page, Confirmed:** `OpponentHead` ends with `HeadMeta`; the status card is rendered only while there is no confirmed head (so a Confirmed Postponement whose confirmed date is gone still shows its status). No roster section; the team's link sits under "Sharing links" through the new shared partial `SharingLinks` (`src/routes/partials/sharing-links.tsx`), which the Organizer page now uses too. The export block leads `#opponent-view`, under "How it works", shown while the confirmed date is votable.
- **Route:** `GET /opponent/:id/calendar.ics` (`src/routes/opponent/ical-get.ts`). Outside Confirmed, or when the confirmed date is gone or hidden (the page's own condition for the link), it answers `StateError` 404 with the new key `calendar_export_needs_confirmed` (en, de). `buildIcal` takes the link target as a discriminated union, `link: {kind: 'edit'} | {kind: 'joinPage', team} | {kind: 'poll', team, token, playerId?, labels}`; `joinPage` points `URL:`, the plain-text line and the HTML link at `/join/:id/:team?token=…` and emits no vote links. `confirmedDateOnly` (`ical.ts`) is shared with the Organizer export. Ticket 42 can pass `joinPage` from the Organizer's handler and change the plain-text line of `poll`. The link's anchor text is `ical_open_edit` ("Open the postponement").
- **Voting styles:** the page content sits in `.organizer-page`; `#opponent-view` is `.edit-grid.opponent-grid` in every status; the roster and the dates section carry `.edit-section` (the dates also `.dates-list`). No CSS was copied.
- **New helpers:** `joinPageUrl(baseUrl, session, team)` (`postponement.ts`) is the one place that builds a join-page link, token encoded; the Organizer page, the Opponent page and `buildIcal` use it. `confirmedDate(session)` moved from the head partial to `postponement.ts`.
- **Tests:** component specs (`edit-page.spec.tsx`, `opponent-page.spec.tsx`, `render-opponent.spec.ts`), handler specs (`opponent/ical-get.spec.ts`: 404, 403 without and with a wrong password, confirmed date only, link target for both sides, refusal while Voting and with the confirmed date gone; `opponent-handlers.spec.ts`: the out-of-band head carries the status), `ical.spec.ts`, `venues.spec.ts`, `postponement.spec.ts`. e2e: `opponent-captain.e2e.ts` (venue and each named player's vote in view, no roster heading, sharing link, export as the only filled button at 390 and 1280 px with a real download and the file's content, 403 and 404 of the route, Voting at 1280 and 390 px, the stale tab's status) and `organizer-confirmed.e2e.ts` (venue, "Your team votes" by name). `npm run verify` is green: 1504 unit tests, 197 e2e.
- **Baselines:** `npm run e2e-baseline` changed only `organizer-confirmed-desktop` and `organizer-confirmed-phone`; both looked at. The Opponent page still has no baseline.
- **ux-reviewer** (Opponent Voting and Confirmed, Organizer Confirmed, 390/1280, en/de, all 12 looked at): two findings fixed. At 390 px a player's name and vote word wrapped as two ragged columns, and a name of about 24 characters without a break widened the list past the page; each line is now one text run that hangs beside its dot (`.vote-dots-list`, also in the date rows). Looked at again at both widths, en and de. axe: 0 violations on all three pages.
- **Glossary:** "iCal Export" now names the opponent endpoint.
- **Not done:** the IDE formatter does not reach files under `worktrees/`, and the command-line formatter does not run while the IDE is open, so the touched files are not IDE-reformatted. ESLint passes.
- **Open, for the user (out of scope):**
  - Reviewer finding, older than this ticket: in a stale Opponent tab a refused change (409, "The postponement is confirmed: …") shows nothing. `shouldSwapErrorBody` (`src/public/assets/js/ui.js`) returns false for a body that holds only out-of-band elements, and htmx then skips the out-of-band part too, so `#error-container` stays empty and the status card keeps saying "Voting". A GET swap (sort) does bring the Confirmed head. This breaks "What a status locks, the server refuses too" (the stale tab gets no error) and likely affects every out-of-band-only error. Worth its own ticket.
  - Reviewer nit, Opponent Voting: the status card sits 16 px under "How it works" and 32 px above the roster, so it reads as the last line of the instructions. Moving it is a layout change; the Voting head stays until the Opponent page's redesign (ticket 30).
  - Reviewer nit, Opponent Voting: the copy button is named "Copy to clipboard", in Confirmed "Copy to clipboard · My team invitation link (Thun)". The Voting roster is unchanged by decision.
  - Reviewer question: the Opponent's Voting view has no filled button (its next step is ticking "Accepted"); checklist item 1 asks for one.
  - Reviewer question: on the Organizer's Confirmed head nothing visible says the list is the Organizer's own team; only the accessible name does.
  - Reviewer nits, not from this ticket: "So funktioniert's" mixes "Team" and "Mannschaft"; the Organizer page's tab title uses US date order in German.
  - arc42 §11.2 has a new row for the `/edit/:id` links in the other two exports (open, ticket 42).

2026-12-20 (code review, fixes on top):
- **Standards:** the export's three link modes were told apart by which optional options were set (`token`, `team`, `labels`), and a `token` without `team` fell back to the Organizer page link. Now a discriminated union (`IcalLink`), resolved once per event. `confirmedDate` was a domain query in a view partial and `confirmedDateOnly` restated it; both now sit on the domain module. The join-page link was built in three places, one of them encoding the token; now `joinPageUrl`. New builders `aConfirmedSession` and `aVenue` (`builders.ts`, with their specs) replace hand-built Confirmed setups in the new specs. e2e: the refused export is asserted on the alert, sizes with retrying `toHaveCSS`, the history tally by its text; the download test no longer re-fetches the file (the handler spec proves its content).
- **Spec:** the route answered an empty file for a hidden confirmed date (unreachable through today's rules); it now refuses as the page does. The Organizer e2e shows a cast vote ("Hanna Yes") in the head, not only a player who never joined. The votes list carries `role="list"`: WebKit drops the semantics of a list without markers, and its name with them (not tested in Safari).
- **Left as is:** `OpponentView` still branches on status inline (a Voting/Confirmed split is the Opponent redesign's job); `VoteNames`, `ExportCalendarLink` and `datePartsLine` stay in the edit feature's file although three features import them; the opponent export's link text reuses the key `ical_open_edit` ("Open the postponement"); the head restyle of `.vote-dots-list` also applies to the opened lists in the date rows, on purpose (same wrap defect there).
- **Stale tab (spec review):** with a single Proposed Date the Voting view has no sort control, so a stale Opponent tab has no GET swap that brings the Confirmed head, and its refused POSTs show nothing (the `ui.js` point above). Same follow-up ticket.
