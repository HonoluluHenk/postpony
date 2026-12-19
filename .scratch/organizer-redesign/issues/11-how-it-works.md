# 11: "How it works": status default and remembered choice

**What to build:** "How it works" sits at the top of the Organizer's page. It is open for a new Postponement, closed once voting has started, and the page remembers when the Organizer opens or closes it themselves.

**Blocked by:** 10.

**Status:** done

- [x] "How it works" renders under the bookmark line as a native disclosure in every status.
- [x] The server renders it open in Draft and closed in Voting and Confirmed.
- [x] When the Organizer toggles it, the choice is stored per browser, one key for all Postponements, and wins over the status default on later visits.
- [x] Without JavaScript the status default applies and the page works.
- [x] The sort tip and the Confirmed sentence that restate what the page already shows are removed; the steps use the new wording.
- [x] A Vitest browser spec covers default by status, stored choice wins, and survival across reload.
- [x] E2E asserts the default state in Draft and in Voting.

## Comments

- **Server default:** `WorkflowInstructions` takes `open`; `OrganizerWorkflowInstructions` takes `status` and renders open only in Draft, with the same five steps in every status (the Confirmed sentence and the sort tip are gone from the organizer block; `workflow_organizer_confirmed` deleted). `compactOnMobile`/`data-default-open="desktop"` and the matchMedia branch are removed. The opponent page passes `open` and keeps its tip and closing note (out of scope).
- **Bug found:** Chromium fires `toggle` when a server-rendered `open` is parsed (and when the script changes `open`), so the old listener stored the default as a "choice": every desktop organizer had `true` stored, which also explains why the old baselines showed the block open at 390 px. `initPersistedDetails` now stores only a summary click (mouse, Enter, Space) and the organizer key is new (`postpony-how-it-works`) so those stale values don't win. Re-applied after every htmx swap, so the OOB re-send on a status change keeps the stored choice.
- **Copy:** steps reworded to the current labels and trimmed by the removal test (ux-reviewer). German acceptance is "angenommen" everywhere (user decision): opponent label «Angenommen», steps quote «Gegner-Kapitän: angenommen»; organizer steps 3/4 say "Gegner-Kapitän"; en step 4 apostrophe fixed by the rewording; de opponent step 4 now tells them to notify the organizer (02 hand-off). `reopened_count` en "Reopened N time(s)" → "Times reopened: N" (no plural logic; German "Wieder eröffnet: N Mal" unchanged) (10 hand-off).
- **ux-reviewer, fixed:** acceptance checkbox name now contains its visible label (WCAG 2.5.3): `opponent_accepted_toggle_aria` "Accepted: <date>" / "Angenommen: <date>", the explanation stays in the `title`; step 1 is just "Propose dates." (the headings below say how); "You can send it before your team has voted" and "so they can vote" removed; de step 2 "Deine Mannschaft einladen"; en opponent step 4 "notify the organizer"; en `opponent_accepted_unset` "Acceptance removed"; de `vote_calendar_hint` "zuzusagen" instead of "akzeptieren".
- **ux-reviewer, left open:** "Gegner-Kapitän" breaks at its hyphen at 390 px in the German step 4 (accepted); English steps use straight quotes; step lead-ins could be weight 500; possible open-then-close jump for a returning organizer on a slow phone (server renders open, deferred `main.js` closes it); the en time placeholder "hh:mm aa" (06 hand-off) is the shared input-format token and is left for 12.
- **Open question for the user (ux-reviewer):** in Confirmed every step is done; keep "How it works" there (as the ticket says, closed) or drop it in Confirmed?
- Tests: browser spec (default by status with nothing stored, click stores and wins after reload in both directions, swap re-applies, untracked details ignored); component specs for open by status, position and five steps, OOB re-send with the new default; e2e: Draft open → first date closes it without reload → reload closed → open, reload, stays open; Confirmed closed with steps. Baselines regenerated: `organizer-{draft,voting,confirmed}-{phone,desktop}`, `edit-with-votes`.
