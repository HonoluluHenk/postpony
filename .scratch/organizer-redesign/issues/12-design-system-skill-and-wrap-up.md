# 12: Design-system skill and wrap-up

**What to build:** Later agent sessions follow the redesign without being told: the direction and rules are written into the project's CSS skill, the docs match the code, and every touched page has passed the anti-slop gate.

**Blocked by:** 03 and 11.

**Status:** ready-for-agent

- [ ] The CSS skill states the direction in five lines or fewer, the action hierarchy (one filled button per view, bordered for secondary, text for row actions), the page patterns (when a card is allowed) and the copy rules (sentence case, "du", no helper text by default).
- [ ] Token tables duplicated in the skill are replaced by a pointer to the design-token layer.
- [ ] The arc42 sections for the edit page, the UI concepts and the decisions list match the code; the "last verified" line is bumped.
- [ ] The superseded issues of the `organizer-edit-ux` spec (01, 02, 08, 09, 10, and the per-row reason of 03 and the clear chips of 04) carry a comment pointing to this spec.
- [ ] Design Slop Cop is run on the start page and on the Organizer page in Draft, Voting and Confirmed; each scores 0 or its remaining flags are listed as named false positives.
- [ ] `npm run verify` passes and every coverage metric is at 90% or above.
