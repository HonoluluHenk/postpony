# ADR 0030: Status-Driven Organizer Page and UI Direction

## Status

Accepted (2026-12-19). Implemented by the `.scratch/organizer-redesign/` tickets; the rules live on in `docs/ux-guidelines.md`.

## Context

The Organizer's edit page showed every block in every status: bookmark box, workflow instructions, status, sharing links, both player lists and the generator, in an order that did not follow the workflow. It needed a five-step "How it works" text and an "Organizer actions" jump dialog to be usable. The UI also read as a framework default: tinted Material surfaces, pill buttons everywhere, several filled buttons per view and explanatory text on most blocks.

## Decision

**One URL, content by status.** The edit page keeps its single bookmarked URL and shows what the current status needs:

- **Draft:** the Proposed Dates Generator leads, a single date is secondary. Sharing links and player lists are hidden until a date exists.
- **Voting:** sharing links as a compact row, then the Proposed Dates. Adding dates expands inline from a button at the heading.
- **Confirmed:** the confirmed date is the page heading; other dates are collapsed.

**Back to Draft when the last date goes** (user decision, 2026-12-19). Deleting the last Proposed Date of a Voting Postponement moves it back to Draft (`PostponementRules.deleteProposedDate`), so the page shows the Draft view through the normal status branch instead of an empty Voting view. This is the one domain-rule change of the redesign; it supersedes the spec's "no changes to status transitions" for this case. A Confirmed Postponement keeps its status.

**Phone-first single column**, centred at about 46rem on desktop. No sidebar.

**Layout over labels.** Grouping, order and one primary action carry the meaning. Secondary labels, helper text and section descriptions are added only where the layout cannot. Field labels and accessible names stay.

**One primary action per view.** Everything else is a bordered or text button.

**"Fixture sheet" look, app-wide:** neutral cool-grey surfaces, brand indigo `#1a237e` as the only accent, 8–10 px control radius, outlined fields, IBM Plex Sans. Vote dots are the signature detail. Green, amber and red appear only on votes and exceptions.

**Sentence case** in all UI text, including glossary terms. The glossary keeps its capitalised terms for docs and code.

## Consequences

- The "Organizer actions" dialog from the `organizer-edit-ux` spec is removed; inline "Add dates" replaces it.
- Check chips are shown for exceptions only. "Not checked" keeps a chip, so no chip means checked and clear. This changes issue 04 of that spec.
  - **Reversed in part (2026-12-20, ticket 41):** a checked and clear team schedule now shows one neutral "No other games" chip on the Organizer's date rows, the chip the Opponent Captain page already showed. Reason (user decision, grilling ticket 30): the chip tells the Organizer that the system ran the check. Venue Occupancy keeps the exceptions-only rule.
  - **Amended (2026-12-22, change `short-chips-with-details`):** every chip has a short text and opens its details in a popup; what has no details is plain text, not a chip. The Clashes of both teams share one chip that shows their count (user decision after a prototype with four variants: team name, count, team with time, both teams always). Which chips appear stays as decided above. The English all-clear chip reads "No other matches": UI text says "match", never "game" (user decision; GLOSSARY.md, Match).
- Confirm stays disabled until the Opponent Captain accepts, as in issue 03, but the reason is stated once above the list instead of under every date.
- The restyle changes every screenshot baseline once, including the captain and participant views before their layout is redone.
- Voting with no Proposed Date no longer arises from a delete, so the Voting view has no empty state.
- "How it works" stays at the top: open in Draft, closed from Voting on, with the Organizer's own choice remembered per browser.

## Alternatives considered

- **Separate pages for propose, share and confirm.** Rejected: it changes the routes and what the bookmarked link opens, and the bookmark is the only way back (ADR-0002).
- **Dates plus sidebar on desktop.** Rejected: it brings back the split attention that made the page confusing and needs a second layout.
- **Wide date table on desktop.** Deferred: best for comparing many dates, but a second layout to build and baseline. To be revisited if long lists prove awkward in the single column.
- **Venue limits behind a disclosure in the generator.** Rejected in favour of a second column next to each time, so a limit stays beside the time it applies to (ADR-0021, ADR-0029).
- **Keep the Material surface tints and pill shapes.** Rejected: the surfaces read as a colour and every control had the same weight.
