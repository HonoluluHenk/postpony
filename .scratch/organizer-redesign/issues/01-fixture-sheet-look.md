# 01: Fixture-sheet look, app-wide

**What to build:** Every page of the app gets the look from ADR-0030: neutral cool-grey surfaces, the brand indigo as the only accent, controls with an 8–10 px radius instead of pills, and one outlined field style. Layout and wording do not change in this ticket.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] The neutral ramp, the single accent, the control and card radii and the outlined field style are set in the design-token layer, so the framework is re-themed from one place and not per component.
- [ ] No page shows a tinted (lavender) surface, a pill-shaped button or a filled grey text field.
- [ ] Green, amber and red appear only on votes, exception chips and errors.
- [ ] Text and controls meet WCAG AA contrast on the new surfaces; every control has a visible focus ring; the axe matcher passes on all pages that have it today.
- [ ] Only classes that exist in the framework or the app stylesheets are used.
- [ ] All screenshot baselines are regenerated once and reviewed; `npm run verify` passes.
- [ ] The Design Slop Cop gate from the UX-guidelines skill is run on the start page and the Organizer page; remaining flags are listed as named false positives in the ticket comments.
