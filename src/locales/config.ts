/**
 * Single source of truth for the four supported locales. Every locale's
 * date-input token vocabulary, Intl tag, clock style, and UI label live here;
 * the server parser, the server formatter, the input placeholder, and the
 * picker configuration all read from this module — a format change is one
 * edit, not five.
 */

export const AppLocales = ['de-CH', 'fr-CH', 'it-CH', 'en-US'] as const;

export type AppLocale = (typeof AppLocales)[number];

export interface LocaleConfig {
  /** BCP-47 tag, identical to the AppLocale code itself. */
  intlTag: AppLocale;
  /** Date part of the input token vocabulary, e.g. `dd.MM.yyyy`. */
  dateFormat: string;
  /** Time part of the input token vocabulary, e.g. `HH:mm` or `hh:mm aa`. */
  timeFormat: string;
  /** The date format as people read it in a placeholder, e.g. `TT.MM.JJJJ`; the parser never sees it. */
  dateHint: string;
  /** The time format as people read it: the 12-hour marker shows as "am", the way US forms write "hh:mm AM" ("am/pm" does not fit the generator's time fields at 390 px). */
  timeHint: string;
  /** True for 24-hour clocks, false for the 12-hour `am`/`pm` clock. */
  clock24: boolean;
  /** True when the date format is day-first (`dd` before `MM`). */
  dayFirst: boolean;
  /** Native name shown in the header language dropdown. */
  label: string;
  /** Flag emoji shown in the header language dropdown, keyed by the language of that locale. */
  flag: string;
}

export const localeConfigs: Record<AppLocale, LocaleConfig> = {
  'de-CH': {
    intlTag: 'de-CH',
    dateFormat: 'dd.MM.yyyy',
    timeFormat: 'HH:mm',
    dateHint: 'TT.MM.JJJJ',
    timeHint: 'HH:mm',
    clock24: true,
    dayFirst: true,
    label: 'Deutsch',
    flag: '🇩🇪',
  },
  'fr-CH': {
    intlTag: 'fr-CH',
    dateFormat: 'dd.MM.yyyy',
    timeFormat: 'HH:mm',
    dateHint: 'DD.MM.YYYY',
    timeHint: 'HH:mm',
    clock24: true,
    dayFirst: true,
    label: 'Français',
    flag: '🇫🇷',
  },
  'it-CH': {
    intlTag: 'it-CH',
    dateFormat: 'dd.MM.yyyy',
    timeFormat: 'HH:mm',
    dateHint: 'DD.MM.YYYY',
    timeHint: 'HH:mm',
    clock24: true,
    dayFirst: true,
    label: 'Italiano',
    flag: '🇮🇹',
  },
  'en-US': {
    intlTag: 'en-US',
    dateFormat: 'MM/dd/yyyy',
    timeFormat: 'hh:mm aa',
    dateHint: 'MM/DD/YYYY',
    timeHint: 'hh:mm am',
    clock24: false,
    dayFirst: false,
    label: 'English',
    flag: '🇬🇧',
  },
};

export function localeConfig(locale: AppLocale): LocaleConfig {
  return localeConfigs[locale];
}

/** The date-time placeholder hint, e.g. `TT.MM.JJJJ HH:mm` (fr-CH/it-CH spell it in English, ADR-0016). */
export function inputHint(locale: AppLocale): string {
  const { dateHint, timeHint } = localeConfigs[locale];
  return `${dateHint} ${timeHint}`;
}

export interface LanguageOption {
  code: AppLocale;
  label: string;
  flag: string;
}

/**
 * The options for the header language dropdown.
 */
export function languageOptions(): LanguageOption[] {
  return AppLocales.map((code) => ({
    code,
    label: localeConfigs[code].label,
    flag: localeConfigs[code].flag,
  }));
}
