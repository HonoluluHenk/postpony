# Proposal

## Why

The vote view names nobody. A Player on a shared device, a Player who picked the wrong name and a visitor who entered a name that is already on the roster all vote as someone else without notice, and every change of a vote option is saved at once.

## What Changes

- The heading of the vote view names the Participant: "Availability of Anna Meier" / "Verfügbarkeit von Anna Meier" replaces "Your availability" / "Deine Verfügbarkeit".
- Switch Participant moves from the bottom of the view to that heading. Its text, look and behaviour stay.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `join-page`: the requirement "Vote view" names the new heading; "Calendar export and Switch Participant on the vote view" says where the control sits.
- `participant-identity`: a new requirement that the vote view names the Participant, with its two limits.

## Non-goals

- A confirmation step for an entered roster name, or a stop for a device with a stored identity.
- A note on existing Votes, or a name in "Votes saved".
- The Confirmed view of the join page: it names nobody.
- Any check of identity.
- A length limit on Player names.

## Impact

- **Code**: the vote view of the join routes, the Switch Participant partial, one translation key, one style rule.
- **Tests**: the vote view and join handler specs, `JoinPage.ts`, `join-voting.e2e.ts`.
- **ADRs**: builds on ADR-0002, ADR-0013, ADR-0016 and ADR-0033 and contradicts none. No new ADR: nothing here is hard to reverse.
- **Plan**: decided in `.scratch/vote-view-identity/spec.md`; no `design.md` repeats it.
