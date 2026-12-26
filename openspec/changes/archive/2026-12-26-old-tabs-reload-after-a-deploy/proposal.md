# Proposal

## Why

A tab that is open during a deploy keeps the old scripts and gets answers from the new server. After the move to htmx 4 such a tab added a second heading and a second "How it works" with every new sort order, because the old htmx does not know the new answer format.

## What Changes

- A page of an older build is loaded anew with its next request inside the app. A followed link or a new sort order opens at once; a change is carried out first.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `ui-conventions`: a new requirement for a page of an older build.

## Non-goals

- Keeping what the user typed but did not send, and the message of a change refused in that one answer. The maintainer accepted both losses.
- Reloading a tab nobody uses.
- A Vote sent while the page goes away: the browser reads no answer to it.

## Impact

- **Code**: a middleware in `src/lib/middleware/stale-page.ts`, a request header set in the page layout, the build in `AppVersion`.
- **Tests**: `stale-page.spec.ts`, the layout spec, `tab-from-older-build.e2e.ts`.
- **ADRs**: ADR-0037 is extended and not contradicted.
