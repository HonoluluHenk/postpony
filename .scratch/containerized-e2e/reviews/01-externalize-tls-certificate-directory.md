# Code review: 01 externalize TLS certificate directory

Reviewed implementation commits `437c218` and `43319cc` against `29ac98b` on 2026-09-24.

## Standards

- Fixed: the arc42 verification commit names `43319cc`, the reviewed implementation follow-up.
- Not applicable: the review requested E2E coverage for `src/index.ts`, but that entry point is intentionally excluded from unit coverage because importing it boots a live server; this ticket's agreed seam is Convict configuration, covered by focused tests. Existing E2E behavior remains unchanged and is exercised by the broader E2E suite.
- No baseline smell findings.

## Spec

- Fixed: the missing-file error no longer suggests a nonexistent `npm run certs` script; it names the effective file and expected certificate directory.
- Fixed: removed the unrequested CLI alias; configuration is exposed only through `APP_TLS_CERT_DIR`.
- Not applicable: the external-directory and missing-file server behavior is implemented in the existing server entry point, while Convict's default and override behavior is covered by the agreed configuration seam tests.
- The static-import/`loadDotEnv` ordering finding predates this ticket and applies to all Convict environment variables; the npm scripts preload `.env`, and changing entry-point initialization is outside this ticket.

## Result

No unresolved findings. The implementation was corrected through a review-fix commit; no amend was used.
