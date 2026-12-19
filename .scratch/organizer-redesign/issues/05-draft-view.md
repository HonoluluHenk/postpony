# 05: Draft view: propose dates first

**What to build:** An Organizer with a new Postponement sees a page with one job: propose dates. The Proposed Dates Generator leads, "Add one date" is the secondary option below it, and nothing that needs a date is shown yet.

**Blocked by:** 04.

**Status:** ready-for-agent

- [ ] In Draft the generator is the main content and "Add one date" is available below it.
- [ ] Sharing links, player lists, vote sections and list actions are not rendered in Draft.
- [ ] "Generate" is the only filled button in Draft.
- [ ] Adding the first Proposed Date, by generator or single form, switches the page to the Voting view without a reload.
- [ ] Deleting the last Proposed Date in Voting leaves a page that says there are no Proposed Dates and offers the add forms.
- [ ] E2E covers what is present and absent in Draft and the switch to Voting; the Draft baselines are updated.
