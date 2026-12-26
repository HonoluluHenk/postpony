import { describe, expect, it, vi } from 'vitest';
import { type AppLocale, AppLocales } from './config';
import { defaultLocale, type TranslationKeys, translations } from './constants';
import { getTranslation } from './functions';
import { weekdayLabels } from './weekdays';

/**
 * Tied to Issue 02 acceptance criteria:
 * - Auto-derived `TranslationKeys` still resolves when new generator keys land.
 * - fr-CH / it-CH inherit English strings per ADR-0016; the fallback is
 *   observable through `getTranslation` and `translations[locale]`.
 * - `count`-parameter interpolation works for `proposed_dates_generate_added`
 *   in both the dedicated (en-US, de-CH) and fallback (fr-CH, it-CH) locales.
 */
const NEW_STRING_KEYS = [
  'proposed_dates_generate_section',
  'proposed_dates_generate_button',
  'proposed_dates_generate_added',
  'proposed_dates_generate_none',
  'proposed_dates_generate_no_anchor',
  'proposed_dates_generate_time_label',
  'proposed_dates_generate_time_row_label',
  'proposed_dates_generate_venue_limit_header',
  'proposed_dates_generate_venue_limit_label',
  'proposed_dates_generate_venue_limit_no_limit',
  'proposed_date_venue_occupancy_limit_invalid',
  'vote_set_all_aria_label',
] as const satisfies readonly TranslationKeys[];

const PROPOSED_DATE_STATUS_KEYS = [
  'clash_check_not_checked',
  'clash_count',
  'clash_count_one',
  'clash_details_title',
  'clash_team_not_checked',
  'team_schedule_clash_row_label',
  'venue_limit_reached',
  'venue_limit_reached_one',
  'venue_occupancy_not_checked',
] as const satisfies readonly TranslationKeys[];

/**
 * Phrases with "Sie"/"Ihr"/"Ihnen" that legitimately do not address the user.
 * Key → the exact phrase allowed in that key; any other formal form still fails.
 */
const FORMAL_ADDRESS_ALLOWLIST: Partial<Record<TranslationKeys, string>> = {
  // Third person plural ("the dates disappear"), not a form of address.
  workflow_opponent_step2: 'Sie verschwinden',
};
const FORMAL_ADDRESS = /\b(?:Sie|Ihr|Ihre|Ihrem|Ihren|Ihrer|Ihres|Ihnen)\b/gu;

/** "please"/"bitte" as filler; no key needs an allowlist yet (add one like FORMAL_ADDRESS_ALLOWLIST if it does). */
const FILLER = { 'en-US': /\bplease\b/giu, 'de-CH': /\bbitte\b/giu } as const;

describe('translations registry', () => {
  describe('copy rules', () => {
    it.each(['en-US', 'de-CH'] as const)('%s contains no exclamation mark', (locale) => {
      const offenders = Object.entries(translations[locale]).filter(([, text]) =>
        text.includes('!'),
      );
      expect(offenders).toEqual([]);
    });

    it('addresses the user with "du" in German (no Sie/Ihr/Ihnen)', () => {
      const offenders = Object.entries(translations['de-CH']).flatMap(([key, text]) =>
        [
          ...text
            .replace(FORMAL_ADDRESS_ALLOWLIST[key as TranslationKeys] ?? '\u0000', '')
            .matchAll(FORMAL_ADDRESS),
        ].map(([word]) => `${key}: ${word}`),
      );
      expect(offenders).toEqual([]);
    });

    it.each(['en-US', 'de-CH'] as const)('%s contains no "please"/"bitte" filler', (locale) => {
      const offenders = Object.entries(translations[locale]).flatMap(([key, text]) =>
        [...text.matchAll(FILLER[locale])].map(([word]) => `${key}: ${word}`),
      );
      expect(offenders).toEqual([]);
    });
  });

  describe('Proposed Date schedule and venue status labels', () => {
    it('distinguishes team-schedule Clash results from Venue Occupancy in English and German', () => {
      expect(getTranslation('en-US', 'clash_check_not_checked')).toBe('Schedule not checked');
      expect(getTranslation('de-CH', 'clash_check_not_checked')).toBe('Spielplan nicht geprüft');
      expect(getTranslation('en-US', 'clash_count', { count: '3' })).toBe('3 clashes');
      expect(getTranslation('de-CH', 'clash_count', { count: '3' })).toBe('3 Überschneidungen');
      expect(getTranslation('en-US', 'venue_occupancy_not_checked')).toBe(
        'Venue occupancy not checked',
      );
      expect(getTranslation('de-CH', 'venue_occupancy_not_checked')).toBe(
        'Hallenbelegung nicht geprüft',
      );
      expect(getTranslation('en-US', 'venue_limit_reached', { count: '2' })).toBe(
        'Venue limit reached: 2 matches',
      );
      expect(getTranslation('de-CH', 'venue_limit_reached', { count: '2' })).toBe(
        'Hallenlimit erreicht: 2 Spiele',
      );
      expect(getTranslation('en-US', 'venue_limit_reached_one')).toBe(
        'Venue limit reached: 1 match',
      );
      expect(getTranslation('de-CH', 'venue_limit_reached_one')).toBe(
        'Hallenlimit erreicht: 1 Spiel',
      );
    });

    it.each(['fr-CH', 'it-CH'] as const)('uses the English fallback for %s', (locale) => {
      for (const key of PROPOSED_DATE_STATUS_KEYS) {
        expect(translations[locale][key]).toBe(translations['en-US'][key]);
      }
    });
  });

  describe('auto-derived key set', () => {
    it('includes every new proposed-date-generator key as a TranslationKeys member', () => {
      for (const key of NEW_STRING_KEYS) {
        expect(translations['de-CH'][key]).toEqual(expect.any(String));
        expect(translations['en-US'][key]).toEqual(expect.any(String));
      }
    });
  });

  describe('generator venue occupancy limit labels', () => {
    it('includes weekday in each accessible dropdown label and localizes the default', () => {
      expect(
        getTranslation('en-US', 'proposed_dates_generate_venue_limit_label', { weekday: 'Tu' }),
      ).toBe('Venue occupancy limit (Tu)');
      expect(
        getTranslation('de-CH', 'proposed_dates_generate_venue_limit_label', { weekday: 'Di' }),
      ).toBe('Hallenbelegungslimit (Di)');
      expect(
        getTranslation('en-US', 'proposed_dates_generate_time_row_label', { weekday: 'Tu' }),
      ).toBe('Time (Tu)');
      expect(
        getTranslation('de-CH', 'proposed_dates_generate_time_row_label', { weekday: 'Di' }),
      ).toBe('Uhrzeit (Di)');
      expect(getTranslation('en-US', 'proposed_dates_generate_venue_limit_header')).toBe(
        'Venue occupancy limit',
      );
      expect(getTranslation('de-CH', 'proposed_dates_generate_venue_limit_header')).toBe(
        // Soft hyphens: the column header breaks at its syllables on a phone.
        'Hallen\u00adbelegungs\u00adlimit',
      );
      expect(getTranslation('en-US', 'proposed_dates_generate_venue_limit_no_limit')).toBe(
        'No limit',
      );
      expect(getTranslation('de-CH', 'proposed_dates_generate_venue_limit_no_limit')).toBe(
        'Kein Limit',
      );
    });
  });

  describe('vote_set_all_aria_label', () => {
    it('interpolates the visible vote label into the set-all accessible name', () => {
      expect(getTranslation('en-US', 'vote_set_all_aria_label', { vote: 'Yes' })).toBe(
        'Set all: Yes',
      );
      expect(getTranslation('en-US', 'vote_set_all_aria_label', { vote: 'if necessary' })).toBe(
        'Set all: if necessary',
      );
      expect(getTranslation('de-CH', 'vote_set_all_aria_label', { vote: 'notfalls' })).toBe(
        'Alle: notfalls',
      );
    });
  });

  describe('opponent accepted wording (de-CH)', () => {
    it('reads "angenommen" on the opponent captain page, the organizer row and in "How it works"', () => {
      expect(translations['de-CH'].opponent_accepted).toBe('Angenommen');
      expect(
        getTranslation('de-CH', 'opponent_accepted_toggle_aria', { date: 'Fr, 5. Sept.' }),
      ).toBe('Angenommen: Fr, 5. Sept.');
      expect(translations['de-CH'].opponent_state_accepted).toBe('Gegner-Kapitän: angenommen');
      expect(
        Object.values(translations['de-CH']).filter((text) => text.includes('Passt uns')),
      ).toEqual([]);
    });
  });

  describe('venue_legend_occupancy pluralisation', () => {
    it('has a dedicated singular key in both locales', () => {
      expect(translations['en-US'].venue_legend_occupancy_one).toBe('1 other match');
      expect(translations['de-CH'].venue_legend_occupancy_one).toBe('1 weiteres Spiel');
    });

    it('interpolates the count into the plural key in both locales', () => {
      expect(getTranslation('en-US', 'venue_legend_occupancy', { count: '2' })).toBe(
        '2 other matches',
      );
      expect(getTranslation('de-CH', 'venue_legend_occupancy', { count: '2' })).toBe(
        '2 weitere Spiele',
      );
    });
  });

  describe('weekdayLabels', () => {
    it('exposes a 7-entry English array indexed Monday-first', () => {
      expect(weekdayLabels['en-US']).toEqual(['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su']);
    });

    it('exposes a 7-entry German array in de-CH', () => {
      expect(weekdayLabels['de-CH']).toEqual(['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']);
    });

    it('returns the English weekdayLabels for fr-CH and it-CH', () => {
      expect(weekdayLabels['fr-CH']).toBe(weekdayLabels['en-US']);
      expect(weekdayLabels['it-CH']).toBe(weekdayLabels['en-US']);
    });
  });

  describe('fr-CH / it-CH English fallback (ADR-0016)', () => {
    it('shares the same translation record object as en-US for fallback locales', () => {
      expect(translations['fr-CH']).toBe(translations['en-US']);
      expect(translations['it-CH']).toBe(translations['en-US']);
      expect(translations['de-CH']).not.toBe(translations['en-US']);
    });

    it.each(['fr-CH', 'it-CH'] as const)(
      'falls back to English for %s on every new key',
      (locale) => {
        for (const key of NEW_STRING_KEYS) {
          expect(getTranslation(locale, key)).toBe(translations['en-US'][key]);
        }
      },
    );
  });

  describe('count-parameter interpolation', () => {
    it.each(AppLocales)(
      'interpolates count into proposed_dates_generate_added for %s',
      (locale) => {
        const template =
          translations[locale === 'de-CH' ? 'de-CH' : 'en-US'].proposed_dates_generate_added;
        const expected = template.replace('<%= it.count %>', '12');
        expect(getTranslation(locale, 'proposed_dates_generate_added', { count: '12' })).toBe(
          expected,
        );
      },
    );

    it('uses the dedicated German translation when defaultLocale is de-CH', () => {
      const rendered = getTranslation(defaultLocale, 'proposed_dates_generate_added', {
        count: '3',
      });
      expect(rendered).toBe('3 Termine hinzugefügt');
    });

    it('uses English for fallback locales with count interpolation', () => {
      expect(getTranslation('fr-CH', 'proposed_dates_generate_added', { count: '5' })).toBe(
        '5 dates added',
      );
      expect(getTranslation('it-CH', 'proposed_dates_generate_added', { count: '5' })).toBe(
        '5 dates added',
      );
    });
  });

  describe('parameter values', () => {
    it.each(['A$&B', 'A$1B', 'A$$B', 'A$`B', "A$'B", 'A<%= it.guestTeam %>B', '<b>A & B</b>'])(
      'inserts %s character for character',
      (homeTeam) => {
        expect(getTranslation('en-US', 'match_up', { homeTeam, guestTeam: 'Thun' })).toBe(
          `${homeTeam} vs Thun`,
        );
      },
    );

    it('inserts a value in every place the text uses it', () => {
      vi.spyOn(translations['en-US'], 'match_up', 'get').mockReturnValue(
        '<%= it.homeTeam %>, <%=it.homeTeam%>',
      );

      expect(getTranslation('en-US', 'match_up', { homeTeam: 'Thun' })).toBe('Thun, Thun');
    });

    it('ignores a parameter the text does not use', () => {
      expect(
        getTranslation('en-US', 'match_up', { homeTeam: 'Port', guestTeam: 'Thun', round: '3' }),
      ).toBe('Port vs Thun');
    });

    it('leaves the placeholder of a missing parameter in the text', () => {
      expect(getTranslation('en-US', 'match_up', { homeTeam: 'Port' })).toBe(
        'Port vs <%= it.guestTeam %>',
      );
    });
  });

  describe('AppLocale coverage (sanity)', () => {
    it.each(['de-CH', 'en-US', 'fr-CH', 'it-CH'] satisfies AppLocale[])(
      '%s has every new key present',
      (locale) => {
        const record = translations[locale];
        for (const key of NEW_STRING_KEYS) {
          expect(record[key]).toBeTruthy();
        }
        expect(weekdayLabels[locale]).toEqual(
          locale === 'de-CH'
            ? ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']
            : ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'],
        );
      },
    );
  });
});
