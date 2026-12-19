# 04: Document containerized E2E decision

**What to build:** Record why PostPony runs all Playwright tests in the canonical HTTPS container and reconcile project documentation with the shipped local and CI behavior, including the accepted floating-base trade-off.

**Blocked by:** 03 (Containerized CI E2E gate)

**Status:** done

- [x] A new ADR records the containerized E2E decision, test-only certificate trust, floating `node:26-bookworm` recipe, independent local/CI builds, manual baseline-drift response, and host escape hatches.
- [x] The ADR explains that “canonical” means one build recipe, not identical image bits, and that base-image drift intentionally fails visual regression until reviewed.
- [x] arc42 deployment, configuration, testing-architecture, and deterministic-quality sections describe the shipped container, HTTPS certificate-directory override, CI gate, and baseline workflow.
- [x] README and project command/testing skills distinguish canonical container commands from explicit host-only debugging commands.
- [x] The arc42 verification commit marker is updated consistently with the documentation change.
- [x] `CONTEXT.md` (now `GLOSSARY.md`) remains unchanged because these are engineering-infrastructure terms, not PostPony domain vocabulary.
- [x] Documentation validation and the full verification gate pass.
