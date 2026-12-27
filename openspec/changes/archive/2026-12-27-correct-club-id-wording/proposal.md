# Proposal

## Why

The spec, the glossary and the docs call `clubId` a leftover of the withdrawn multi-tenancy, "retained only as a forward-compatible column". It is in use: it holds the home club's click-tt id, and a Schedule Check needs it for Venue Occupancy. The wrong text invites someone to drop the column.

## What Changes

- The requirement "A Postponement is single-club" becomes "A Postponement knows its home club" and says what the id is and what its absence means.
- The glossary term Club, arc42 §1.1 and §11 (R2), the README and the comments in `src/lib/models.ts` say the same.
- No behavior changes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `postponement`: the requirement "A Postponement is single-club" is renamed and corrected to match what the app does.

## Non-goals

- Renaming `clubId`, `club_id` or `DEFAULT_CLUB_ID`.
- Dropping or changing any column.
- Bringing back multi-tenancy.

## Impact

- **ADRs**: none contradicted. ADR-0001 stays withdrawn.
- **Code**: comments only.
- **UI text, routes, data, dependencies**: unchanged.
