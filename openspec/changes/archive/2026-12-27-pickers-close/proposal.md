# Proposal

## Why

An open date or time picker stays open on Escape and on a press outside it, and two can be open at once. Together they cover the fields of the form.

## What Changes

- An open picker closes on Escape, on a press outside it, on a second press on its button and when another picker opens.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `ui-conventions`: when a date or time picker closes, and where the focus goes.

## Non-goals

- Keyboard use inside a picker, and the state of its button for assistive technology.
- New or changed UI text.

## Impact

- **Code**: the client script `ui.js`.
- **Tests**: `ui.spec.js`, `date-picker.e2e.ts`.
- **ADRs**: none touched.
- **Ticket**: `.scratch/small-ui-bugs/issues/10-open-picker-does-not-close.md`; no `design.md` repeats it.
