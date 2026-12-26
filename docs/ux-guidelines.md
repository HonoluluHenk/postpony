# PostPony UX guidelines

The rules for every page, view and piece of UI text. Decided on 2026-12-19; the reasons and rejected alternatives are in [ADR-0030](adr/0030-status-driven-organizer-page-and-ui-direction.md), the sources in [the research note](research/design-system-and-ux-with-claude.md).

## Direction

- **Product:** a team captain finds a new date for a postponed league match that both teams and the hall can make.
- **Character:** brisk, exact, a little dry.
- **World:** the club's printed fixture sheet on the hall noticeboard: paper and ink.
- **Moments:** the Proposed Date row (day large, votes in colour) and, once confirmed, the date itself as the biggest thing on the page.
- **Signature:** the vote dots, one per player, wherever a date appears.

## Layout

- **Phone first.** One column, designed at 390 px, centred at about 46rem on wider screens. No sidebar.
- **320 px is the smallest supported width** (see *Screen widths*). From there on, nothing is cut off or runs over its card, open tooltips and popups included.
- **One left edge.** The site header and footer sit in the page's content column: logo, page title, content and footer start on the same left edge, and the language select ends on the content's right edge. The header's page title takes its own line under the logo. One page-width token sets the column for every page; a page that needs a wider column widens header, content and footer together.
- **Order follows the task.** If a page needs numbered instructions to be usable, reorder the page.
- **Show what the current state needs.** A page whose content depends on a status renders only what that status can use. Hide what is not usable yet, such as sharing links before a date exists.
- **Layout over labels.** Grouping, order, hierarchy and one primary action carry the meaning. Add a subtitle, helper text or section description only where the layout cannot.
- **Removal test.** For each heading, helper line, tooltip and paragraph: delete it and look at the page. If the task still works, it stays deleted.
- **The version is on every page, top and bottom** (user decision, 2026-12-26): a bug report's screenshot then names its build. It is the accepted exception to the removal test. In the header it is plain secondary text beside the logo, or under it where the row is full; in the footer it is a link to the code on GitHub.
- **Cards for repeated items only**, such as Proposed Dates. Page sections are separated by headings and space.
- **Secondary material goes in a native disclosure**, closed by default: players, votes by player, a date row's own-team votes, other dates once one is confirmed. The details behind a chip open in a popup instead (see Chips). The exception is the confirmed date's votes in the head: they belong to the result and stay in view (see Head). A disclosure that must sit on a heading's line ("Add dates") is a button with `aria-expanded` that reveals its panel under the heading.
- **Leave out what would be empty.** A section, list or button with nothing to show is not rendered, rather than shown empty.
- **One `h1` per page, no skipped level, and no heading that repeats another.**

## Actions

- **One filled button per view.** It is the next step: Generate in Draft, Confirm in Voting, calendar export in Confirmed (on the Opponent Captain page too). Two exceptions, both a list of equal choices where picking any row is the next step: Confirm is filled on each confirmable row (a disabled Confirm is outlined, never a filled block), and Select is filled on every match of the match-finding wizard's matches step (no match is preferred, so every row carries one).
- **Secondary actions use the bordered button.** Actions on a row are text buttons. A chip is a button too, but it only opens its details: a neutral one keeps the light hairline, so it does not look like a secondary action.
- **A button says what happens**: "Hide", "Delete", "Add dates". A toggle names the next action, so "Hide" becomes "Show".
- **An unavailable action stays visible and disabled, with the reason stated once** for the list, not under every row. An action that can never come back for this postponement (adding dates once the Planning Window has ended) is removed and replaced by its reason.
- **Destructive actions ask first** and say what is lost.
- **What a status locks, the server refuses too.** Hiding a control is not enough: a stale tab or a hand-made request gets an error, with the way out ("Reopen the postponement to …") where the user has one.
- **Focus stays on or near the control used** after the page updates: give every control an HTMX swap re-renders an `id`, and name a fallback heading when the control is gone.

## Colour and shape

- **Surfaces are neutral:** page `#f5f7fa`, cards `#ffffff`, raised `#eceff4`, hairlines as the text colour at about 10%.
- **Two text roles:** primary `#111827` and secondary `#4b5565`. The muted grey `#6b7487` (4.4:1) draws field and control borders only; it is too light for small text.
- **One accent:** brand indigo `#1a237e`, for the primary action, links and selection.
- **Green, amber and red carry meaning only:** votes (yes, if necessary, no), exceptions and errors.
- **Radius by size:** controls 8–10 px, cards 12 px. No pills.
- **One field style:** outlined.
- **Every control has a visible focus ring**, and text meets WCAG AA contrast.
- **Values come from the design-token layer**, which re-themes the framework in one place. Use only classes that exist in the framework or the app stylesheets.
- **No decoration** on task pages: no gradients, glows, entrance animation, or icons beside text that already says it. A chip's chevron is an accepted exception: it says "opens", which the text does not.

## Type

- IBM Plex Sans, weights 400 and 500. Hierarchy comes from size and colour. IBM Plex Sans Condensed sets the numerals of a date row.
- Titles are left-aligned, the site header's `h1` included.
- Dates, times and counts use tabular figures and one format per page. On the Organizer page that is the date row's: weekday, day and month, time, year ("Th March 5 8:00 PM 2026").

## Copy

- **Sentence case** in buttons, headings and labels, glossary terms included ("Proposed dates").
- **German uses "du"**, English "you". One form of address per page.
- **No exclamation marks**, no "please" or "sorry" as filler.
- **No helper text by default.** Add one short sentence only when a field fails without it, such as an input format.
- **Labels are not secondary text.** Every field keeps a visible label and every control an accessible name.
- **Show exceptions, not the normal state; a clear team schedule is the one normal state shown.** A checked and clear team schedule shows one neutral chip, "No other matches", on the Organizer and the Opponent Captain page alike: it tells the user the system ran the check (user decision, grilling ticket 30). A Clash on either team replaces it with one red chip that counts the Clashes. "Not checked" is shown too, as a chip where its popup has something to say and as plain text otherwise. Venue Occupancy has no all-clear chip: below its limit is not an exception, so it is shown only at the limit or when not checked. The accepted exception is the status chip ("Status: Voting") in the page head: the state is always shown (join Confirmed view aside, see Head).
- **One word per concept** across pages and roles. German: the Opponent Captain's acceptance is "angenommen" everywhere, reopening is "wieder öffnen".
- **Point only at what is on screen.** A text names only sections, links and labels the page shows in the state where the text appears, quoted by their visible label: "How it works" is open in Draft, where no "Players" section exists, so a Draft step says "anyone missing", not "missing from the list".
- **Status feedback stays**, short: "Votes saved".
- **English is read by French and Italian speakers too.** Keep it short and plain.
- **Every claim is real.** Show only data the app has. No invented counts, testimonials or logos.

| Instead of | Write |
|---|---|
| Bookmark this page! This is the only way back to this postponement: without this link, you can never access it again. Bookmark it now. | Bookmark this page. It is the only way back to this postponement. |
| Invite participants using these links: | *(nothing: two named links with copy buttons)* |
| Your votes have been saved! | Votes saved |

## Chips

A chip is a short text on a button that opens its details in a small popup (user decision, 2026-12-22). `Chip` in `src/routes/partials/chip.tsx` is the only way to render one.

- **No details, no chip.** A text with nothing more to say is plain text and does not look like a chip.
- **The text makes sense without the popup**: "Venue limit reached: 2 matches", not "Venue". A chip that repeats per row names its date for assistive tech.
- **The popup closes** on Escape, on a click outside and when another chip opens, works without JavaScript, and stays fully on screen from 320 px.
- **"Not checked" names the next step only where it helps**: the button it points to is on the page and can deliver the result.

## Page patterns

Built on the Organizer page; reuse them when another page needs the same job done.

- **Head:** the `h1` (the match-up; in Confirmed the confirmed date, with the match-up beneath it), then one meta line: original date, status, reopen count. The Status chip opens to the next steps of the page's reader (Organizer, Opponent Captain or Player); a Status without a possible step is plain text. The steps (`status_steps_*`) repeat part of "How it works" (`workflow_*`): change both texts together. In Confirmed the head of the Organizer page and of the Opponent Captain page also carries, between the match-up and the meta line, the venue of the confirmed date and the team's votes on that date. The venue is one line in the calendar export's location wording (full name, address, postal code and city), left out when the venue is not known. A location pin leads the line, hidden from assistive tech (ticket 40): the line has no label, so the pin is what marks it as a place, the accepted exception to "no icons beside text". The votes are listed by name, one player per line (vote dot, name, the vote as a word), always in view: no disclosure, no dot summary, no count (user decision, ticket 30). The Organizer page lists the Organizer's own team, the Opponent Captain page the Opponent Captain's team. The order is `h1`, match-up, venue, votes, meta line. The join page's Confirmed view leaves the status out (user decision, ticket 29): its `h1` already is the result.
- **Bookmark line:** one sentence under the head, then a named link to the page ("My organizer link") with an icon copy button, like the sharing links.
- **Sharing row:** each link named for whom it is for ("Opponent captain link (Thun)"), with a copy button named after its link. The Opponent Captain page's Confirmed view uses the same row for its team's invitation link.
- **Section heading with its action:** the `h2` and its secondary action share a line ("Proposed dates" + "Add dates"); where both don't fit (German at 390 px), the action wraps under the heading. List actions follow under it.
- **Date row:** a card. Date most prominent, then venue, the Opponent Captain's answer, check chips (each opens its details in a popup), the own team's vote dots with their count (a disclosure listing the players' votes), then the row's text buttons and its one filled action.
- **Unavailable reason:** one sentence above the list, rendered only while at least one row's action is disabled; the disabled buttons point at it with `aria-describedby`.
- **Hidden item:** flat (no card fill), greyed, marked "Hidden" when the user hid it themselves.
- **Votes table:** one date-by-player table per team in a scroll region, so a large roster scrolls inside it and never the page.

## Screen widths

Four widths, each with one purpose (user decision, 2026-12-26). Tests, screenshots and reviews use these and no other; `e2e-tests/viewports.ts` holds the sizes.

| Name | Width | The question it answers |
|---|---|---|
| `phoneSmall` | 320 px | Does it break? The smallest supported width (WCAG 2.2 AA, reflow). German and English: German is usually the tightest text, not always. |
| `phone` | 390 px | Does it look right, and does it work on a phone? |
| `tablet` | 640 px | Does it break? The tablet layout at its tightest. German. |
| `desktop` | 1280 px | Both. A wider screen gets the same content column (46rem). |

The layout changes only at the CSS breakpoints and stretches between them, so the narrowest width of a range breaks first. Accepted risk: a bug that shows only at a width in between. A new breakpoint adds a range, so it needs a width here.

## Checks

A page is done when all of these hold. How to run them is in the `app-ux-guidelines` skill.

- Looked at in a browser at `phone` and `desktop` width, with every item of the checklist below passing.
- Looked at in German and English at `phoneSmall` width for cut content.
- **Tab through the page** once: every control shows its whole focus ring, and its tooltip is readable.
- **Scroll halfway**: whatever is pinned covers the content under it.
- The layout check passes (`e2e-tests/layout.e2e.ts`): a new page or state gets its test there.
- Screenshot baseline per page and state at both widths.
- The axe matcher passes.
- The locale test passes (no exclamation marks, no formal German address).
- Design Slop Cop scores 0, or every remaining flag is a named false positive.

## Checklist

1. One filled button in the view, and it is the next step (exceptions: Confirm on each confirmable row, Select on each match in the wizard).
2. Nothing on the page is unusable in the current state.
3. The order matches the order of work.
4. Every remaining heading, helper line and paragraph survives the removal test.
5. Cards only around repeated items.
6. Every field has a visible label; every control has an accessible name.
7. One `h1`, no skipped level, no repeated heading.
8. Sentence case; "du" in German; no exclamation marks.
9. Every chip opens details; a text without details is plain text. Check chips only for exceptions and "not checked" (and the neutral "No other matches" chip for a checked and clear team schedule).
10. Colour only where it means something; surfaces neutral.
11. No pill shapes; one field style; visible focus ring.
12. No horizontal scrolling and nothing cut off from 320 px.
13. Swap test: with another product's name on it, would the page still fit? If yes, the Proposed Date row or the vote dots are not doing their job.
14. Every text points only at sections, links and labels shown in the state where it appears.
