# Proposal

## Why

The Proposed Dates Generator remembers the Organizer team's weekday times and Venue, but not the Venue Occupancy Limits beside the times. The Organizer has to set up to seven limits again on every visit, and a forgotten one creates Proposed Dates without a limit.

## What Changes

- The generator also remembers the Venue Occupancy Limit of all seven weekday rows and prefills them on the next visit.
- Limits are remembered as submitted, whether or not the row has a time. "No limit" is remembered too: it replaces an earlier limit.
- Clearing every time and submitting forgets the times, not the limits. The Venue already behaves this way.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `proposed-dates`: the requirement "Generator days and times are remembered per team" also covers the Venue Occupancy Limits.

## Non-goals

- Remembering From and To.
- A limit default per Venue, or a limit in the single-date form.
- Storing the memory on the server or sharing it between devices.
- A control that resets the memory.
- Any change to how a limit affects votability.

## Impact

- **Code**: the generator memory in `src/public/assets/js/ui.js`. No change to routes, the stored Postponement, dependencies or UI text.
- **Browser data**: the existing `localStorage` entry gains an optional field. Entries saved before this change stay valid.
- **Tests and docs**: `ui.spec.js`, `proposed-date-generator.e2e.ts`, arc42 sections 1 and 5.
- **ADRs**: builds on ADR-0021 (fixed weekday grid), ADR-0022 (team identity) and ADR-0029 (Venue Occupancy Limit), and contradicts none. ADR-0029 rules out a venue-level default; a remembered limit still belongs to its weekday row.
