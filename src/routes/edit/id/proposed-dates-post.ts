import { Temporal } from '@js-temporal/polyfill';
import * as v from 'valibot';
import type { App } from '../../../app';
import { planningWindowOf } from '../../../lib/league-rules';
import { computeClashesForSession } from '../../../lib/clash-check';
import { applyClashCheckResult, keepsVenueOccupancy } from '../../../lib/clashes';
import { mapValidationToErrors } from '../../../lib/map-validation-to-errors';
import type { Postponement, Venue, VenueOccupancyLimit } from '../../../lib/models';
import { canCreateProposedDates, type PostponementRules } from '../../../lib/postponement';
import {
  generateProposedDates,
  MAX_TUPLES,
  type ProposedDateTuple,
} from '../../../lib/proposed-dates-generator';
import {
  formatIsoToDateOnlyLocaleTokens,
  parseLocaleDateOnly,
  parseLocaleDateTime,
  parseLocaleTimeOnly,
} from '../../../lib/temporal-utils';
import { defaultVenueNumber } from '../../../lib/venues';
import { inputHint, localeConfig } from '../../../locales';
import { captainPassword } from '../../captain/open-as-captain';
import type { CheckNotice } from '../../partials/check-notice';
import { organizerCaptain } from './edit-auth';
import {
  afterLastDayMessage,
  beforeFirstDayMessage,
  toAfterLastDayMessage,
} from './planning-window-messages';
import { FALLBACK_VENUE_COUNT, planningWindowEndedMessage } from './proposed-dates-section';
import {
  addFormDefaults,
  type EditPartialExtras,
  renderEditPartials,
} from './render-edit-partials';
import { runEditCommand } from './run-edit-command';

const TUPLE_DISCRIMINATOR = 'tuple';
// The submitted select values; '' is the "no limit" choice.
const VENUE_OCCUPANCY_LIMIT_BY_INPUT = {
  '': undefined,
  '1': 1,
  '2': 2,
  '3': 3,
  '4': 4,
} as const satisfies Record<string, VenueOccupancyLimit | undefined>;
type VenueOccupancyLimitInput = keyof typeof VENUE_OCCUPANCY_LIMIT_BY_INPUT;

function isVenueOccupancyLimitInput(value: unknown): value is VenueOccupancyLimitInput {
  return typeof value === 'string' && Object.hasOwn(VENUE_OCCUPANCY_LIMIT_BY_INPUT, value);
}

function redirectAfterEdit(app: App, session: Postponement): Response {
  return app.redirect(
    `/edit/${session.id}?organizerPassword=${captainPassword(app, organizerCaptain)}`,
  );
}

function requireDateCreationOpen(app: App, session: Postponement): void {
  if (!canCreateProposedDates(session.status)) {
    app.failure(app.t('confirmed_date_creation_closed'), 409);
  }
}

function proposeDateOrFail(
  app: App,
  rules: PostponementRules,
  session: Postponement,
  start: string,
  venueNumber?: number,
  venueOccupancyLimit?: VenueOccupancyLimit,
): NonNullable<ReturnType<PostponementRules['proposeDate']>> {
  return (
    rules.proposeDate(session, start, 'organizer', venueNumber, venueOccupancyLimit)
    ?? app.failure(app.t('confirmed_date_creation_closed'), 409)
  );
}

interface ParsedTuples {
  tuples: ProposedDateTuple[];
  invalidRowIndex: number | undefined;
}

/**
 * Maps the submitted `time[]` values to (weekday, hour, minute) tuples. The
 * weekday is always the row index + 1 in the fixed Monday–Sunday grid — the
 * server never trusts a client-supplied weekday. An empty string is skipped at
 * this parse boundary; a non-empty string that fails the locale grammar marks
 * that row's index as invalid.
 */
function parseTupleTimes(times: readonly string[], locale: App['locale']): ParsedTuples {
  const tuples: ProposedDateTuple[] = [];
  for (const [index, rawTime] of times.entries()) {
    if (rawTime.trim().length === 0) {
      continue;
    }
    const parsed = parseLocaleTimeOnly(rawTime, locale);
    if (parsed === undefined) {
      return { tuples: [], invalidRowIndex: index };
    }
    tuples.push({ weekday: index + 1, hour: parsed.hour, minute: parsed.minute });
  }
  return { tuples, invalidRowIndex: undefined };
}

interface SingleDateOutput {
  proposedDateTime: string;
  venueNumber?: number | undefined;
}

/**
 * Upper bound for the single-date venue dropdown. Known venues bound the range to
 * `1..venues.length`; without scraped venues the organizer can still pick `1..10`.
 */
function maxVenueNumber(venues: readonly Venue[]): number {
  return venues.length > 0 ? venues.length : FALLBACK_VENUE_COUNT;
}

interface TupleOutput {
  generate: typeof TUPLE_DISCRIMINATOR;
  'time[]': string[];
  'venueOccupancyLimit[]'?: (VenueOccupancyLimit | undefined)[] | undefined;
  fromDate: string;
  toDate: string;
  venueNumber?: number | undefined;
  proposedDateTime?: undefined;
}

/** The invalid date-time message names the format to type, e.g. "Enter the date and time as TT.MM.JJJJ HH:mm". */
function invalidDateTimeMessage(app: App): string {
  return app.t('proposed_date_time_invalid', { format: inputHint(app.locale) });
}

/**
 * Shared From/To date-only field schema: required, parsed under the rendering
 * locale so `dd.MM.yyyy` (CH) or `MM/dd/yyyy` (en-US) submissions are
 * deterministic (ADR-0016). An empty value is a required error surfaced on the
 * offending field; a non-empty value that fails the locale grammar names the
 * date format to type. The transformed output is the ISO date.
 */
function dateOnlyFieldSchema(app: App): v.BaseSchema<unknown, string, v.BaseIssue<unknown>> {
  const requiredMsg = app.t('proposed_dates_generate_date_required');
  const invalidMsg = app.t('proposed_date_invalid', { format: localeConfig(app.locale).dateHint });
  return v.pipe(
    v.string(requiredMsg),
    // Required: an empty (or missing) value is a required error. Guarded so
    // the two checks stay mutually exclusive — mapValidationToErrors keeps the
    // last issue, so a required failure must not also emit a parse issue.
    v.check((val: string): boolean => val.length > 0, requiredMsg),
    v.check(
      (val: string): boolean =>
        val.length === 0 || parseLocaleDateOnly(val, app.locale) !== undefined,
      invalidMsg,
    ),
    // ponytail: `?? ''` avoids a non-null assertion; the check above guarantees defined.
    v.transform((val: string): string => parseLocaleDateOnly(val, app.locale) ?? ''),
  );
}

/**
 * Shared venue-number field for the single-date and generator schemas: absent
 * means legacy venue 1; present it must be an integer within `1..venues.length`
 * (or `1..FALLBACK_VENUE_COUNT` when no venues are scraped).
 */
function venueNumberSchema(
  app: App,
  venues: readonly Venue[],
): v.BaseSchema<unknown, number | undefined, v.BaseIssue<unknown>> {
  return v.optional(
    v.pipe(
      v.string(),
      v.check((val: string): boolean => {
        const n = Number(val);
        return Number.isInteger(n) && n >= 1 && n <= maxVenueNumber(venues);
      }, app.t('proposed_date_venue_invalid')),
      v.transform((val: string): number => Number(val)),
    ),
  );
}

function buildTupleSchema(
  app: App,
  venues: readonly Venue[],
): v.BaseSchema<unknown, TupleOutput, v.BaseIssue<unknown>> {
  return v.object({
    generate: v.literal(TUPLE_DISCRIMINATOR, invalidDateTimeMessage(app)),
    'time[]': v.array(v.string()),
    'venueOccupancyLimit[]': v.optional(
      v.pipe(
        v.array(
          v.pipe(
            v.custom<VenueOccupancyLimitInput>(
              isVenueOccupancyLimitInput,
              app.t('proposed_date_venue_occupancy_limit_invalid'),
            ),
            v.transform(
              (value): VenueOccupancyLimit | undefined => VENUE_OCCUPANCY_LIMIT_BY_INPUT[value],
            ),
          ),
        ),
        v.check(
          (limits): boolean => limits.length === 7,
          app.t('proposed_date_venue_occupancy_limit_invalid'),
        ),
      ),
    ),
    fromDate: dateOnlyFieldSchema(app),
    toDate: dateOnlyFieldSchema(app),
    venueNumber: venueNumberSchema(app, venues),
    // ponytail: rogue POST combining the generator branch with the single-date
    // field is explicitly rejected. The schema encodes it via the `never`
    // output type — passing `proposedDateTime` makes the parse fail before
    // any persistence happens.
    proposedDateTime: v.optional(v.never(invalidDateTimeMessage(app))),
  });
}

function buildSingleDateSchema(
  app: App,
  session: Postponement,
): v.BaseSchema<unknown, SingleDateOutput, v.BaseIssue<unknown>> {
  const window = planningWindowOf(session, app.clock().today());
  return v.object({
    proposedDateTime: v.pipe(
      v.string(),
      v.check(
        (val: string): boolean => parseLocaleDateTime(val, app.locale) !== undefined,
        invalidDateTimeMessage(app),
      ),
      // On or after the window's first day, like the generator's From; an
      // unparseable value already failed above.
      v.check(
        (val: string): boolean => {
          const parsed = parseLocaleDateTime(val, app.locale);
          return (
            parsed === undefined
            || Temporal.PlainDate.compare(parsed.toPlainDate(), window.first.day) >= 0
          );
        },
        beforeFirstDayMessage(app.view, window.first),
      ),
      // Capped like the generator's To; an unparseable value already failed above.
      v.check(
        (val: string): boolean => {
          const parsed = parseLocaleDateTime(val, app.locale);
          return (
            parsed === undefined
            || Temporal.PlainDate.compare(parsed.toPlainDate(), window.last.day) <= 0
          );
        },
        afterLastDayMessage(app.view, window.last),
      ),
    ),
    venueNumber: venueNumberSchema(app, session.venues),
  });
}

export const handleEditProposedDatesPost = async (app: App): Promise<Response> => {
  const id = app.requireParam('id');
  const values: Record<string, unknown> = await app.body({ all: true });

  if (values['generate'] === TUPLE_DISCRIMINATOR) {
    return handleTupleSubmit(app, id, values);
  }

  return handleSingleSubmit(app, id, values);
};

/**
 * Fetches a fresh clash check and applies the pure session rule: attach the
 * snapshot and auto-deselect the newly added clashing dates. Any other outcome
 * leaves the session untouched — the dates are saved clash-free. A failed check is
 * reported by the notice, in this response only (ADR-0035), and so is a Venue
 * Occupancy count that was kept.
 */
async function withClashCheck(
  app: App,
  session: Postponement,
  addedIds: readonly string[],
): Promise<{ session: Postponement; notice?: CheckNotice }> {
  const outcome = await computeClashesForSession(session);
  if (outcome.state === 'ok') {
    return {
      session: applyClashCheckResult(session, outcome.result, app.clock().now(), addedIds),
      ...(keepsVenueOccupancy(session, outcome.result) ? { notice: 'occupancy-kept' } : {}),
    };
  }
  return outcome.state === 'failed' ? { session, notice: 'check-failed' } : { session };
}

function handleTupleSubmit(
  app: App,
  id: string,
  values: Record<string, unknown>,
): Promise<Response> {
  const locale = app.locale;
  let extras: EditPartialExtras = {};
  let message = app.t('proposed_date_added');

  return runEditCommand(app, {
    redirectTo: `/edit/${id}`,
    apply: async (rules, session) => {
      requireDateCreationOpen(app, session);
      const rawTimes = Array.isArray(values['time[]'])
        ? values['time[]'].filter((value): value is string => typeof value === 'string')
        : [];
      const rawVenueOccupancyLimits = Array.isArray(values['venueOccupancyLimit[]'])
        ? values['venueOccupancyLimit[]'].filter(
            (value): value is string => typeof value === 'string',
          )
        : [];
      const validation = v.safeParse(buildTupleSchema(app, session.venues), values);
      if (!validation.success) {
        const errors = mapValidationToErrors(validation);
        // From/To errors show at their field. The form-level message covers the
        // rest, which only a hand-crafted request can trigger.
        const onlyRangeErrors =
          errors.global === undefined
          && Object.keys(errors.fields).every(
            (field) => field === 'fromDate' || field === 'toDate',
          );
        if (app.isPartial) {
          return renderAddDates(
            app,
            session,
            {
              times: rawTimes,
              venueOccupancyLimits: rawVenueOccupancyLimits,
              generatorError: onlyRangeErrors
                ? undefined
                : (errors.fields['venueOccupancyLimit[]']
                  ?? errors.fields['venueNumber']
                  ?? errors.global
                  ?? errors.fields['generate']
                  ?? invalidDateTimeMessage(app)),
              generatorFromError: errors.fields['fromDate'],
              generatorToError: errors.fields['toDate'],
              fromDate: typeof values['fromDate'] === 'string' ? values['fromDate'] : '',
              toDate: typeof values['toDate'] === 'string' ? values['toDate'] : '',
            },
            400,
          );
        }
        return redirectAfterEdit(app, session);
      }

      const times = validation.output['time[]'];
      const fromDate = validation.output.fromDate;
      const toDate = validation.output.toDate;
      const fromDateToken = formatIsoToDateOnlyLocaleTokens(fromDate, locale);
      const toDateToken = formatIsoToDateOnlyLocaleTokens(toDate, locale);
      if (times.length > MAX_TUPLES) {
        // ponytail: the fixed 7-row form can never exceed MAX_TUPLES; this is a
        // security guard against a hand-crafted oversized time[] array.
        if (app.isPartial) {
          return renderAddDates(
            app,
            session,
            {
              generatorError: invalidDateTimeMessage(app),
              fromDate: fromDateToken,
              toDate: toDateToken,
              venueOccupancyLimits: rawVenueOccupancyLimits,
            },
            400,
          );
        }
        return redirectAfterEdit(app, session);
      }

      const parsed = parseTupleTimes(times, locale);
      if (parsed.invalidRowIndex !== undefined) {
        if (app.isPartial) {
          return renderAddDates(
            app,
            session,
            {
              times,
              venueOccupancyLimits: rawVenueOccupancyLimits,
              generatorInvalidRow: parsed.invalidRowIndex,
              fromDate: fromDateToken,
              toDate: toDateToken,
            },
            400,
          );
        }
        return redirectAfterEdit(app, session);
      }

      if (parsed.tuples.length === 0) {
        return renderPartial(app, session, {
          times,
          venueOccupancyLimits: rawVenueOccupancyLimits,
          generatorError: app.t('proposed_dates_generate_none'),
          fromDate: fromDateToken,
          toDate: toDateToken,
        });
      }

      // Validate from/to date constraints
      const wallClock = app.clock().wallClock();
      const window = planningWindowOf(session, wallClock.toPlainDate());

      const fromDatePlain = Temporal.PlainDate.from(fromDate);
      const toDatePlain = Temporal.PlainDate.from(toDate);

      // Validate from >= the window's first day
      if (Temporal.PlainDate.compare(fromDatePlain, window.first.day) < 0) {
        return renderPartial(app, session, {
          times,
          venueOccupancyLimits: rawVenueOccupancyLimits,
          generatorFromError: beforeFirstDayMessage(app.view, window.first),
          fromDate: fromDateToken,
          toDate: toDateToken,
        });
      }

      // Validate to > from: the message names the last day's bound too
      if (Temporal.PlainDate.compare(toDatePlain, fromDatePlain) <= 0) {
        return renderPartial(app, session, {
          times,
          venueOccupancyLimits: rawVenueOccupancyLimits,
          generatorToError: toAfterLastDayMessage(app.view, window.last),
          fromDate: fromDateToken,
          toDate: toDateToken,
        });
      }

      // Validate to <= cap
      if (Temporal.PlainDate.compare(toDatePlain, window.last.day) > 0) {
        return renderPartial(app, session, {
          times,
          venueOccupancyLimits: rawVenueOccupancyLimits,
          generatorToError: toAfterLastDayMessage(app.view, window.last),
          fromDate: fromDateToken,
          toDate: toDateToken,
        });
      }

      // Build datetime boundaries for the generator
      const fromIso = `${fromDate}T00:00`;
      const toIso = `${toDate}T23:59`;

      const venueNumber = validation.output.venueNumber;
      const venueOccupancyLimits = validation.output['venueOccupancyLimit[]'] ?? [];
      // Venue-aware dedup at the handler seam (spec decision): only existing dates
      // at the form venue can collide with the generated ones, so the composite
      // "<start>|<venue>" keys are built from those. The generator stays
      // venue-unaware — it just matches candidates against the given keys.
      const existingStarts = session.proposedDates
        .filter((pd) => defaultVenueNumber(pd.venueNumber) === defaultVenueNumber(venueNumber))
        .map((pd) => `${pd.dateTimeRange.start}|${defaultVenueNumber(pd.venueNumber)}`);
      const generated = generateProposedDates({
        fromIso,
        toIso,
        todayIso: wallClock.toString(),
        tuples: parsed.tuples,
        existingStarts,
      });

      if (generated.added.length === 0) {
        return renderPartial(app, session, {
          times,
          venueOccupancyLimits: rawVenueOccupancyLimits,
          generatorError: app.t('proposed_dates_generate_none'),
          fromDate: fromDateToken,
          toDate: toDateToken,
        });
      }

      let updated = session;
      const addedIds: string[] = [];
      for (const startIso of generated.added) {
        const weekday = Temporal.PlainDateTime.from(startIso).dayOfWeek;
        const proposed = proposeDateOrFail(
          app,
          rules,
          updated,
          startIso,
          venueNumber,
          venueOccupancyLimits[weekday - 1],
        );
        updated = proposed.session;
        addedIds.push(proposed.proposedDate.id);
      }
      const checked = await withClashCheck(app, updated, addedIds);

      extras = {
        times,
        venueOccupancyLimits: rawVenueOccupancyLimits,
        generatorSuccessCount: generated.added.length,
        fromDate: fromDateToken,
        toDate: toDateToken,
        checkNotice: checked.notice,
      };
      message = app.t('proposed_dates_generate_added', { count: String(generated.added.length) });
      return checked.session;
    },
    message: () => message,
    extras: () => ({ ...extras, addDatesOpen: true }),
  });
}

function handleSingleSubmit(
  app: App,
  id: string,
  values: Record<string, unknown>,
): Promise<Response> {
  const locale = app.locale;
  let extras: EditPartialExtras = {};

  return runEditCommand(app, {
    redirectTo: `/edit/${id}`,
    apply: async (rules, session) => {
      requireDateCreationOpen(app, session);
      // The form is hidden once the window has ended; a stale tab or a
      // hand-made request is refused too. Generate's To cap already refuses.
      const window = planningWindowOf(session, app.clock().today());
      if (window.ended) {
        app.failure(planningWindowEndedMessage(app.view, window.last), 409);
      }
      const rawDateTime =
        typeof values['proposedDateTime'] === 'string' ? values['proposedDateTime'] : '';
      const rawVenueNumber =
        typeof values['venueNumber'] === 'string' ? values['venueNumber'] : undefined;
      const validation = v.safeParse(buildSingleDateSchema(app, session), {
        proposedDateTime: rawDateTime,
        venueNumber: rawVenueNumber,
      });

      if (!validation.success) {
        const errors = mapValidationToErrors(validation);
        if (app.isPartial) {
          return renderAddDates(
            app,
            session,
            {
              proposedDateTime: rawDateTime,
              error: errors.fields['proposedDateTime'],
              globalError: errors.fields['venueNumber'] ?? errors.global,
              ...generatorRange(app, session),
            },
            400,
          );
        }
        return app.redirect(
          `/edit/${id}?organizerPassword=${captainPassword(app, organizerCaptain)}`,
        );
      }

      const proposedDateTime = validation.output.proposedDateTime;
      const venueNumber = validation.output.venueNumber;
      const parsed = parseLocaleDateTime(proposedDateTime, locale);
      // ponytail: the schema's `check` predicate already guarantees `parsed` is defined.
      // Use ?-chained parse so the lint ban on non-null assertions stays clean.
      const parsedOrFail = parsed ?? app.failure(invalidDateTimeMessage(app));
      const proposed = proposeDateOrFail(app, rules, session, parsedOrFail.toString(), venueNumber);
      const checked = await withClashCheck(app, proposed.session, [proposed.proposedDate.id]);

      extras = {
        success: true,
        // The single-date field starts empty after an add, so the next date is typed fresh.
        ...generatorRange(app, session),
        checkNotice: checked.notice,
      };
      return checked.session;
    },
    message: app.t('proposed_date_added'),
    extras: () => ({ ...extras, addDatesOpen: true }),
  });
}

interface GeneratorRenderExtras {
  times?: string[];
  venueOccupancyLimits?: string[];
  generatorError?: string;
  generatorSuccessCount?: number;
  generatorFromError?: string;
  generatorToError?: string;
  fromDate?: string;
  toDate?: string;
}

/** Renders the edit partials with "Add dates" open: every proposed-dates response leaves the user adding. */
function renderAddDates(
  app: App,
  session: Postponement,
  extras: EditPartialExtras,
  status?: 400,
): Response {
  return app.html(
    renderEditPartials(app, session, { ...extras, addDatesOpen: true }),
    status === undefined ? undefined : { status },
  );
}

function generatorRange(
  app: App,
  session: Postponement,
): Pick<EditPartialExtras, 'fromDate' | 'toDate'> {
  const { fromDate, toDate } = addFormDefaults(session, app.locale, app.clock().today());
  return { fromDate, toDate };
}

function renderPartial(
  app: App,
  session: Postponement,
  extras: GeneratorRenderExtras,
  updatedSession: Postponement = session,
): Response {
  if (app.isPartial) {
    // A failed Generate keeps the single-date field's start value; the
    // generator's own fields are echoed in `extras`.
    return renderAddDates(app, updatedSession, {
      ...addFormDefaults(session, app.locale, app.clock().today()),
      ...extras,
    });
  }
  return app.redirect(`/edit/${session.id}`);
}
