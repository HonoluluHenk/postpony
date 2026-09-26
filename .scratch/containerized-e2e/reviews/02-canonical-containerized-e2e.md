# Code review: 02 canonical containerized E2E

Reviewed implementation commit `ff38d47` against `e2b1475` on 2026-09-25.

## Standards

- Fixed: `docs/arc42/README.md` now records the reviewed implementation commit.
- Fixed: arc42 deployment documentation describes the current CI invocation and container-owned HTTPS trust.
- Fixed: removed newly added implementation comments that were not required by the project standard.
- Fixed: the container's baked TLS and NSS files are readable by the requested host UID; rootless Docker integration was exercised through the canonical command.
- No remaining documented-standard findings. The image/worktree environment-variable overlap is intentional explicit runtime configuration, not a correctness issue.

## Spec

- Fixed: baked certificate and NSS material permissions support non-root container execution.
- Fixed: added explicit tooltip colors required for the container accessibility check.
- The rootless Docker branch remains because rootless bind mounts cannot map an arbitrary host UID; container root maps to the host user in this environment. The canonical full suite passed there, while rootful Docker uses the host UID directly.
- No unresolved findings. The container suite passed all 146 tests, and baseline regeneration passed all 146 tests.

## Follow-up review

- Fixed: tooltip colors use existing inverse-surface design tokens instead of literals.
- Fixed: deployment documentation now distinguishes rootful host-UID execution from rootless container-root execution.
- Fixed: npm script guidance distinguishes canonical container commands from host escape hatches.
- Deferred to issue 03: CI still provisions its existing host E2E toolchain before invoking the canonical container command; that CI cleanup owns removal of the duplicate setup.
- Kept: separate host normal/baseline commands are intentional public escape hatches, not duplicated production logic.

## Result

Review findings fixed in the follow-up review-fix commit. No amend was used.
