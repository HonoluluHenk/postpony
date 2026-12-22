# ADR 0031: Canonical Containerized E2E

## Status

Accepted (2026-12-19). Amends ADR-0028: the `e2e` job no longer provisions the runner (mise, `npm ci`, Playwright install, `scripts/create-certs.sh`).

## Context

Playwright (ADR-0005) runs behavioral, accessibility and screenshot tests. Screenshots depend on the browser build, system libraries, fonts, locale and timezone, so baselines made on one developer's host did not match the GitHub runner. Each host also needed its own mkcert certificate, and host runs ignored HTTPS errors, so a broken trust path went unnoticed.

## Decision

**All Playwright tests run in one HTTPS container recipe.** `npm run e2e`, `npm run e2e-baseline` and the CI `e2e` job (ADR-0028) all call `scripts/docker-e2e.sh`. The script builds `Dockerfile.e2e` and runs the suite in it against the mounted workspace. The container sets HTTPS, click-tt fixtures, `TZ=UTC`, a throwaway SQLite database and `E2E_IGNORE_HTTPS_ERRORS=false` explicitly, so a developer's `.env` cannot change them.

**Certificate trust is test-only.** The image build generates an mkcert CA and a `game-scheduler.localhost` certificate under `/opt/postpony-e2e-certs`. It trusts the CA for the system, for Chromium (NSS database) and for Node (`NODE_EXTRA_CA_CERTS`). The server finds the certificate through `APP_TLS_CERT_DIR`. No key is written to the workspace, `developer-local-settings/` is kept out of the build context, and production never uses these certificates (Cloudflare terminates TLS there, ADR-0018).

**The base image floats.** `FROM node:26-bookworm` has no digest. CI and `npm run e2e-baseline` pull it on every run; `npm run e2e` on a developer machine pulls it at most once a day (`E2E_PULL=true` or `false` overrides), because the Docker Hub check stalled single-test runs for up to 20 s. Local runs and CI build the image independently, and no image is pushed to a registry. "Canonical" means one build recipe, not identical image bits: a local image and a CI image built on different days can differ.

**Base-image drift fails on purpose.** When an updated base renders pages differently, the screenshot tests fail. A human then checks the diffs (CI uploads them as the `Screenshots` artifact), regenerates the baselines with `npm run e2e-baseline`, reviews every PNG and commits. CI and `npm run verify` only compare against committed baselines and never update them.

**Host runs are an escape hatch.** `npm run e2e:host` and `npm run e2e-baseline:host` run Playwright directly on the host, for debugging only. They need the host toolchain, a Playwright browser and local certificates, and they still ignore HTTPS errors by default. Baselines produced this way are not canonical.

## Consequences

- Docker is required to run `npm run e2e` and `npm run verify`, and a run that pulls the base image (every CI run, the first local run of a day, every baseline run) needs network access. A local base image is at most a day behind CI's.
- CI builds the image from scratch on every run, with no layer cache, which makes the `e2e` job slower.
- A visual failure can come from an upstream base-image change rather than from the commit under test. Check the diff before assuming the code is wrong.
- Every uncached image build (always in CI) creates a new CA. Nothing outside the image depends on it.

## Alternatives considered

- **Pin the base image by digest.** Local and CI would get the same base until someone bumps it, and every visual failure would point at the code. Rejected for now: someone has to bump it by hand or with a bot, and OS updates wait until they do. A floating base that fails loudly was judged the smaller cost. If drift failures turn out to be frequent, revisit this.
- **Publish one shared image to a registry.** Local and CI would run identical bits. Rejected: the gate jobs would need registry credentials (they use no secrets today, ADR-0028) and a pipeline to publish the image.
- **Run Playwright on the host, as ADR-0028 did.** No Docker needed, but baselines depend on the machine, every host and runner needs mkcert certificates, and TLS errors are ignored. Kept only as the `:host` escape hatch.
- **Use the container in CI only.** Developers would make baselines on their hosts that CI then rejects, so baselines could not be reproduced locally.
