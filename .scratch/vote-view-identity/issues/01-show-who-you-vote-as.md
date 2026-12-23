# 01: Show the Participant who they vote as

Type: grilling
Status: needs-triage

**Question:** How does the vote view tell a Participant whose Votes they are casting, and what happens when someone joins as a Player who is not them? Settle this in a grilling session; build nothing before.

**What a Participant sees today:** the vote view never names them. It only offers Switch Participant: "Not you? Vote as someone else" / "Nicht du? Als jemand anderes abstimmen" (`vote_switch_player`, `src/routes/partials/switch-participant.tsx`).

**Why it matters:**

- Entering a name that is already on the roster joins as that Player, ignoring letter case and surrounding spaces (join-page spec, "A name on the roster joins as that Player"). Nothing says so.
- Two people of one team with the same name therefore share one Participant, and the second one changes the first one's Votes without noticing.
- A device that already holds an identity for the team goes straight to the vote view. On a shared device this may be someone else's.

**Blocked by:** None.

## Questions for the grill

1. Is naming the Participant enough, or does joining by a typed roster name need its own step ("Anna Meier is already on the team. Is that you?")?
2. Where does the name go: in the Switch Participant line, in the view's heading, or in the meta line?
3. What is the wording in German and English? Idea from the review: "Not Anna Meier? Vote as someone else" / "Nicht Anna Meier? Als jemand anderes abstimmen".
4. Does the view say more when the Participant already has Votes, so that a wrong pick is noticed before it changes them?
5. What should a second person with the same name do: enter a different name, and does the page tell them?
6. Does the name also appear after a Vote is saved, after a one-click vote from the calendar feed, and once the Postponement is Confirmed (no Switch Participant there)?
7. How do long names behave at 390 px?

## Constraints

- There is no account and no proof of identity (ADR-0002, ADR-0013). The view can inform, not verify.
- Player names are unique within a team (ADR-0033).
- Specs to change: join-page and participant-identity.

## Comments

- Found in the UX review of `normalized-postponement-storage` (2026-12-23). The vote view is older than that change, so the user moved this out of it.
