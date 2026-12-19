# 15: Confirmed view lock-down

**What to build:** The user's answers to the questions ticket 14 left open. A Confirmed Postponement can't be changed by a stale tab or a hand-made request, and the Confirmed page drops what repeats or reads as pending.

**Blocked by:** 14.

**Status:** done

- [x] On a Confirmed Postponement the server rejects the Organizer's add-player, Hide/Show (proposed-date-visibility) and Delete requests with an error, following the existing pattern (domain guard like `canCreateProposedDates` → AppError/StateError → rendered into `#error-container`). Decide and note whether the Opponent Captain's equivalent actions are blocked too; block them only if they share the same domain operation (no layout changes on the opponent page).
- [x] In Confirmed the "Players" section is not rendered on the Organizer page ("Votes by player" already names everyone).
- [x] In Confirmed the "Other proposed dates" rows don't say "not accepted yet" (reads as pending): reworded to read final in both locales (e.g. "not accepted", keeping "angenommen" as the German term), or the line dropped if that reads better; the choice is noted.
- [x] Unit tests for the domain guard and handlers; component specs for the branches; e2e only where cheap (e.g. Players absent in Confirmed).

## Comments

- **Server lock:** new domain guard `canChangeDatesAndPlayers(status)` (`postponement.ts`, false in Confirmed). The edit handlers for add-player, Hide/Show and Delete call `requireChangesOpen` (`run-edit-command.ts`) first: 409 with `confirmed_changes_closed` ("Reopen the postponement to change proposed dates or players."), rendered by the existing `onError` path into `#error-container`, no save. The domain operations themselves are unchanged (`setVotable` is also used by the clash auto-deselect).
- **Opponent Captain:** their add-player calls the same `addPlayer`, so it is blocked too (409, `opponent_confirmed_players_closed`, no "Reopen" hint since they can't reopen). Their Remove player (`removePlayer`), Votable (`setOpponentVotable`) and Accepted (`setAccepted`) use other operations and stay open. Opponent page layout unchanged.
- **Players:** not rendered in Confirmed. `TeamSection`'s `readOnly` (ticket 14) had no use left and is gone again.
- **Wording:** reworded, not dropped: in Confirmed the history rows say "Opponent captain: not accepted" / "Gegner-Kapitän: nicht angenommen" (new key `opponent_state_not_accepted`); Voting keeps "not accepted yet". Kept because "accepted"/"hidden" stay on the other rows and dropping only one state would make the rows uneven.
- **Tests:** domain spec for the guard; handler specs (add-player, Delete of the confirmed and another date, Hide and Show → 409 without save; opponent add-player → 409); component specs (no Players in Confirmed, "not accepted" without "yet"); `organizer-confirmed.e2e.ts` checks the history wording and that "Players" is absent; `organizer-page.e2e.ts` single-column check skips "Players" in Confirmed. Baselines regenerated: `organizer-confirmed-{phone,desktop}` (only the closed "Players" summary is gone).
- **ux-reviewer, fixed:** shorter error wording in both locales; English opponent message now addresses "you".
- **Open points (ux-reviewer, outside this ticket):**
  - Opponent page in Confirmed still shows the add-player form (now always rejected) and the Remove buttons (still accepted). Follow-up: hide/disable the form in Confirmed; question for the user whether removing players should be locked as well.
  - `confirmed_date_creation_closed` has the same stiff wording ("to voting", de "zuerst … für die Abstimmung"); the German Reopen button says "Wieder eröffnen" while messages say "wieder öffnen" (suggestion: "Wieder öffnen"). Not touched, ticket 11 is editing German wording in parallel.
  - Reviewer asks whether the "not accepted" line should be dropped from history rows altogether (guidelines: show exceptions, not the normal state); kept per the user's "reword".
