# Design system and user-friendly UX with Claude Code

Research date: 2026-12-19. Repo state: `706ed13`. Read-only for app code.

Question: what workflows, artifacts and guardrails make Claude Code produce a consistent, usable UI that does not look AI-generated, and how does that apply to PostPony (Hono JSX + HTMX + BeerCSS/Material 3)?

Stated owner requirement, treated as a rule and not as a finding: **avoid unnecessary secondary labels and descriptions; let the layout do the explaining.**

Markers used below: **[V]** verified in a primary source or in the repo, **[I]** my inference.

## Summary

- **Claude Code cannot see PostPony's UI skills.** It loads project skills from `.claude/skills/` and reads nothing under `.agents/` ([skills](https://code.claude.com/docs/en/skills#where-skills-live), [memory](https://code.claude.com/docs/en/memory#agents-md)). Only 27 of 52 skills are linked there, and none of `css-styling`, `semantic-html`, `htmx`, `frontend-design`, `web-design-guidelines` or any `app-*` skill is among them. **[V]**
- **The design system is documented as CSS mechanics only.** `css-styling` covers tokens and the cascade. Nothing states a visual direction, which component fits which job, the action hierarchy, page patterns or a voice for copy. No ADR covers UX; ADR-0004 covers accessibility only. **[V]**
- **The existing documentation is already wrong in a way that shows on screen.** `css-styling` lists `.outline` as a BeerCSS variant. BeerCSS has no such class (its variant is `border`, see [BUTTON.md](https://github.com/beercss/beercss/blob/main/docs/BUTTON.md)), so all 13 `class="button outline"` usages render as filled primary buttons. The edit page therefore shows about seven equal-weight primary buttons. **[V]**
- **Anthropic's guidance is: write the direction down, load it on demand, and give Claude a check it can run.** Skills deliver design context when needed ([blog](https://www.claude.com/blog/improving-frontend-design-through-skills)), a stated brief overrides the model's defaults ([frontend-design skill](https://github.com/anthropics/skills/blob/main/skills/frontend-design/SKILL.md)), and screenshots are a valid pass/fail check ([best practices](https://code.claude.com/docs/en/best-practices)). **[V]**
- **The owner's principle is well supported, with one limit.** NN/g, Material 3 and GOV.UK all say to cut explanatory text and let order, grouping and one emphasised action carry meaning. WCAG 2.2 still requires a visible label or instruction on every input (3.3.2) and descriptive headings and labels (2.4.6). The principle removes secondary text, not labels. **[V]**
- **The organizer edit page explains itself in prose because its layout does not follow the workflow.** The five "How it works" steps run propose, share, send, await, confirm. The page runs bookmark, instructions, status, links, players, generator. Reordering by status makes the instructions redundant. **[V] for the observation, [I] for the remedy**
- **Several "AI-generated" tells named by Anthropic are present today**: everything in cards, a middle-dot meta string in the headline, spaced em-dash labels, tinted near-black for text, one soft grey shadow, uniform emphasis. Copy tells are present too: exclamation marks, Title Case, and a German locale that mixes "Sie" (20 lines) with "du" (16 lines) against the `AGENTS.md` rule. **[V]**
- **No new dependency is needed.** Everything recommended uses Playwright features already installed, the existing skill mechanism, and one locale test.

## Findings

### 1. Claude Code: where design guidance belongs

| Mechanism | What the docs say | Use for |
|---|---|---|
| `AGENTS.md` / `CLAUDE.md` | Loaded every session. Claude Code reads `AGENTS.md` when no `CLAUDE.md` exists, but nothing under `.agents/` ([memory](https://code.claude.com/docs/en/memory#agents-md)). Target under 200 lines; longer files "reduce adherence"; contradictory instructions get picked "arbitrarily" ([memory](https://code.claude.com/docs/en/memory)). | Two or three always-true UI rules and the verify command |
| Skills | Description always in context, body loads when relevant. Keep `SKILL.md` under 500 lines. A `paths` frontmatter field activates a skill when matching files are touched ([skills](https://code.claude.com/docs/en/skills)). "Only add context Claude doesn't already have" ([skill best practices](https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices)). | The design system itself |
| `.claude/rules/` with `paths` | Loads only when Claude works with matching files ([memory](https://code.claude.com/docs/en/memory#path-specific-rules)). | Alternative to a skill for short rules |
| Hooks | "Deterministic control: certain actions always happen rather than relying on the LLM." A `Stop` hook can send Claude back to work ([hooks guide](https://code.claude.com/docs/en/hooks-guide), [best practices](https://code.claude.com/docs/en/best-practices)). | Enforcement, only if drift recurs |
| Subagents | Fresh context; do not see the conversation or already-invoked skills ([subagents](https://code.claude.com/docs/en/sub-agents)). | Unanchored UI review. A subagent implementing UI needs the design skill named in its prompt |
| Browser | Claude in Chrome supports "design verification" and checking "visual regressions" ([chrome](https://code.claude.com/docs/en/chrome)). `/verify` builds and runs the app and "catches the kind of problem that tests and typechecks miss" ([best practices](https://code.claude.com/docs/en/best-practices)). | The visual loop |

Further points, all **[V]**:

- "Give Claude something it can run that comes back pass or fail." A browser screenshot next to the mockup is listed as such a check, and "the single most useful line in your `CLAUDE.md` is the command that runs it" ([best practices](https://code.claude.com/docs/en/best-practices)).
- Ask for evidence: "the command it ran and its output, or the screenshot" (same page).
- Point at an existing pattern instead of describing one: "follow the pattern in HotDogWidget.php … no new libraries" (same page). For UI this means reference screens and reference components.
- `CLAUDE.md` and memory "aren't enforced configuration". "The more specific and concise your instructions, the more consistently Claude follows them" ([memory](https://code.claude.com/docs/en/memory)).

### 2. Encoding a design system for an agent

- **Tokens.** The [Design Tokens Format Module 2025.10](https://www.designtokens.org/tr/2025.10/format/) is "a file format to exchange design tokens between different tools". It is a Community Group report, "not a W3C Standard". It defines `$value`, `$type`, `$description` and `{group.token}` aliases. **[V]** PostPony has one consumer (CSS) and no design tool, so `design-tokens.css` is already the right single source. Converting to DTCG JSON would add a build step for no gain. **[I]**
- **Duplicated catalogs drift.** `css-styling` re-lists every token value. It already names a `--monospace-font` token that `design-tokens.css` does not define. **[V]** The skill should point at the token file and keep only rules. **[I]**
- **Screenshot baselines.** Playwright's `toHaveScreenshot()` compares against a stored reference and must run "in the same environment where the baseline screenshots were generated" ([Playwright](https://playwright.dev/docs/test-snapshots)). **[V]** PostPony has seven baselines: start, scrape-leagues, four edit states, and the join register page. There is none for the vote page, the confirmed view, later wizard steps or a phone viewport. **[V]**
- **Aria snapshots.** `toMatchAriaSnapshot` stores "a YAML representation of the accessibility tree" to verify "the page structure remains consistent" ([Playwright](https://playwright.dev/docs/aria-snapshots)). **[V]** It is unused here (0 occurrences). It would make every added heading, helper paragraph or button show up as a reviewable diff. **[I]**
- **axe.** "Automated accessibility tests can detect some common accessibility problems … many accessibility problems can only be discovered through manual testing" ([Playwright](https://playwright.dev/docs/accessibility-testing)). **[V]** The `toBeAccessible` matcher is a floor. It cannot judge hierarchy, order or wording.

### 3. BeerCSS and Material 3

BeerCSS **[V]**:

- Structure is settings, elements and helpers ([INDEX.md](https://github.com/beercss/beercss/blob/main/docs/INDEX.md)). Documented elements include button, card, chip, dialog, expansion, list, snackbar, tabs, table, tooltip, progress and input types ([docs](https://github.com/beercss/beercss/tree/main/docs)).
- Theming is done by overriding the Material CSS variables (`--primary`, `--surface`, …) or by calling `ui("theme", color)` ([SETTINGS.md](https://github.com/beercss/beercss/blob/main/docs/SETTINGS.md)).
- Button helpers are `fill`, `border`, `primary`, `secondary`, `tertiary`, shapes and sizes. There is no `outline` ([BUTTON.md](https://github.com/beercss/beercss/blob/main/docs/BUTTON.md)); the vendored `beer.min.css` contains no `.outline` selector.

Material 3 (pages read in a headless browser, since m3.material.io needs JavaScript) **[V]**:

- **Action emphasis.** "Use visually-prominent filled buttons for the most important actions." "Too many buttons on a screen can disrupt the visual hierarchy." Outlined buttons are for actions "that are important, but aren't the primary action". Low-priority actions go into "overflow menus or as icon buttons" ([buttons](https://m3.material.io/components/buttons/guidelines)).
- **Button labels.** "Very brief, ideally 1–3 words. Use sentence case" (same page).
- **Cards.** "Don't force content into cards when spacing, headlines, or dividers would create a simpler visual hierarchy" ([cards](https://m3.material.io/components/cards/guidelines)).
- **Text fields.** Label text must "always be visible" and "be short and clear". Supporting text is used to mark required or optional fields. Error text replaces supporting text and "should describe how to fix it" ([text fields](https://m3.material.io/components/text-fields/guidelines)).
- **Writing.** Sentence case for "titles, headings, labels, menu items … and buttons". "Don't mix different forms of address in the same screen" ("my" with "your"). "Avoid using exclamation marks for empty states and common tasks." "Em dashes are best avoided in UX writing" ([best practices](https://m3.material.io/foundations/content-design/style-guide/ux-writing-best-practices), [word choice](https://m3.material.io/foundations/content-design/style-guide/word-choice), [grammar](https://m3.material.io/foundations/content-design/style-guide/grammar-and-punctuation)).
- **Steppers.** The [M3 component index](https://m3.material.io/components) lists no stepper. M3 gives no multi-step pattern; GOV.UK and WAI fill that gap below.

### 4. UX sources for form-heavy flows

Structure and steps **[V]**:

- "Start with one thing per page": one piece of information, one decision or one question. It helps people "understand what you're asking them to do" and "find their way through an unfamiliar process" ([GOV.UK form structure](https://www.gov.uk/service-manual/design/form-structure)).
- Question pages need a back link at the top, a page heading and a continue button. The label or legend can be the page heading, so screen-reader users "only hear the contents once" ([question pages](https://design-system.service.gov.uk/patterns/question-pages/)).
- "The first step of a form should explain how many steps will follow"; put progress in `<title>` ([WAI multi-page forms](https://www.w3.org/WAI/tutorials/forms/multi-page/)).
- Task lists suit "longer transactions … over a number of sessions" with a status per task. "Try to simplify the transaction before you use" one ([GOV.UK](https://design-system.service.gov.uk/patterns/complete-multiple-tasks/)).
- Progressive disclosure: "Initially, show users only a few of the most important options. Offer a larger set of specialized options upon request" ([NN/g](https://www.nngroup.com/articles/progressive-disclosure/)).
- Empty states should communicate status and "provide direct pathways for getting started with key tasks" ([NN/g](https://www.nngroup.com/articles/empty-state-interface-design/)).
- Natural order: make "information appear in a natural and logical order" ([NN/g heuristic 2](https://www.nngroup.com/articles/ten-usability-heuristics/)).

Actions **[V]**:

- "Avoid using multiple default buttons on a single page. Having more than one main call to action reduces their impact." "Pages with too many calls to action make it hard for users to know what to do next" ([GOV.UK button](https://design-system.service.gov.uk/components/button/)).
- A clear hierarchy "guides the eye to the most important elements" and comes from "color and contrast, scale, and grouping" ([NN/g](https://www.nngroup.com/articles/visual-hierarchy-ux-definition/)).

Errors and status **[V]**:

- WCAG 2.2: errors identified in text (3.3.1), suggestions given (3.3.3), status messages exposed without moving focus (4.1.3), no re-entry of data already given (3.3.7), 24 px minimum targets (2.5.8), focus never fully hidden (2.4.11), reversible or confirmed data deletion (3.3.4) ([WCAG 2.2](https://www.w3.org/TR/WCAG22/)).
- Error text: "Describe what has happened and tell them how to fix it." Avoid "please", "sorry", "valid" and "invalid" ([GOV.UK error message](https://design-system.service.gov.uk/components/error-message/)). Always show a summary, move focus to it, and prefix the `<title>` with "Error:" ([error summary](https://design-system.service.gov.uk/components/error-summary/)).
- Dialogs: focus moves in on open and returns to the invoking element on close ([APG modal dialog](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/)).

HTMX **[V]** ([docs](https://htmx.org/docs/)):

- "The normal HTML accessibility recommendations apply": semantic HTML, visible focus, labels on all fields.
- `hx-boost` degrades gracefully without JavaScript.
- htmx "does not report the validation to the users by default and you should always enable this option by setting `htmx.config.reportValidityOfForms` to `true`". `ui.js` sets only `defaultSwapStyle`.
- `hx-indicator`, `hx-disabled-elt` and `hx-sync` cover loading state and double submits.

### 5. The owner's principle: secondary text out, layout in

What the sources support **[V]**:

- "Interfaces should not contain information that is irrelevant or rarely needed. Every extra unit of information … competes with the relevant units of information and diminishes their relative visibility" ([NN/g heuristic 8](https://www.nngroup.com/articles/ten-usability-heuristics/)).
- "It's best if the system doesn't need any additional explanation" (NN/g heuristic 10, same page).
- Hint text only for "help that's relevant to the majority of users", kept "to a single short sentence". "If you need to give a long, detailed explanation, do not use hint text" ([GOV.UK text input](https://design-system.service.gov.uk/components/text-input/), [question pages](https://design-system.service.gov.uk/patterns/question-pages/)).
- Information "only some users will need" goes behind a details element; never hide what the majority needs ([GOV.UK details](https://design-system.service.gov.uk/components/details/)).
- Layout carries meaning: "Design elements near each other are perceived as related" ([NN/g proximity](https://www.nngroup.com/articles/gestalt-proximity/)). "Visually group related labels and fields" ([NN/g forms](https://www.nngroup.com/articles/web-form-design/)).
- Anthropic's skill lists "adding unnecessary typographic labels above content" as a tell, and says words appear "for one reason: to make it easier to understand and use" ([frontend-design](https://github.com/anthropics/skills/blob/main/skills/frontend-design/SKILL.md)).

The limit the same sources set **[V]**:

- "Labels or instructions are provided when content requires user input" (WCAG 3.3.2, Level A). "Headings and labels describe topic or purpose" (2.4.6, AA). Structure conveyed visually must be programmatically determinable (1.3.1, A) ([WCAG 2.2](https://www.w3.org/TR/WCAG22/)).
- A visible label may be hidden only when "the purpose may be clear enough from the context", and it must stay in the code ([WAI labels](https://www.w3.org/WAI/tutorials/forms/labels/)).
- Placeholder text is not a label substitute ([GOV.UK](https://design-system.service.gov.uk/components/text-input/), [NN/g](https://www.nngroup.com/articles/form-design-placeholders/)).
- Format requirements must be stated: "Explain any input or formatting requirements" ([NN/g forms](https://www.nngroup.com/articles/web-form-design/)).

Working rule derived from both sides **[I]**: every control keeps its label and accessible name. Subtitles, helper lines, section descriptions, repeated headings and explanatory paragraphs are off by default and have to earn their place.

### 6. Not looking AI-generated

What Anthropic says the default look is **[V]**:

- Without guidance models produce "Inter fonts, purple gradients on white backgrounds, and minimal animations". The cause is "distributional convergence": safe choices dominate the training data ([blog](https://www.claude.com/blog/improving-frontend-design-through-skills)).
- The prompting docs call this the "AI slop" aesthetic and list overused fonts, "purple gradients on white backgrounds", "predictable layouts and component patterns" and "cookie-cutter design that lacks context-specific character" ([prompting best practices](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices#frontend-design)). The [cookbook](https://github.com/anthropics/claude-cookbooks/blob/main/coding/prompting_for_frontend_aesthetics.ipynb) gives three strategies: guide specific design dimensions, reference inspirations, call out the common defaults.
- The current [frontend-design skill](https://github.com/anthropics/skills/blob/main/skills/frontend-design/SKILL.md) (the vendored copy in `.agents/skills/frontend-design/` matches upstream) names the tells more precisely:
  - "the SaaS-card kit: content chopped into identical rounded cards, one border-radius on everything regardless of hierarchy, the same soft grey shadow"
  - "a tracked-out ALL-CAPS eyebrow label above every heading"
  - "meta strings joined with middle dots ('A · B · C')"
  - "labels built as 'WORD — fragment' with a spaced em dash"
  - "tinted near-black (#0B0B0B, #111) standing in for black"
  - "a monospace face for small data labels" and "a '→' appended to link and button text"
  - numbered markers where the content is not a sequence; hover and entrance motion on everything.

What it recommends **[V]** (same skill):

- "Where the brief pins down a visual direction, follow it exactly." Where it leaves an axis free, do not spend that freedom on a default.
- Plan a compact token system first (4 to 6 named colours, type roles, layout concept, principles), review it against the brief, then build.
- "Spend your boldness in one place … keep everything around it quiet and disciplined, and cut any decoration that does not serve the brief."
- Critique your own work "taking screenshots to review".
- Copy: name things as users understand them; "A CTA says exactly what happens"; "An action keeps the same name through the whole flow"; "Errors don't apologize"; "An empty screen is an invitation to act"; sentence case; "Let each written element do exactly one job."

Tells beyond visuals, with a source where one exists:

| Tell | Source |
|---|---|
| Over-eager copy, exclamation marks | M3: avoid exclamation marks "for empty states and common tasks" ([grammar](https://m3.material.io/foundations/content-design/style-guide/grammar-and-punctuation)) **[V]** |
| Redundant headings and helper text | NN/g heuristic 8; GOV.UK hint text; frontend-design "unnecessary typographic labels" **[V]** |
| Everything in cards | M3 cards "don't force content into cards"; frontend-design "SaaS-card kit" **[V]** |
| Uniform emphasis, no clear primary action | GOV.UK button; M3 buttons **[V]** |
| Explaining the UI instead of designing it | NN/g heuristic 10 **[V]** |
| Excess icons and emoji | No primary source found for this as an AI tell. **[I]** |
| Polite filler in errors ("Please", "Sorry") | GOV.UK error message **[V]**; that this is an AI tell is **[I]** |

Applying this to a constrained stack **[I]** unless marked:

- The 2025 blog prompt asks for "atmosphere", gradients and staggered motion. That targets landing pages. For a utility app the relevant parts of Anthropic's guidance are the newer skill's restraint, hierarchy and copy sections.
- PostPony already made one deliberate type choice: self-hosted IBM Plex Sans (arc42 8.11). The blog lists the "IBM Plex family" among good "technical" choices. **[V]** Keep it and make it carry more of the hierarchy (weight and size contrast).
- Material 3 through BeerCSS supplies recognisable defaults: pill buttons, lavender-tinted surfaces generated from the seed colour, outlined floating-label fields. Distinctiveness within the system comes from the levers BeerCSS exposes: the colour variables, shape helpers, density through the spacing tokens, and type. Changing the surface tint is the single largest visual change available without leaving the framework.
- Tone lives in `src/locales/en.json` and `de.json`. German must be informal "du" (`AGENTS.md`). fr-CH and it-CH users read the English text (ADR-0016), so English copy must be short and plain enough for non-native readers. That is a second argument for less text.

Guardrails that keep it that way **[I]**:

| In the design-system skill (judgement) | Checked mechanically |
|---|---|
| A stated visual direction in five lines or fewer | Locale test: no `!`, no ` — `, no `Sie/Ihr` in `de.json` |
| Do / don't list with the tells above | Screenshot baselines per screen and state, phone and desktop |
| Voice and tone rules with three before/after examples | Aria snapshot per screen, so new headings or paragraphs show as a diff |
| Reference screens (the committed baselines) | axe (`toBeAccessible`), already in place |
| The removal test for copy (section 7) | Lint for class names that exist in neither BeerCSS nor app CSS (optional) |

## Applied to PostPony

Lazy-senior-dev reading: no new dependency, fewest files, prefer deleting text and classes over adding components.

### A. Artifacts and guardrails (in priority order)

1. **Make the UI skills visible to Claude Code.** Add `.claude/skills/` symlinks for `css-styling`, `app-route-handlers`, `app-testing`, `app-localization`, `app-npm-scripts`, `semantic-html` and `htmx`, using the same pattern as the 27 existing links. Fix `AGENTS.md`, which refers to the `testing` and `localization` skills; their names are `app-testing` and `app-localization`. Basis: [skills](https://code.claude.com/docs/en/skills#where-skills-live), [memory](https://code.claude.com/docs/en/memory#agents-md).
2. **Turn `css-styling` into the one design-system skill.** Do not add a second document. Delete the duplicated token tables and point at `design-tokens.css`. Fix `.outline` to `border`. Add four short sections:
   - Direction: five lines at most, decided by the owner (see open questions).
   - Action hierarchy: one filled button per view; `border` for secondary; text links or icon buttons for the rest.
   - Page patterns: which BeerCSS element for which job, and when not to use a card.
   - Copy: the rules in section C.

   Add `paths` frontmatter for `src/routes/**/*.tsx`, `src/public/assets/css/**` and `src/locales/*.json` so it loads when UI files are touched. `paths` is a Claude Code field; whether other agents ignore it cleanly is unverified. Basis: [skills](https://code.claude.com/docs/en/skills), [blog](https://www.claude.com/blog/improving-frontend-design-through-skills).
3. **Record the decisions in one ADR** (next free number is 0030): layout explains, one primary action, sentence case, "du", status-driven organizer page. The repo already keeps decisions in ADRs, and the skill then has something stable to cite.
4. **Add a visual check Claude can run, and name it in `AGENTS.md`.** One line: for UI changes, screenshot the changed screen at 390 px and 1280 px, compare with the committed baseline, and report the screenshot. A Playwright MCP server was available in this research session and `.playwright-mcp/` is already gitignored; whether it is configured for every contributor is unverified. Add baselines for the vote page, the confirmed view, the match-selection step and a phone-width edit page. Basis: [best practices](https://code.claude.com/docs/en/best-practices), [Playwright](https://playwright.dev/docs/test-snapshots).
5. **One locale test.** Assert no `!`, no ` — `, and no `Sie|Ihr|Ihnen` in `de.json`, with an explicit allowlist. Basis: [M3 grammar](https://m3.material.io/foundations/content-design/style-guide/grammar-and-punctuation), `AGENTS.md`.
6. **Aria snapshots for the organizer and vote pages.** Built into Playwright. They make added headings and helper text visible in review. Basis: [Playwright](https://playwright.dev/docs/aria-snapshots).
7. **Give `frontend-design` a brief or leave it unlinked.** It instructs the agent to create a distinct identity per brief. Without a written direction it would re-style on every use. With item 2 in place it follows the direction "exactly". Basis: the skill text.
8. **Hooks: not yet.** `npm run verify` already gates changes. Add a `Stop` hook only if agents keep skipping the visual check ([hooks guide](https://code.claude.com/docs/en/hooks-guide)).

Not recommended: DTCG JSON tokens, a component library, a Storybook-style catalogue. None has a second consumer here.

### B1. Organizer flow (do first)

Observations come from the committed baselines `edit-empty` and `edit-with-votes` and from the component code. The baselines may lag the code.

| # | Change | Where | Principle |
|---|---|---|---|
| O1 | **One filled button per view.** Replace `outline` with BeerCSS `border` on the 13 buttons that already intend it. Then demote Export, Refresh, Add player and Organizer actions. In Draft, Generate is primary. In Voting, nothing is primary until a date can be confirmed. | `edit/id/edit.tsx`, `proposed-dates-section.tsx`, `team-section.tsx` | [GOV.UK button](https://design-system.service.gov.uk/components/button/), [M3 buttons](https://m3.material.io/components/buttons/guidelines) |
| O2 | **Order the page by status so it follows the workflow.** Draft: date creation (generator and single add) is the main column, nothing else competes. Voting: sharing links first, then the dates. Confirmed: the confirmed date. Today the generator, which is step 1, is the last sidebar block. | `EditGrid` in `edit.tsx` | [NN/g heuristic 2](https://www.nngroup.com/articles/ten-usability-heuristics/), [empty states](https://www.nngroup.com/articles/empty-state-interface-design/), [progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/) |
| O3 | **Drop the "Organizer actions" dialog once O2 lands.** It is a jump menu that compensates for the page order (`.scratch/organizer-edit-ux/spec.md`). | `edit.tsx` | NN/g heuristic 8 |
| O4 | **Hide what is not yet usable.** Sharing links and both player lists are shown in Draft, before any date exists to vote on. | `edit.tsx` | NN/g heuristic 8 |
| O5 | **Fewer cards.** Status, links, players, generator, instructions, each vote summary and each date row are separate bordered cards. Keep cards for date rows, which are repeated items on one subject. Use headings and spacing for the rest. | `schedule.css` (`.side-block`) | [M3 cards](https://m3.material.io/components/cards/guidelines) |
| O6 | **Generator as a compact grid.** Seven weekdays times two stacked fields make a column well over 1000 px tall in a 300 px sidebar. Render one row per weekday with Time and Limit columns. Put the venue limits behind a disclosure if most organizers leave them at "No limit". | `GenerateForm` | [NN/g forms](https://www.nngroup.com/articles/web-form-design/), progressive disclosure. Touches ADR-0021 and ADR-0029 |
| O7 | **Wizard: show progress and move Back to the top.** Put "Step 2 of 4" in `<title>` and the heading area. The four steps already follow one thing per page. | `create/scrape/*.tsx` | [WAI multi-page](https://www.w3.org/WAI/tutorials/forms/multi-page/), [question pages](https://design-system.service.gov.uk/patterns/question-pages/) |
| O8 | **Match selection: name the action.** Every row has a button called "Select". Use "Postpone" or make the row the target, so the accessible name is unique in context. | `create/scrape/matches.tsx`, key `scrape_select` | WCAG 2.4.6; frontend-design "a CTA says exactly what happens" |
| O9 | **Turn on native validation reporting** with `htmx.config.reportValidityOfForms = true`. Check the option against the vendored htmx version first. | `public/assets/js/ui.js` | [htmx docs](https://htmx.org/docs/) |

Secondary text that can go in the organizer flow:

| Text (`en.json` / `de.json` key) | File | Made redundant by | Verdict |
|---|---|---|---|
| `workflow_heading`, `workflow_organizer_step1`–`5` | `partials/workflow-instructions.tsx` | O2: the page order is the workflow | Remove |
| `workflow_sort_tip` | same | The availability sort already renders band headings with tooltips | Remove |
| `workflow_organizer_confirmed` | same | A Confirmed status and a visible Reopen button | Remove |
| `confirm_not_accepted`, repeated under every row | `proposed-dates-section.tsx` | Show Confirm only on accepted rows, or show a row status such as "Waiting for opponent" | Remove the paragraph; product decision on the replacement |
| `proposed_dates_generate_help` | `GenerateForm` | O6: a Time column with empty cells reads as "skip this day" | Remove after O6 |
| `proposed_dates_generate_venue_limit_label` ("Venue match limit (Mo)", seven times) | `GenerateForm` | O6: a column header | Keep as accessible name, drop as visible label |
| `organizer_join_note` | `edit.tsx` | Nothing; it is a rarely needed hint | Remove, or move behind the link's own label |
| `invite_link_label` ("Invite participants using these links:") | `edit.tsx` | A heading "Share" above two clearly named links | Shorten to a two-word heading |
| `bookmark_edit_title`, `bookmark_edit_hint`, `copy_edit_url_label` | `edit.tsx` | Merge into one line plus the copy button | **Keep the message.** Losing the link loses the postponement, so this is error prevention (NN/g heuristic 5). Drop the exclamation mark |
| `venue_occupancy_clean`, `clash_check_clean` chips on every row | `DateChips` | Show chips for exceptions only | **Product decision.** "Not checked" must stay distinguishable from "clean" (issue 04) |
| `scrape_choose_match` used as both `<h2>` and `<caption>` | `create/scrape/matches.tsx` | Keep the caption for the table's accessible name and hide it visually, or drop the `<h2>` | Remove one |
| `welcome`, `tagline`, nav label `main_actions` | `routes/index.tsx` | A single button needs no "Main actions" navigation landmark; the tagline is marketing copy | Keep one line that says what the app does |

Text that must stay: every field label (`proposed_date_time_label`, From, To, Venue, Time, `new_player_name`), all error messages, `delete_proposed_date_confirm_message` (it explains the consequence, per [M3](https://m3.material.io/foundations/content-design/style-guide/ux-writing-best-practices)), `proposed_dates_none` and status text.

### B2. Team views (second)

Based on the `join` baseline and the code in `src/routes/join/`. No baseline exists for the vote or confirmed pages, so those points come from the markup only.

| # | Change | Where | Principle |
|---|---|---|---|
| T1 | **Remove the duplicated heading.** "Join the Postponement" appears as the page `<h1>` and again as `<h2>` directly below. Make the question the heading: "Who are you?". | `join/join.tsx`, key `join_title` | [Question pages](https://design-system.service.gov.uk/patterns/question-pages/), NN/g heuristic 8 |
| T2 | **Constrain the form width and put Continue under the fields.** At 1280 px the name field spans the page and the button sits at the far right edge. | `join.tsx` | [NN/g forms](https://www.nngroup.com/articles/web-form-design/), [proximity](https://www.nngroup.com/articles/gestalt-proximity/) |
| T3 | **Save is the only filled button on the vote page.** The three "Set all" buttons are filled as well. | `join/vote.tsx` | [GOV.UK button](https://design-system.service.gov.uk/components/button/) |
| T4 | **Confirmed view: the date is the heading.** Today the heading says "Postponement Confirmed" and the date sits in a chip below a sentence. | `join/confirmed-info.tsx` | [NN/g visual hierarchy](https://www.nngroup.com/articles/visual-hierarchy-ux-definition/) |
| T5 | **Add baselines** for vote and confirmed at phone width. Players mostly open the link on a phone **[I]**. | `e2e-tests/join-voting.e2e.ts` | [best practices](https://code.claude.com/docs/en/best-practices) |

Secondary text that can go in the team views:

| Text (key) | File | Made redundant by | Verdict |
|---|---|---|---|
| `join_title` as `<h2>` | `join.tsx` | T1 | Remove |
| `join_or_new` ("Not in the list?") plus `join_new_player` ("Or enter your name") | `join.tsx` | One label: "Not in the list? Enter your name" | Merge; a visible label must remain (WCAG 3.3.2) |
| `vote_intro` (paragraph plus a three-item list explaining Yes, If necessary, No) | `join/vote.tsx` | The option labels. Only "If necessary" needs help | Remove; rename the option or keep one short hint on it |
| `vote_yes_tooltip`, `vote_no_tooltip` | `vote.tsx` | They restate "Yes" and "No" | Remove |
| `vote_if_necessary_tooltip` | `vote.tsx` | Nothing | Keep, or fold into the label |
| `vote_calendar_hint` (multi-sentence paragraph) | `vote.tsx` | The "Export as calendar (.ics)" button beside the dates | Remove, or reduce to a single short hint under the button |
| `confirmed_view_info` ("Voting is closed. This date has been locked in.") | `confirmed-info.tsx` | T4 | Remove |
| `vote_updated` ("Your votes have been saved!") | `vote.tsx` | Nothing; status feedback is required (NN/g heuristic 1, WCAG 4.1.3) | Keep, as "Votes saved" |
| `vote_no_dates` | `vote.tsx` | Nothing; it communicates system status | Keep |

### C. "Does not look AI-generated" checklist (both flows)

Wording is meant for the design-system skill, so a future agent session can apply it.

Copy:

1. **Removal test.** For each heading, subtitle, helper line, tooltip and paragraph: delete it and look at the screen. If the user can still complete the task, it stays deleted.
2. **No helper text by default.** Add one only when the field fails without it, for example an input format. One short sentence at most.
3. **Labels are not secondary text.** Every input keeps a visible label and every control an accessible name (WCAG 3.3.2, 2.4.6).
4. **A heading appears once.** Never repeat the page title as a section heading.
5. **Sentence case** for buttons, headings and labels. Glossary terms are an open question.
6. **No exclamation marks, no spaced em dashes, no "Please" or "Sorry".** Currently: `bookmark_edit_title`, `proposed_date_added`, `vote_updated`; nine lines containing an em dash in `en.json`.
7. **One form of address per screen.** English "you"; German "du". Currently "My team invitation link" sits beside "your team's invitation link", and `de.json` has 20 "Sie" lines.
8. **Buttons say what happens** and keep the same name in the confirmation message.

Layout and visuals:

9. **One filled button per view.** Everything else is `border`, a link or an icon button.
10. **A card needs a reason.** Use cards for repeated items. Use headings and spacing for page sections.
11. **Show exceptions, not the normal state.** No chip for "all fine" unless its absence would be ambiguous.
12. **Order follows the task.** If a screen needs numbered instructions, reorder the screen.
13. **No middle-dot meta strings or "A — B — C" breadcrumbs.** Currently: the edit headline (`redesign-headline-sep`) and the team, group, league line in `create/scrape/matches.tsx`.
14. **Use the framework's real classes.** A class that exists in neither BeerCSS nor the app CSS is a bug.
15. **Decoration budget of zero** in task screens: no gradients, no entrance animation, no icons beside text that already says it.
16. **Tokens only**, and each token used with intent. `--ink: #0f1216` on `--paper: #f4f6f9` with one soft grey shadow is the "tinted near-black plus same shadow" pattern Anthropic names. Decide whether that is the direction or a leftover.

## Open questions for the owner

1. **Which agent is primary?** Are the 25 unlinked skills left out of `.claude/skills/` on purpose, for example because another agent reads `.agents/`?
2. **Visual direction.** Keep the Material lavender surfaces generated from `#1a237e`, or move to neutral surfaces with indigo as the only accent? Should the "Pony Express" idea show anywhere beyond the logo?
3. **Organizer page structure.** One status-driven page (O2), or separate steps for propose, share and confirm? The second option changes URLs and the bookmark model.
4. **Draft state.** May sharing links and player lists be hidden until at least one date exists?
5. **Confirm button.** Hide it until the opponent accepts, or keep it disabled with a reason? This revisits issue 03.
6. **"All clear" chips.** May clean schedule and venue checks be reduced to exceptions only? This revisits issue 04.
7. **Generator.** Are per-weekday venue limits common enough to stay visible, or can they sit behind a disclosure (ADR-0021, ADR-0029)?
8. **Capitalisation.** Sentence case everywhere, or keep glossary terms such as "Proposed Date" capitalised in the UI?
9. **"How it works".** Is there user feedback that organizers rely on it? If yes, keep it collapsed as help instead of removing it.
10. **Opponent captain view** (`src/routes/opponent/`). It shares the scheduling components and was not reviewed. Is it part of "team views"?
11. **French and Italian users** read English text. Is plain, shorter English acceptable as the mitigation, or are translations planned?

## Could not verify

- **Rendered vote, confirmed and opponent pages.** No baselines exist and the app was not run. Points T3, T4 and the vote-page text table come from markup and locale strings.
- **Baseline freshness.** The edit observations use committed screenshots, which may lag the code. The `.outline` finding is verified in code and CSS independently.
- **Material 3 date and time pickers, lists, dialogs, layout and typography pages** were not read. No M3 claim is made about them.
- **Material 3 multi-step guidance.** The component index lists no stepper; whether M3 covers multi-step flows elsewhere was not checked.
- **GOV.UK general content-design guidance.** The `writing-for-gov-uk` URL now redirects to a different site and was not read. Only component and pattern pages are cited.
- **The plugin copy of the frontend-design skill.** The link in Anthropic's prompting docs to `anthropics/claude-code/plugins/frontend-design/…` returns 404. That repo's `plugins/README.md` says plugins moved to `anthropics/claude-plugins-official`, where the skill file matched `anthropics/skills` on the research date.
- **DTCG maturity.** The document describes itself as a Community Group report published as a "Candidate Recommendation" and "not a W3C Standard". No claim is made about tool support.
- **Excess icons or emoji as an AI tell.** No primary source found.
- **How non-Claude agents treat the `paths` frontmatter field** in a shared `SKILL.md`.
- **Real user behaviour.** No usability test data exists in the repo. All UX recommendations are heuristic, and the sources themselves say to confirm with users.
