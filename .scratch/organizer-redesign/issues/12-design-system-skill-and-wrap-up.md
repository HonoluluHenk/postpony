# 12: Design-system skill and wrap-up

**What to build:** Later agent sessions follow the redesign without being told: `docs/ux-guidelines.md` matches what was built, the CSS skill points to it instead of repeating it, the docs match the code, and every touched page has passed the anti-slop gate and the `ux-reviewer` agent.

**Blocked by:** 03, 11, 16 and 17.

**Status:** ready-for-agent

- [ ] `docs/ux-guidelines.md` is checked against the finished pages; any rule that changed during implementation is updated there, and its note that the rules describe a target is removed.
- [ ] The CSS skill points to `docs/ux-guidelines.md` for direction, action hierarchy, page patterns and copy rules, and keeps only how the CSS is organised.
- [ ] Token tables duplicated in the skill are replaced by a pointer to the design-token layer.
- [ ] The arc42 sections for the edit page, the UI concepts and the decisions list match the code; the "last verified" line is bumped.
- [ ] The superseded issues of the `organizer-edit-ux` spec (01, 02, 08, 09, 10, and the per-row reason of 03 and the clear chips of 04) carry a comment pointing to this spec.
- [ ] Design Slop Cop is run on the start page and on the Organizer page in Draft, Voting and Confirmed; each scores 0 or its remaining flags are listed as named false positives.
- [ ] The `ux-reviewer` agent has reviewed those pages at both widths; its findings are fixed or answered in the ticket comments.
- [ ] `npm run verify` passes and every coverage metric is at 90% or above.
