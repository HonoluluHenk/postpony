import { AppLocales, type AppLocale } from './config';
import { translations, type TranslationKeys } from './constants';

export type TranslateFn = (key: TranslationKeys, params?: Record<string, string>) => string;

export function isLocale(value: unknown): value is AppLocale {
  return typeof value === 'string' && AppLocales.some((locale) => locale === value);
}

export function getTranslation(
  locale: AppLocale,
  key: TranslationKeys,
  params: Record<string, string> = {},
): string {
  // ponytail: every locale record is kept key-synchronized with en.json (see
  // translations.spec.ts), so the index always resolves; the dead fallback
  // chain was removed. If a locale ever lags, that spec fails loudly.

  // One pass with a replacer function: a value is typed by a user, so neither `$&`
  // nor a placeholder inside it may be read as a pattern.
  return translations[locale][key].replace(
    /<%=\s*it\.(\w+)\s*%>/g,
    (placeholder, param: string) => params[param] ?? placeholder,
  );
}
