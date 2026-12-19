# PostPony UX guidelines

The rules for every page, view and piece of UI text. Decided on 2026-12-19; the reasons and rejected alternatives are in [ADR-0030](adr/0030-status-driven-organizer-page-and-ui-direction.md), the sources in [the research note](research/design-system-and-ux-with-claude.md).

The redesign tickets under `.scratch/organizer-redesign/` bring the app in line with these rules. Until they land, the rules describe the target, not every current page.

## Direction

- **Product:** a team captain finds a new date for a postponed league match that both teams and the hall can make.
- **Character:** brisk, exact, a little dry.
- **World:** the club's printed fixture sheet on the hall noticeboard: paper and ink.
- **Moments:** the Proposed Date row (day large, votes in colour) and, once confirmed, the date itself as the biggest thing on the page.
- **Signature:** the vote dots, one per player, wherever a date appears.

## Layout

- **Phone first.** One column, designed at 390 px, centred at about 46rem on wider screens. No sidebar.
- **Order follows the task.** If a page needs numbered instructions to be usable, reorder the page.
- **Show what the current state needs.** A page whose content depends on a status renders only what that status can use. Hide what is not usable yet, such as sharing links before a date exists.
- **Layout over labels.** Grouping, order, hierarchy and one primary action carry the meaning. Add a subtitle, helper text or section description only where the layout cannot.
- **Removal test.** For each heading, helper line, tooltip and paragraph: delete it and look at the page. If the task still works, it stays deleted.
- **Cards for repeated items only**, such as Proposed Dates. Page sections are separated by headings and space.
- **Secondary material goes in a native disclosure**, closed by default: players, per-player votes, other dates once one is confirmed.
- **One `h1` per page, no skipped level, and no heading that repeats another.**

## Actions

- **One filled button per view.** It is the next step: Generate in Draft, Confirm in Voting, calendar export in Confirmed.
- **Secondary actions use the bordered button.** Actions on a row are text buttons.
- **A button says what happens**: "Hide", "Delete", "Add dates". A toggle names the next action, so "Hide" becomes "Show".
- **An unavailable action stays visible and disabled, with the reason stated once** for the list, not under every row.
- **Destructive actions ask first** and say what is lost.

## Colour and shape

- **Surfaces are neutral:** page `#f5f7fa`, cards `#ffffff`, raised `#eceff4`, hairlines as the text colour at about 10%.
- **Three text roles:** primary `#111827`, secondary `#4b5565`, muted `#6b7487`.
- **One accent:** brand indigo `#1a237e`, for the primary action, links and selection.
- **Green, amber and red carry meaning only:** votes, exceptions and errors.
- **Radius by size:** controls 8–10 px, cards 12 px. No pills.
- **One field style:** outlined.
- **Every control has a visible focus ring**, and text meets WCAG AA contrast.
- **Values come from the design-token layer**, which re-themes the framework in one place. Use only classes that exist in the framework or the app stylesheets.
- **No decoration** on task pages: no gradients, glows, entrance animation, or icons beside text that already says it.

## Type

- IBM Plex Sans, weights 400 and 500. Hierarchy comes from size and colour.
- Titles are left-aligned.
- Dates, times and counts use tabular figures and one format per page.

## Copy

- **Sentence case** in buttons, headings and labels, glossary terms included ("Proposed dates").
- **German uses "du"**, English "you". One form of address per page.
- **No exclamation marks**, no "please" or "sorry" as filler.
- **No helper text by default.** Add one short sentence only when a field fails without it, such as an input format.
- **Labels are not secondary text.** Every field keeps a visible label and every control an accessible name.
- **Show exceptions, not the normal state.** No chip for "all clear". "Not checked" keeps one, so a missing chip always means checked and clear.
- **Status feedback stays**, short: "Votes saved".
- **English is read by French and Italian speakers too.** Keep it short and plain.
- **Every claim is real.** Show only data the app has. No invented counts, testimonials or logos.

| Instead of | Write |
|---|---|
| Bookmark this page! This is the only way back to this postponement: without this link, you can never access it again. Bookmark it now. | Bookmark this page. It is the only way back to this postponement. |
| Invite participants using these links: | *(nothing: two named links with copy buttons)* |
| Your votes have been saved! | Votes saved |

## Checks

A page is done when all of these hold. How to run them is in the `app-ux-guidelines` skill.

- Looked at in a browser at 390 px and 1280 px, with every item of the checklist below passing.
- Screenshot baseline per page and state at both widths.
- The axe matcher passes.
- The locale test passes (no exclamation marks, no formal German address).
- Design Slop Cop scores 0, or every remaining flag is a named false positive.

## Checklist

1. One filled button in the view, and it is the next step.
2. Nothing on the page is unusable in the current state.
3. The order matches the order of work.
4. Every remaining heading, helper line and paragraph survives the removal test.
5. Cards only around repeated items.
6. Every field has a visible label; every control has an accessible name.
7. One `h1`, no skipped level, no repeated heading.
8. Sentence case; "du" in German; no exclamation marks.
9. Chips only for exceptions and "not checked".
10. Colour only where it means something; surfaces neutral.
11. No pill shapes; one field style; visible focus ring.
12. No horizontal scrolling at 390 px.
13. Swap test: with another product's name on it, would the page still fit? If yes, the Proposed Date row or the vote dots are not doing their job.
