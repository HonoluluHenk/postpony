# 22: Generator default range never inverted

**What to build:** A bug fix found by the ux-reviewer in ticket 21 (see its `## Comments`, "Organizer generator"). On the Organizer page the Proposed Dates Generator's default "From" can be after its default "To" (seen: From 12/20/2026, To 09/26/2026), so Generate starts with an impossible range.

**Blocked by:** None

**Status:** done

- [x] The default range is never inverted: To is on or after From in every case (original match date in the past, today, future; remembered values from an older visit).
- [x] The current default span and anchors stay where they are valid; when the computed To would fall before From, To = From + the normal default span. The rule is recorded here (arc42 does not describe the generator's defaults).
- [x] A unit test reproduces the inverted case first (clock pinned), then passes; an e2e or browser spec covers it if the cause is client-side. No time-dependent baselines.

## Comments

2026-12-20 (implementation):
- **Cause (server-side):** `defaultGeneratorDateRange` (`render-edit-partials.tsx`, the one source for the GET page and every partial via `addFormDefaults`) set From = today but To = original match + 4 weeks. Once the match is more than 4 weeks ago, To < From. The reported pair is exactly today 2026-12-20 with an original match on 2026-08-29.
- **Not the client:** the generator memory (`ui.js`) stores only venue and times, never From/To; the date pickers write only what the user picks. No browser/e2e spec needed.
- **Rule:** From = today. To = original match + 4 weeks (no anchor: today + 4 weeks). If that To is not after From, To = From + 4 weeks. "Not after" (not just "before") because the server rejects To = From ("Date must be after 'From'"), so an equal pair was impossible too.
- **Tests:** `edit-handlers.spec.ts` › `addFormDefaults generator range`, clock pinned to 2026-12-20: match long past (the reported case, was red), anchor + 4w = today (was red), match today, match in the future, no anchor. Baselines already mask From/To.
- **No ux-reviewer run:** only the prefilled values change, no layout or copy.
- **Open point (product decision):** when the original match is more than 4 weeks ago, the Planning Window (original + 4 weeks, `MAX_FORWARD_WEEKS_FROM_ORIGINAL`) has ended, and the server's cap rejects every To from today on. The default is no longer inverted, but Generate still fails with "Date must be after 'From' and at most 4 weeks after the original match". Options: keep it (the error says why), let the window run from today when it has ended (`cap = max(original, today) + 4 weeks`), or hide/disable the generator with a short note. Not changed here because it changes the domain rule.
