# Design

## Context

See proposal.md for the motivation. `initGeneratorMemory` in `src/public/assets/js/ui.js` saves `{ times, venue }` as JSON under the form's `data-generator-memory-key` on every generator submit, a failed one included. `prefillGeneratorForm` applies the entry on load and after every `htmx:afterSettle`. It fills only empty time rows, so a value echoed by the server wins.

Each weekday row already renders a `select[name="venueOccupancyLimit[]"]` with the options `''` ("No limit") and `1` to `4`, and the server already echoes submitted limits.

## Goals / Non-Goals

**Goals:** extend the existing entry and its two functions.

**Non-Goals:** a new storage key, a format version, or a server change.

## Decisions

**1. An optional `limits` field, keyed by row index like `times`.** Example: `{ "times": { "5": { "h": 20, "m": 0 } }, "limits": { "5": 2 }, "venue": 2 }`. Only chosen limits are stored, as numbers; a missing row means "No limit". Every submit rewrites the whole entry, so "No limit" removes an earlier limit. Alternative: an array of seven values. Rejected because the entry would then hold two shapes for the same rows.

**2. Limits are saved independently of the row's time.** Decided by the user. The alternative, keeping a limit only with a time, would lose the limit whenever a weekday is skipped once.

**3. Prefill only rows that show "No limit", and only with an option the select offers.** The first condition mirrors the empty-row rule for times, so an echoed limit is never overwritten. An echoed "No limit" is safe as well, because the same submit removed that row's stored limit. The second mirrors the Venue: the rendered options are the allowed set, so the client needs no second list of valid limits. `localStorage` is untrusted, so a `limits` value that is not an object, or an entry that is not a number, is ignored.

**4. No migration.** An entry without `limits` prefills "No limit". Older code ignores the extra field, so a rollback is safe.

**Assumption:** the requirement keeps its name, "Generator days and times are remembered per team", although it already covers the Venue. This keeps the delta small.

**ADR:** none needed. Every decision is local and easy to reverse.

**Test seams:** the existing ones. `initGeneratorMemory` with a real form and `localStorage` in the Vitest `browser` project covers the rules. The existing e2e test "remembers the slate across reload, …" proves the wiring against the server-rendered form.

**UI text:** none added or changed.

## Risks / Trade-offs

- [A remembered limit can hide a date from the polls when the Organizer no longer thinks of it] → The limit is visible in its row before Generate, and the at-limit chip names the cause on the date.
- [A limit reset to "No limit" but not submitted returns when a swap settles] → Accepted. A cleared but unsubmitted time behaves the same way today.
