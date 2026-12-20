# 31: Refuse past single dates

**What to build:** An open point of ticket 24 (see its `## Comments`: "the single-date form has no lower bound (past dates are accepted, as before)"), decided by the user. The Organizer page's single-date form refuses a date in the past, like the generator does (Generate's From must be today or later). Same "today" rule as the generator's From check, one copy shared by both, no second copy. The server rejects a past date with a field validation error next to the input (en/de, German "du", no "!"), worded like the generator's date errors; the client date picker gets today as its min date if that is cheap (mirror ticket 24's `data-max-date` → air-datepicker `maxDate`). "Past" means what the generator does: Generate compares From with today as a date, so a single date earlier than today is refused and any time today is accepted.

**Blocked by:** None

**Status:** done

- [x] The single-date form refuses a date before today with a field error next to the field (en/de, generator wording style); a date today is accepted. The rule is the generator's From rule, one shared copy.
- [x] If the client date picker supports a min date cheaply, the single-date picker cannot pick a day before today.
- [x] Unit tests with a pinned clock (yesterday refused, today accepted); one e2e for the rejection as the user sees it (by role/name, axe passes); no time-dependent baselines.
- [x] arc42 §11.2/§5 updated where ticket 24 described the single-date bounds.

## Comments

2026-12-20 (implementation):
- **"Past" = before today (a day compare), like Generate's From.** Any time today is accepted, even one already gone (the generator itself still skips slots before now). The rule is `isBeforeToday(day, today)` in `src/lib/proposed-dates-generator.ts`, now read by both Generate's From check and `buildSingleDateSchema`; "today" is the same `Temporal.PlainDate.from(nowPlainDateTimeIso())`.
- **Error:** reuses the generator's key `proposed_dates_generate_from_invalid` (en "Date must be today or later", de "Datum muss heute oder später sein"), so no new copy; shown at the field like ticket 24's cap (`aria-invalid`, `aria-describedby`, `role="alert"`).
- **Picker:** the input carries `data-min-date` (today, ISO; new `today` field in `buildEditPartialsData`); `initDatePicker` maps it to air-datepicker's `minDate` (00:00, so all of today can be picked).
- **ux-reviewer** (Draft and Voting, en/de, 390/1280; axe 0): two picker findings, both fixed. (1) Disabled days were drawn in the same colour as the other month's days, so you could hardly tell them apart. They now get a line-through and keep their colour. (2) After a refused submit, the picker opened on the refused value's month, where no day can be picked. A value outside min/max is no longer pre-selected, so the picker opens on a month you can pick from. The reviewer asked whether disabled days may use the muted border grey; that's not needed because of the line-through.
- **Tests:** a pinned clock (2026-08-25 08:00) in the handler spec: 24.08 refused at the field, 25.08 07:00 accepted, `data-min-date` rendered; browser spec for `minDate` and for no pre-selection outside the bounds. Older unit fixtures that added 2025 dates moved to 2026. e2e `organizer-draft`: a past date is refused at the field (by role, accessible description, axe).
- **e2e moved into the window** (the new lower bound broke them by design, 108 tests): the fixed 2026 dates moved to 11.01.–08.02.2027 with the same weekdays (March → +45 weeks, June → +32, Oct → +15). The clash tests now use the fixture matches inside the window: opponent-only 30.01.2027 13:00 Thun vs Bern; organizer-only 25.01.2027 Port vs Ostermundigen; both sides 08.02.2027, Ostermundigen vs Burgdorf and Solothurn vs Thun. The tests' row indices follow the new chronological order. No baselines changed.
- **arc42:** §6.2.1 (where ticket 24 described the single-date cap; §5 has no single-date bounds) and a §11.2 row; GLOSSARY "Planning Window". The "last verified" commit is not bumped (it's left to the integration branch, so the parallel tickets don't conflict).
- **Open point: the e2e suite depends on the real date.** The earliest date it adds is now 11.01.2027, so `npm run e2e` starts failing on 12.01.2027. On 12.02.2027 the default match's Planning Window (from ticket 24) ends as well. A pinned e2e server clock (for example, an env override of `nowPlainDateTimeIso`) would end this for good. That needs a decision.
