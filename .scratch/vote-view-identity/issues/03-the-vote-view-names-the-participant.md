# 03: The vote view names the Participant

Status: done

**What to build:** A Participant reads in the heading of the vote view whose Votes they are casting, "Availability of Anna Meier" / "Verfügbarkeit von Anna Meier", and finds Switch Participant beside that name instead of at the bottom of the view. A Player on a shared device, a Player who picked the wrong name and a visitor who typed a name that is already on the roster all see the name before their first tap. Read `.scratch/vote-view-identity/spec.md` first, all of it. The spec read the vote view before htmx 4 changed it: read the view again before you start.

**Blocked by:** 02 (Translation parameters are inserted as typed), and the htmx-4 integration branch on `main`.

- [x] An OpenSpec change holds two deltas. join-page: the requirement *Vote view* names the new heading, and the requirement *Calendar export and Switch Participant on the vote view* says that the control sits at the heading. participant-identity: a new requirement that the vote view names the Participant and offers Switch Participant beside the name, with the two limits (the name informs and does not verify; two teammates with one name share one Participant). The change is archived when this ticket is done.
- [x] The `h2` of the vote view names the Participant: "Availability of Anna Meier" in English, "Verfügbarkeit von Anna Meier" in German. French and Italian show the English text. The existing translation key of the heading takes the name as a parameter; no second key.
- [x] The name is the Player's stored name: a visitor who entered "anna meier" for the roster Player "Anna Meier" reads "Anna Meier".
- [x] Switch Participant comes after the heading and before the vote region, and exists once. The control at the bottom of the view is gone.
- [x] Switch Participant keeps its text, its bordered look and its behaviour: it opens the pick view, the device forgets the stored Participant, and the Votes already cast stay with the Participant left behind.
- [x] The control is on the heading's line where both fit and under the heading where they do not (German at 390 px), following the "section heading with its action" pattern of the UX guidelines.
- [x] Heading and control are outside the region a vote save replaces. After a save both are still there, and the answer to an HTMX save holds neither.
- [x] The view without any date carries the heading with the name and the control.
- [x] The Confirmed view of the join page is unchanged: no name, no Switch Participant.
- [x] Unchanged: the head (match-up, original date, Status), the tab title, the pick view, the direct jump of a device with a stored identity, and the "Votes saved" status.
- [x] A long name is shown in full on as many lines as it needs. A long name without spaces breaks. At 390 px the page does not scroll sideways, in English and in German. Nothing is cut or shortened.
- [x] A name with markup and with a `$` pattern appears in the heading as typed.
- [x] Without JavaScript the heading names the Participant and Switch Participant opens the pick view.
- [x] Tests at the vote step render: the heading in English and German; the order heading, control, vote region; the HTMX answer without heading and control; the view without dates; the name as typed; the Confirmed view. The two existing cases for the old heading and for the control below the vote region change with the behaviour.
- [x] e2e, through the join page object: a picked name is in the heading; a roster name entered in another letter case shows the roster's spelling; the heading still names the Participant after a save; Switch Participant leads to the pick view and the next pick is named; a device with a stored identity is named on opening the invitation link; a long name and a long name without spaces at 390 px. The view passes the accessibility matcher.
- [ ] The screenshot baselines of the vote view are regenerated once; no other baseline changes.
- [x] The `ux-reviewer` agent has reviewed the vote view.
- [x] The arc42 skill was consulted; a section is updated only if it names what changed.
- [x] `npm run verify` passes; coverage stays at or above 95% for all metrics.

## Comments

- Decisions grilled with the maintainer on 2026-12-25 (ticket 01).
- Not part of this ticket, see *Out of Scope* in the spec: a confirmation step for a typed roster name, a note on existing Votes, a name in "Votes saved", a length limit on Player names, and the device whose stored Player was removed.
- 2026-12-26, done. The baseline criterion stays open because it does not apply: the repo has no screenshot baseline of the vote view (`join.png` shows the pick view), and no other baseline changed.
- 2026-12-26, UX review, left open: the `h2` of the vote view is larger than the Organizer page's heading with an action, so in German the control wraps under the heading even at 1280 px. A smaller `h2` would need the "Vote summary" `h3` restyled too.
