# 13: The `proposed-dates` spec passes the strict OpenSpec check

Status: done

**What to build:** `openspec validate --specs --strict` passes for all specs. Today 13 of 14 pass, and `proposed-dates` fails on one point:

```
requirements[7]: Requirement text is very long (>500 characters). Move examples and edge cases into scenarios, or split it into separate requirements that each state one behavior.
```

Without `--strict` this is only a warning. The index counts from 0, so it is the eighth requirement in `openspec/specs/proposed-dates/spec.md`.

**Blocked by:** None.

- [x] The requirement is split, or its details move into scenarios, through a small OpenSpec change that is archived.
- [x] The promise stays the same: nothing is added, dropped or weakened. The change names where each sentence of the old text went.
- [x] `openspec validate --specs --strict` passes for all specs.

## Comments

- Found on 2026-12-26 while working on `10-failed-link-says-nothing.md`, which did not touch this spec.
- Done on 2026-12-26 with the archived change `2026-12-26-split-ended-planning-window`. "Ended Planning Window" keeps its title and its five scenarios. Two requirements follow it: one for what the note names, one for the refused requests. Each has one new scenario that repeats its own text, because OpenSpec lets no scenario leave a modified requirement. The proposal maps every old sentence to its new place.
