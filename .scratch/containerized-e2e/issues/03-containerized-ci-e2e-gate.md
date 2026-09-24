# 03: Containerized CI E2E gate

**What to build:** Run PostPony's E2E gate in GitHub Actions through the same canonical container recipe used for local verification, while preserving the existing unit/browser-test job and screenshot artifact diagnostics.

**Blocked by:** 02 (Canonical containerized local E2E)

**Status:** done

- [x] The E2E workflow job invokes the container wrapper directly and needs no host mise, npm dependency installation, Playwright browser installation, hostname mapping, or certificate generation.
- [x] The container uses HTTPS, click-tt fixtures, deterministic browser settings, and an ephemeral database.
- [x] Existing unit and Vitest browser-test provisioning remains unchanged.
- [x] The full Playwright suite, including visual regression checks, passes in CI against committed container-generated baselines.
- [x] Expected screenshots and failure diffs remain available through the existing CI artifact upload.
- [x] The E2E job still uses no secrets.
- [x] A base-image rendering change fails CI for explicit inspection and baseline regeneration rather than being accepted automatically.
- [x] Workflow validation and the full local verification gate pass.
