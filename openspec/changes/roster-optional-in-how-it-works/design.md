# Design

## Context

Both step lists are plain locale strings. The opponent page builds its list from `workflow_opponent_step1..4` (`src/routes/opponent/opponent.tsx`); the organizer page from `workflow_organizer_step1..5` (`OrganizerWorkflowInstructions` in `src/routes/partials/workflow-instructions.tsx`). The join page already adds a typed-in name as a new Player of the team (join-page, "New name"). See proposal.md for why.

## Goals / Non-Goals

**Goals:**

- Change two strings per locale; nothing else.

**Non-Goals:**

- No new locale keys, no markup change, no component change.

## Decisions

### Copy only: edit the existing keys

Edit `workflow_opponent_step1` and `workflow_organizer_step2` in place. Alternative: a separate hint line under the list (new key, new markup). Rejected: more code for the same message, and the step itself is where the misreading happens.

### Exact strings

| Key | de.json | en.json |
|---|---|---|
| `workflow_opponent_step1` | Aufstellung ergänzen (optional): Deine Spieler können sich über den Einladungslink auch selbst eintragen. Unter «Deine Mannschaftsaufstellung» kannst du Spieler im Voraus erfassen oder entfernen. | Add to your roster (optional): your players can also add themselves via the invitation link. In 'Your team roster' you can add or remove players in advance. |
| `workflow_organizer_step2` | Deine Mannschaft einladen: Schick ihr den «Einladungslink für meine Mannschaft». Wer nicht in der Liste steht, trägt sich selbst ein. | Invite your team: send them 'My team invitation link'. Players not on the list add themselves. |

Assumption: the user approved the German opponent wording; the English text and the organizer sentence follow it and match the existing tone (informal "du", «» quotes in German, '' in English). The quoted labels ("Deine Mannschaftsaufstellung", "Your team roster", "Einladungslink für meine Mannschaft", "My team invitation link") match the visible headings and link names on the pages.

### Test seams

- Existing e2e tests already open both lists: `e2e-tests/opponent-captain.e2e.ts` ("shows the workflow instructions…") and `e2e-tests/organizer-workflow-guidance.e2e.ts`. Add one visible-text assertion to each; the step counts (4 and 5) stay.
- `src/locales/translations.spec.ts` already checks en/de key parity; no new unit test for a string.

### No ADR

Copy change; reversible, unsurprising, no trade-off. Fails the ADR bar.

## Risks / Trade-offs

- [Screenshot baselines show the open organizer list in Draft (`organizer-draft-desktop`, `organizer-draft-phone`)] → regenerate with `npm run e2e-baseline` and review the diff.
- [Longer opponent step 1 wraps to more lines on phones] → accepted; the list sits in a disclosure the captain can close.
- [GLOSSARY.md "Player" says a Player is "scraped from click-tt.ch or added by a captain", missing the join-page path] → correct the definition (docs-only commit on main).
