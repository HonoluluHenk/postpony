# Review: 08 Organizer actions and Add Proposed Date

Fixed point: `bd2074d54ac2921b1458ae112fde47da614dec0b`

Reviewed commit: `b3e1601` (`ticket done: 08-organizer-actions-add-date`)

Diff: `git diff bd2074d...HEAD`

## Standards

- **Hard — un-tokenized width:** `src/public/assets/css/schedule.css` gives the Organizer actions dialog `inline-size: 24rem`. The CSS styling skill's “Token, not literal” convention requires custom values to use a design token. Remove the custom width and use the native dialog sizing, or define and use a token.
- **Hard — E2E grouping:** `e2e-tests/organizer-actions-add-date.e2e.ts` declares its test at file scope. The app-testing skill says to put tests inside a top-level `describe`; wrap the test in `test.describe`.
- **Judgement — repeated status predicate:** `src/routes/edit/id/edit.tsx` stores `canCreateProposedDates(props.status)` in `canCreateDates` for the action row and dialog, but separately repeats the same predicate for the Generator disclosure. Reuse the local result.
- **Deferred by ticket boundary — arc42:** `AGENTS.md` requires updating matching arc42 sections and the verified-commit line. This ticket's dispatch explicitly forbids editing `docs/arc42/` and assigns that update to ticket 01; verify ticket 01 carries it through.

## Spec

No findings. Ticket 08 scope and acceptance criteria are implemented; Generator and Sharing links remain out of this ticket.
