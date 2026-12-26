# 13: The `proposed-dates` spec passes the strict OpenSpec check

Status: ready-for-agent

**What to build:** `openspec validate --specs --strict` passes for all specs. Today 13 of 14 pass, and `proposed-dates` fails on one point:

```
requirements[7]: Requirement text is very long (>500 characters). Move examples and edge cases into scenarios, or split it into separate requirements that each state one behavior.
```

Without `--strict` this is only a warning. The index counts from 0, so it is the eighth requirement in `openspec/specs/proposed-dates/spec.md`.

**Blocked by:** None.

- [ ] The requirement is split, or its details move into scenarios, through a small OpenSpec change that is archived.
- [ ] The promise stays the same: nothing is added, dropped or weakened. The change names where each sentence of the old text went.
- [ ] `openspec validate --specs --strict` passes for all specs.

## Comments

- Found on 2026-12-26 while working on `10-failed-link-says-nothing.md`, which did not touch this spec.
