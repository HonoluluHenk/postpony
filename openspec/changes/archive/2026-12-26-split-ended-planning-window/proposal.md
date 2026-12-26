# Proposal

## Why

`openspec validate --specs --strict` fails on one requirement: the text of "Ended Planning Window" in `proposed-dates` is longer than 500 characters, because it states several behaviours at once.

## What Changes

The requirement is split into three. What the app promises stays the same: nothing is added, dropped or weakened. Every sentence of the old text has one new place:

| Old text | New place |
|---|---|
| "The Planning Window has ended once its last day is today or earlier." | "Ended Planning Window", unchanged |
| "From then on the Organizer page SHALL NOT render the generator or the single-date form; it SHALL show one sentence in their place …" | "Ended Planning Window", unchanged |
| "… that names its last day in the page's date format and why the window ends there: the 4-week window after the original Match, or the original Match's half-year." | "The note of an ended Planning Window names its last day and the reason" |
| "The server SHALL refuse both forms' requests." | "Add requests are refused once the Planning Window has ended" |
| "The note SHALL appear in the initial render and in every partial update that would otherwise render the forms." | "Ended Planning Window", with "This note" for "The note" |

The five existing scenarios stay under "Ended Planning Window", word for word. Each of the two new requirements gets one scenario that repeats its own text.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `proposed-dates`: the requirement "Ended Planning Window" keeps its title and is split; the behaviour does not change.

## Non-goals

- Any change to what the app does, to UI text or to `GLOSSARY.md`.
- Rewording other requirements.

## Impact

- **Code and tests**: none.
- **ADRs**: touches none and contradicts none.
- **Plan**: decided in `.scratch/htmx-4-follow-ups/issues/13-proposed-dates-spec-fails-strict-validation.md`; a rewording needs no `design.md`.
