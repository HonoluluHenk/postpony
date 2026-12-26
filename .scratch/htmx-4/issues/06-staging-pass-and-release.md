# 06: Staging pass and release

Status: done

**What to build:** The maintainer has seen htmx 4 work on real devices and has released it to production. The e2e suite covers one browser on one machine; the back button, the page cache of a phone browser and a slow network are checked by hand.

**Blocked by:** 04 (Docs and project-owned guidance for htmx 4)

- [x] The integration branch is on `main` and pushed, and staging runs it.
- [x] On staging, with a phone, the maintainer has walked through all four flows: create a Postponement through the wizard, edit as Organizer, join and vote as Participant, the Opponent Captain's view.
- [x] In each flow the back button shows a full, fresh page after a navigation inside the app.
- [x] A Vote and "Set all" save on a slow network; a choice changed while a save runs ends saved and shown. "Set all" and a single choice made shortly one after the other, in both orders: a reload shows what the screen showed.
- [x] After a back step, the forward button shows a full page too.
- [x] A refused change shows its message at the field; a thrown error (for example a wrong Captain Password) shows in the error container.
- [x] `npm run release` has run, and its printed push commands have been run.

## Comments

- Asked for by the maintainer while grilling on 2026-12-25.
- 2026-12-26: the maintainer reports the staging pass and the release as done. Production serves htmx 4.0.2 (`v1.0.0`).
