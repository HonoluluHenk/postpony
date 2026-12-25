# 01: One operation for the Schedule Check

Status: ready-for-agent

**What to build:** Put the whole Schedule Check behind one operation in `src/lib/schedule-check.ts`, as decided in `.scratch/schedule-check/spec.md`. Read the spec first; it holds every decision and the table of behaviour to keep.

**Blocked by:** `.scratch/captain-command/issues/01-one-captain-command-module.md`

- [ ] `src/lib/clash-check.ts` is renamed to `src/lib/schedule-check.ts` and exports one operation that takes the Postponement, the reason, the clock and a schedule source, and returns the updated Postponement and a report.
- [ ] The three callers (proposing dates, the Organizer's re-check, the Opponent Captain's re-check) make one call each and choose no notice themselves.
- [ ] The operation refuses a Confirmed Postponement with `ConfirmedLockError`; both re-check handlers have no guard of their own; the unreachable Confirmed branch is deleted.
- [ ] The seven functions the spec lists are no longer exported; the notice type lives in the lib module.
- [ ] `schedule-check.spec.ts` covers every cell of the spec's table with a fake schedule source and no `vi.mock`.
- [ ] Each handler spec keeps one successful and one failed check per caller.
- [ ] Every response and every stored value is the same as before: `clash-checks.e2e.ts`, the rest of the e2e suite and the screenshot baselines pass unchanged.
- [ ] ADR-0026 has a dated "names changed" note; arc42 sections 05 and 06 and `CODING_STANDARDS.md` name the new module.
- [ ] `npm run verify` passes; coverage stays at or above 95% for all metrics.

## Comments

- From the architecture review of 2026-12-24 (candidate 1). The glossary entry **Schedule Check** was added on 2026-12-25.
