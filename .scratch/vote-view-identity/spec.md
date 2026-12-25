# vote-view-identity: the vote view names the Participant

Status: ready-for-agent

Blocked by: the htmx-4 integration branch on `main` (maintainer decision, 2026-12-25). The visible change (ticket 03) does not start before. Ticket 02, the literal insert of translation parameters, is free of the block and can start at once.

Decisions grilled with the maintainer on 2026-12-25 (ticket 01 of this folder). The facts under *Problem Statement* were read from the code and the specs on `main` that day.

## Problem Statement

A Participant never sees whose Votes they are casting. The vote view is headed "Your availability" and names nobody. Its only hint is the Switch Participant control, "Not you? Vote as someone else", and that control is the last element of the view, below the vote summary.

Three ways lead to voting as someone else without notice:

- **A shared device.** A device that already holds a Participant identity for the team goes straight to the vote view. The next person who opens the invitation link on it votes as the Participant stored there.
- **A wrong pick.** A visitor who selects the wrong name in the pick view reaches a vote view that looks the same for every Player.
- **A typed roster name.** A visitor who enters a name that a Player of the team already carries, ignoring letter case and surrounding spaces, joins as that Player. Nothing says so.

A change of a vote option is saved at once. The first tap therefore changes the Votes of whoever the device votes as, and the control that would have corrected it comes after the dates.

## Solution

The heading of the vote view names the Participant: "Availability of Anna Meier", in German "Verfügbarkeit von Anna Meier". It replaces "Your availability".

Switch Participant moves from the bottom of the view to that heading. Its text and its look stay as they are. The name is the first thing a Participant reads in the view, the way out is beside it, and both are there before the first tap and after every save.

The name is always shown in full, on as many lines as it needs.

Nothing else is added: no step between the pick view and the vote view, no stop for a device that returns, no further line of text.

## User Stories

1. As a Participant, I want the vote view to name the Player I vote as, so that I know whose Votes I change.
2. As a Player on a shared device, I want to read the stored Participant's name before my first tap, so that I do not change someone else's Votes.
3. As a Player who selected the wrong name in the pick view, I want to see that name on the next view, so that I notice the mistake at once.
4. As a visitor who entered a name that is already on the roster, I want to see the roster's spelling of the Player I joined as, so that I know I joined an existing Player.
5. As a Player who reads another person's name in the heading, I want Switch Participant beside that name, so that I can correct it before I vote.
6. As a Participant who uses Switch Participant, I want the pick view to open and my device to forget the stored Participant, so that I can join as myself.
7. As a Participant who was switched away from, I want my Votes to stay as they are, so that the other person's correction costs me nothing.
8. As a Participant who returns on my own phone, I want to land on the vote view directly, so that I pay no extra click for a case that is not mine.
9. As a visitor who enters my name, I want no question in between, so that joining stays one step.
10. As a Participant, I want the name to stay in view after a Vote is saved, so that I still know whose Votes these are.
11. As a Participant who voted through a one-click link from the calendar feed, I want the page that opens to name me, so that I see whose Vote was cast.
12. As a Participant whose team's poll holds no date yet, I want the heading to name me and Switch Participant to be there, so that I can correct the identity before dates arrive.
13. As a Participant who already voted, I want my earlier choices shown as selected under my name and no further note, so that the view stays short.
14. As a Participant, I want no new line of text above the dates, so that the first date stays near the top of my phone.
15. As a screen-reader user, I want the Participant's name in the heading, so that I hear it when I list the headings or read into the view.
16. As a screen-reader user, I want "Votes saved" to stay as short as it is, so that I do not hear a name again on every save.
17. As a keyboard user, I want to reach Switch Participant before the vote form, so that I can correct the identity before I change a Vote.
18. As a phone user at 390 px, I want a long name shown in full on several lines, so that I never have to guess the end of a name.
19. As a phone user, I want a long name without spaces to break, so that the page does not scroll sideways.
20. As a reader of the German page, I want the heading to read "Verfügbarkeit von Anna Meier" and the control to move under it when both do not fit on one line, so that neither is cut.
21. As a reader of the French or Italian page, I want the English wording, so that the view behaves like every other text of those locales (ADR-0016).
22. As a Player whose name holds characters such as `<`, `&` or `$`, I want it shown exactly as I typed it, so that the heading shows my name and nothing else.
23. As a Participant without JavaScript, I want the heading to name me and Switch Participant to open the pick view, so that the view tells me the same thing.
24. As a Player who opens the invitation link after the date is Confirmed, I want the result view unchanged, so that it stays about the result.
25. As the maintainer, I want the join-page and participant-identity specs to say what the vote view shows about the Participant, so that the rule outlives this change.
26. As the maintainer, I want the two cases this change does not solve (two teammates with one name, a Player who lies about who they are) written down as known limits, so that nobody takes the heading for a check of identity.
27. As a reviewer, I want the change reviewed against the UX guidelines, so that the heading and its action follow the pattern the Organizer page uses.

## Implementation Decisions

### The heading

- The vote view's `h2` names the Participant. English: "Availability of Anna Meier". German: "Verfügbarkeit von Anna Meier". The wording avoids the English possessive, which goes wrong on names that end in "s".
- The existing translation key of the heading takes the name as a parameter. No second key. French and Italian reuse the English text.
- The name shown is the Player's stored name, in the roster's spelling, not what the visitor typed.
- The vote view receives the Participant's name beside the id it already receives. The handlers already hold the resolved Player; no new lookup.
- The head of the page (the match-up as `h1`, the original date, the Status) and the tab title do not change. Identity is not a fact about the Match, so it does not go into the meta line.

### Switch Participant

- The control moves into the view's heading area, after the `h2`, following the "section heading with its action" pattern of the UX guidelines: on the heading's line when both fit, under it when they do not.
- Its text ("Not you? Vote as someone else" / "Nicht du? Als jemand anderes abstimmen"), its bordered look, its target and the way it drops the device's stored identity do not change.
- The control at the bottom of the view is removed. The view has one Switch Participant, not two.
- Heading and control stay outside the region that a vote save swaps. A save therefore leaves them untouched, and the answer to a save contains neither.
- Document order is heading, Switch Participant, then the vote region. Keyboard focus reaches the control before the form.

### Long names

- The heading shows the full name and wraps. No ellipsis, no shortening, no limit on lines.
- A name without a place to break is broken anywhere, so the page never scrolls sideways at 390 px. This is a style rule on the heading; the CSS conventions of the project decide where it lives.

### The name is inserted as text

- The translation function inserts parameters with a plain string replace, which reads `$&`, `$1` and similar in the value as replacement patterns. A Player name is typed by a visitor, so the parameter must be inserted literally. This is fixed in the translation function, for every caller.
- HTML escaping stays where it is: the view renders the translated string as text. The build proves that a name with markup reaches the page escaped.

### What does not change

- The pick view, the register step and the rule that a typed roster name joins as that Player.
- The direct jump to the vote view for a device with a stored identity.
- Where and how the identity is stored (ADR-0013).
- The "Votes saved" status.
- The Confirmed view of the join page: it names nobody and offers no Switch Participant.

### Specs and docs

- One OpenSpec change with two deltas. join-page: the "Vote view" requirement gets the new heading, and the requirement "Calendar export and Switch Participant on the vote view" says where the control sits. participant-identity: a new requirement that the vote view names the Participant and offers Switch Participant beside the name.
- The limits go into participant-identity as well: the name informs and does not verify (ADR-0002, ADR-0013), and two teammates with one name share one Participant (ADR-0033 allows one name per team).
- `GLOSSARY.md` keeps its entry for Switch Participant unchanged. No ADR: nothing here is hard to reverse.
- No route, module or dependency is added, so arc42 most likely needs no edit; the implementer checks with the arc42 skill.

## Testing Decisions

A good test here asserts what a Participant or a screen reader perceives: a heading with its level and its name, a link with its name, the order of the two and of the form in the document. It does not assert class names, ids or the shape of the component tree.

Three seams, all of them existing:

1. **The vote step render**, through an app with a seeded Postponement, as the vote view spec does today. Prior art in that spec: the case that leads the section with "Your availability" (and its German twin), the case that places Switch Participant below the vote region, the case that leaves it out of the HTMX answer, and the case that shows none once Confirmed. The first two change with this work; the last two must stay green. New cases at this seam:
   - the heading names the Participant, in English and in German;
   - Switch Participant comes after the heading and before the vote region, exactly once;
   - the answer to a vote save holds neither the heading nor the control;
   - the view without any date carries both;
   - a name with markup and a `$` pattern appears in the heading as typed;
   - the Confirmed view carries no name and no control.
2. **The join flow in the browser**, through the join page object, as the join voting e2e does today. The page object's locator for Switch Participant stays valid, because the control keeps its name. Cases:
   - happy path: a visitor picks a name and the heading names that Participant;
   - a visitor enters a roster name in another letter case and the heading shows the roster's spelling;
   - after a Vote is saved the heading still names the Participant;
   - Switch Participant opens the pick view, and after picking another name the heading names the other Participant;
   - a device that holds a stored identity opens the invitation link and the heading names the stored Participant;
   - at 390 px a long name, and a long name without spaces, are shown in full and the page does not scroll sideways (prior art: the responsive and viewport specs);
   - the view passes the accessibility matcher.
3. **The translation function**, in its own spec: a parameter that holds `$&` is inserted literally.

The screenshot baselines of the vote view change and are regenerated once. Coverage stays at or above 95% for all metrics. The `ux-reviewer` agent reviews the view before the work counts as done.

## Out of Scope

- A confirmation step when a typed name is already on the roster. It helps nobody: the person who typed their own name says yes, and so does a second person with the same name.
- A stop between the invitation link and the vote view for a device with a stored identity.
- A note that the Participant has already voted, and a name in the "Votes saved" status.
- Naming the Participant in the Confirmed view. No Vote can change there.
- Two teammates with the same name. They share one Participant; the second one, or the captain, has to choose a distinct name. The page says nothing about it. Accepted as a known limit.
- Any check of identity. There is no account and no proof (ADR-0002, ADR-0013).
- A length limit on Player names. None exists in any form or on the server. It is input validation and belongs to the forms; to be filed as its own issue.
- A device whose stored Player was removed by a captain. Read from the code, not reproduced: the vote view redirects to the pick view, whose script redirects back with the same stored id. To be reproduced and filed as its own bug.

## Further Notes

- **Order of work.** This work starts after the htmx-4 integration branch is on `main` (maintainer decision, 2026-12-25). The htmx-4 tickets change the same vote view (Set all as its own form, votes saved through htmx attributes), so starting earlier means a merge in that view. The facts this spec read from the code predate htmx 4: the implementer reads the vote view again before starting. split-handler-specs also waits for htmx 4 and moves the join specs; the order between it and this work is open.
- **Size.** Two tickets. Ticket 02 is the prefactor: translation parameters are inserted literally. Ticket 03 is the one vertical slice of the visible change: heading text with its parameter, the moved control, the wrap rule, two spec deltas, tests, baselines.
- **Removal test.** The vote view spec holds a removal test for the view's texts. The heading replaces a heading and the control only moves, so the view gains no element.
