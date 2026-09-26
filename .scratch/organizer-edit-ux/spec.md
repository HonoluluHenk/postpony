# Organizer Actions on Mobile

**Status:** ready-for-agent

## Problem Statement

On a phone, the Organizer’s edit page puts the single-date Add form after the Proposed Date list. The Proposed Dates Generator and sharing links appear in the sidebar after the list. With many Proposed Dates, the Organizer must scroll through the list to find these actions.

The problem is most visible at 390 CSS px with 20 Proposed Dates. The Organizer needs a clear way to reach the existing actions without manually scrolling through every date.

## Solution

Add a separate **Organizer actions** row immediately before the Proposed Dates section. Activating its entry point opens an overlay with links to the existing Add Proposed Date form, Proposed Dates Generator, and sharing-links block.

Each link jumps to its existing destination. The Generator disclosure opens when needed on mobile. After selection, focus moves to the destination context and the overlay closes. The overlay may temporarily cover date cards while open, but it does not persistently obstruct them.

The sharing-links destination is the existing edit-page block: the Organizer team’s Participant join link and the Opponent Captain link. Keep the two links distinct and do not add the other team’s Participant join link to this block.

## User Stories

1. As an Organizer using a phone, I want one clearly named entry point for organizer actions, so that I can find them without scanning the full Proposed Date list.
2. As an Organizer with 20 Proposed Dates, I want the entry point above the date section, so that I do not have to scroll through every date to find the actions.
3. As an Organizer, I want the entry point labeled “Organizer actions,” so that its purpose is clear before I open it.
4. As an Organizer, I want to choose Add Proposed Date from the overlay, so that I can reach the existing single-date form directly.
5. As an Organizer, I want focus to move to the Add form’s context, so that I can start entering a Proposed Date without losing my place.
6. As an Organizer, I want to choose Proposed Dates Generator from the overlay, so that I can reach the existing weekly generator directly.
7. As an Organizer on mobile, I want the Generator disclosure opened when needed, so that the generator form is visible after I choose it.
8. As an Organizer, I want focus to move to the Generator’s context, so that keyboard and screen-reader use starts at the correct section.
9. As an Organizer, I want to choose Sharing links from the overlay, so that I can reach the existing links without scrolling past the dates.
10. As an Organizer, I want the Organizer team’s Participant join link to remain clearly identified, so that I can share the correct link with my team.
11. As an Organizer, I want the Opponent Captain link to remain distinct from the Participant join link, so that I understand it opens captain management rather than a participant invitation.
12. As an Organizer, I want the menu to use only the sharing links already available on the edit page, so that it does not expose the other team’s Participant join link.
13. As a keyboard user, I want to open the action overlay and activate each destination without a pointer, so that all shortcuts are usable from the keyboard.
14. As a screen-reader user, I want the entry point, its open state, and each destination to have clear accessible names, so that I can understand and operate the actions.
15. As a keyboard or screen-reader user, I want focus to move to the selected destination’s heading or disclosure summary, or its first control when no heading exists, so that I receive context after navigation.
16. As an Organizer, I want the overlay to close when I choose a destination, so that it does not remain open over the page after navigation.
17. As an Organizer, I want date cards and controls usable once the overlay closes, so that the shortcut does not permanently obstruct date management.
18. As an Organizer on a 390 CSS px phone viewport, I want the edit page to avoid horizontal overflow, so that date cards and their controls remain usable.
19. As an Organizer, I want the action entry point to remain available after an HTMX update, so that I can continue using shortcuts after a date-management action rerenders the edit content.
20. As an Organizer using any supported locale, I want the action labels localized according to the app’s locale policy, so that the shortcuts remain understandable in my chosen language.
21. As an Organizer, I want the menu to take me to the existing forms and links rather than duplicate them, so that each action has one consistent destination.

## Implementation Decisions

- Keep the feature within the existing server-rendered Hono JSX and HTMX edit page. Do not add a route, API, persistence field, or client-side application framework.
- Place the action entry point in its own row immediately before the Proposed Dates section. It is not a persistent or sticky control.
- Name the entry point “Organizer actions.” The menu exposes Add Proposed Date, Proposed Dates Generator, and Sharing links.
- Link to the existing Add form, Generator, and sharing-links block rather than duplicating forms or URLs. Open the mobile-collapsed Generator disclosure before navigating focus to its context.
- Close the overlay after destination selection. Temporary overlap while open is acceptable; persistent obstruction is not.
- Move focus to the destination context: its heading or disclosure summary, or the first control when no heading exists.
- Keep the two sharing links already displayed on the Organizer edit page: the Organizer team’s Participant join link and the Opponent Captain link. Do not add the other team’s Participant join link.
- Render user-facing labels through the existing localization system. Keep English and German translations aligned; French and Italian continue using the established English fallback.
- Preserve the entry point across full-page and HTMX-rendered edit states.
- The main mobile scenario is a Postponement in Voting with 20 Proposed Dates at 390 CSS px. The first date card is not required to remain above the initial fold; the related workflow-guidance issue now requires only the Proposed Dates heading there.
- The agreed rule that Confirmed closes new Proposed Date creation is tracked separately in issue 07. This feature does not wait on that follow-up.

## Testing Decisions

- Use one high-level Playwright seam at the rendered Organizer edit page. Create or seed a Voting Postponement with 20 Proposed Dates and use the shared phone viewport (390×844).
- Test what the Organizer, keyboard user, and screen-reader user can perceive and do. Prefer accessible roles, names, labels, visible destinations, and focus behavior; do not assert CSS classes or internal markup structure.
- Verify the initial action entry point, keyboard operation of the overlay, all three destinations, automatic opening of the Generator disclosure, focus movement to destination context, and overlay closure after selection.
- Verify the sharing-links destination exposes the existing Organizer team Participant link and Opponent Captain link with distinct names.
- Verify the page has no horizontal overflow and date controls remain usable after the overlay closes. Run the existing axe accessibility matcher at a stable state.
- Exercise the same edit-page behavior after an HTMX update so the entry point remains available after rerendering.
- Test against prior Playwright patterns for the edit page, responsive layouts, Generator flow, invitation links, and focus management. Reuse the existing EditPage page object and session setup rather than introducing a lower-level seam.
- Do not add isolated component tests for the action menu unless implementation introduces logic that cannot be observed through the edit-page E2E seam.

## Out of Scope

- Enforcing the Confirmed-state rule in the edit UI or POST handler; issue 07 owns that correction.
- Adding the other team’s Participant join link to the Organizer page or changing who can access sharing links.
- Replacing or moving the existing Add form, Generator, or sharing links, or creating new routes for them.
- A sticky action bar that remains available while scrolling, a desktop redesign, or a broader edit-page navigation redesign.
- Requiring the first Proposed Date card to be visible above the fold; the related workflow-guidance issue requires only the Proposed Dates heading.
- Reworking the workflow guidance itself.

## Further Notes

- Use the glossary terms **Organizer**, **Opponent Captain**, **Participant**, **Player Password**, and **Proposed Date** precisely. The Organizer may manage either the home or away team; the Organizer team’s Participant join link is not necessarily the home-team link.
- The sharing-links block contains two different destinations: a Participant join link for the Organizer’s team and an Opponent Captain management link. Keep their names distinct in the destination section.
- `Confirmed` means no additional Proposed Dates may be created until the Organizer reopens the Postponement to Voting. The rule is recorded in the domain glossary and its code enforcement is separately tracked by issue 07.
