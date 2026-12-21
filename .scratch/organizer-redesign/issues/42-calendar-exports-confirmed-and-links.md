# 42: Calendar exports: confirmed date only, working links

**What to build:** Two decisions of grilling ticket 30 (see its `## Answer`, "Calendar exports"), both found while building its prototype.

1. **The players' export in Confirmed.** `GET /join/:id/:team/calendar.ics` still holds every Proposed Date with vote links once the Postponement is Confirmed, although the join page's Confirmed view offers it as the result. In Confirmed it holds only the confirmed date, without vote links, as the Organizer export already does.
2. **The link inside the files.** Every export carries a link to `/edit/<id>` without a password: as the "Open the postponement" link of the Organizer export, and as a line in the plain-text description of every export, the players' one included. That page answers 403 without the Organizer password (`edit-handlers.spec.ts`, "a bare edit GET without the password is refused with a 403"), so the link never works. Rule decided: each export links to the join page of the team it was exported for, never to a password-protected page. The Opponent Captain's export (ticket 40) is built to this rule already.

Decided with the risk named: the Organizer export route (`GET /edit/:id/calendar.ics`) stays without a password, although its file will then carry the Organizer team's invitation token, so the Postponement id alone yields that token. The user accepted this ("keep it open, with the join link").

**Blocked by:** 40

**Status:** done

- [x] Players' export in Confirmed: one event, the confirmed date, no vote links. Outside Confirmed the file is unchanged apart from the link below.
- [x] No export file contains a link to `/edit/<id>`, in the plain-text description or the HTML description.
- [x] Organizer export: the link leads to the Organizer team's join page (`/join/:id/:team?token=…`). The route stays without a password.
- [x] Players' export: the link leads to that team's join page (in Voting the poll link it has today).
- [x] The Opponent Captain's export (ticket 40) follows the same rule through the same code path.
- [x] The comment in `src/routes/edit/id/ical-get.ts` about the edit page's "public-read model" is corrected: the page needs the Organizer password, the export does not.
- [x] Specs for `buildIcal` (no `/edit/` link, the join link per team, confirmed-only for the players' export) and handler specs for the three routes. The existing expectation that the Organizer export stays byte-identical changes with this ticket.
- [x] e2e on the join page's Confirmed view: the downloaded file holds one event, the confirmed date.
- [x] arc42 sections for the export routes are updated.

Seen on the way, not in scope (for the user to decide): the event summary is hard-coded German ("Verschiebung: …") and the description's "Original match:" is hard-coded English, in every locale. Fixed after the ticket, as the user decided: the summary names the two teams ("Verschiebung: Thun vs Ostermundigen" / "Postponement: …"), and the first description line uses click-tt's wording ("Ursprünglicher Termin: …" / "Original Date: …"), both in the downloader's language.
