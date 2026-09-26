# 02: Canonical containerized local E2E

**What to build:** Make the normal local E2E and visual-baseline commands run the complete Playwright suite in one HTTPS container recipe, so developers and CI exercise the same application, browser, locale, timezone, fixtures, and certificate setup. Existing host Playwright commands remain explicit debugging escape hatches.

**Blocked by:** 01 (Externalize TLS certificate directory)

**Status:** done

- [x] A floating `node:26-bookworm` E2E image installs locked npm dependencies, the Playwright Chromium build and its system libraries, plus a test-only mkcert trust store and certificate generated during image build.
- [x] Every container run pulls the current base image and uses the same Docker build recipe locally; no E2E image is published or shared as a production artifact.
- [x] The container wrapper runs the mounted workspace as the host user, exposes test results and screenshot artifacts, and keeps container-managed dependencies out of the host installation.
- [x] Explicit environment values override any developer `.env`: HTTPS stays enabled, click-tt fixtures and deterministic locale/timezone/color/motion settings apply, and SQLite uses an ephemeral container-local database.
- [x] The baked test certificate directory is selected through `APP_TLS_CERT_DIR`; no private key or certificate is written into the host workspace.
- [x] `npm run e2e` and `npm run e2e-baseline` enter the container, while `npm run e2e:host` and `npm run e2e-baseline:host` remain explicit host-only escape hatches.
- [x] Docker build context excludes local settings, generated output, dependency directories, VCS metadata, and other host-only data.
- [x] All Playwright tests pass in the container over HTTPS, including behavioral, accessibility, and visual suites.
- [x] Every committed screenshot baseline is regenerated through the canonical container command and manually inspected; CI never updates baselines automatically.
- [x] `npm run verify` passes through the canonical containerized E2E path.

## Comments
- Commits `ff38d47`, `f942037`, and `3e6558a`: added canonical containerized HTTPS E2E, host escape hatches, baked mkcert trust, generated baselines, and arc42 documentation; full verification and screenshot inspection pass.
