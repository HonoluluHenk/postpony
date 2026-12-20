# 31: Refuse past single dates

**What to build:** An open point of ticket 24 (see its `## Comments`: "the single-date form has no lower bound (past dates are accepted, as before)"), decided by the user. The Organizer page's single-date form refuses a date in the past, like the generator does (Generate's From must be today or later). Same "today" rule as the generator's From check, one copy shared by both, no second copy. The server rejects a past date with a field validation error next to the input (en/de, German "du", no "!"), worded like the generator's date errors; the client date picker gets today as its min date if that is cheap (mirror ticket 24's `data-max-date` → air-datepicker `maxDate`). "Past" means what the generator does: Generate compares From with today as a date, so a single date earlier than today is refused and any time today is accepted.

**Blocked by:** None

**Status:** ready-for-agent

- [ ] The single-date form refuses a date before today with a field error next to the field (en/de, generator wording style); a date today is accepted. The rule is the generator's From rule, one shared copy.
- [ ] If the client date picker supports a min date cheaply, the single-date picker cannot pick a day before today.
- [ ] Unit tests with a pinned clock (yesterday refused, today accepted); one e2e for the rejection as the user sees it (by role/name, axe passes); no time-dependent baselines.
- [ ] arc42 §11.2/§5 updated where ticket 24 described the single-date bounds.
