import {
  DEFAULT_LOCALE,
  SUPPORTED_LOCALES,
  normalizeAppLocale,
  type AppLocale,
  type TranslationParams,
} from './types';
import { PT_AO_DICTIONARY, type TranslationDictionary, type TranslationKey } from './dictionaries/ptAO';
import { PT_PT_DICTIONARY } from './dictionaries/ptPT';
import { EN_US_DICTIONARY } from './dictionaries/enUS';
import { FR_FR_DICTIONARY } from './dictionaries/frFR';

export type { TranslationKey, TranslationDictionary };

const DICTIONARIES: Record<AppLocale, TranslationDictionary> = {
  'pt-AO': PT_AO_DICTIONARY,
  'pt-PT': PT_PT_DICTIONARY,
  'en-US': EN_US_DICTIONARY,
  'fr-FR': FR_FR_DICTIONARY,
};

const missingKeyLog = new Set<string>();

function interpolate(template: string, params?: TranslationParams): string {
  if (!params) return template;
  return template.replace(/\{\{\s*([a-zA-Z0-9_.-]+)\s*\}\}/g, (_match, name: string) => {
    const value = params[name];
    if (value === undefined || value === null) return '';
    return String(value);
  });
}

/**
 * Resolves a translation key for the given locale with {{param}} interpolation.
 * Logs missing keys in development without crashing rendering.
 */
export function translate(
  locale: AppLocale,
  key: TranslationKey,
  params?: TranslationParams,
): string {
  const safeLocale = normalizeAppLocale(locale);
  const table = DICTIONARIES[safeLocale] ?? DICTIONARIES[DEFAULT_LOCALE];
  const raw = table[key];

  if (typeof raw === 'string' && raw.length > 0) {
    return interpolate(raw, params);
  }

  const missingTag = `${safeLocale}:${key}`;
  if (!missingKeyLog.has(missingTag)) {
    missingKeyLog.add(missingTag);
    if (typeof console !== 'undefined' && typeof console.warn === 'function') {
      console.warn(`[Kudula i18n] Missing translation key "${key}" for locale "${safeLocale}".`);
    }
  }

  const fallback = DICTIONARIES[DEFAULT_LOCALE][key] ?? key;
  return interpolate(fallback, params);
}

export function getMissingTranslationKeys(): string[] {
  return Array.from(missingKeyLog);
}

export interface TranslationCoverageReport {
  totalKeys: number;
  locales: Record<
    AppLocale,
    {
      presentKeys: number;
      missingKeys: string[];
      emptyKeys: string[];
      coveragePercent: number;
    }
  >;
  isComplete: boolean;
}

/**
 * Audits all registered dictionaries against the canonical pt-AO key set.
 * Useful in automated tests and CI checks.
 */
export function validateTranslationCoverage(): TranslationCoverageReport {
  const canonicalKeys = Object.keys(PT_AO_DICTIONARY) as TranslationKey[];
  const locales = {} as TranslationCoverageReport['locales'];
  let isComplete = true;

  for (const meta of SUPPORTED_LOCALES) {
    const dict = DICTIONARIES[meta.code];
    const missingKeys: string[] = [];
    const emptyKeys: string[] = [];

    for (const key of canonicalKeys) {
      if (!(key in dict)) {
        missingKeys.push(key);
        isComplete = false;
      } else if (!dict[key] || dict[key].trim().length === 0) {
        emptyKeys.push(key);
        isComplete = false;
      }
    }

    const presentKeys = canonicalKeys.length - missingKeys.length - emptyKeys.length;
    locales[meta.code] = {
      presentKeys,
      missingKeys,
      emptyKeys,
      coveragePercent: canonicalKeys.length
        ? Math.round((presentKeys / canonicalKeys.length) * 1000) / 10
        : 100,
    };
  }

  return {
    totalKeys: canonicalKeys.length,
    locales,
    isComplete,
  };
}

export function getLocaleDisplayName(locale: AppLocale): string {
  const safeLocale = normalizeAppLocale(locale);
  const found = SUPPORTED_LOCALES.find((item) => item.code === safeLocale);
  return found?.label ?? 'Português (AO)';
}

export function getLocaleNativeName(locale: AppLocale): string {
  const safeLocale = normalizeAppLocale(locale);
  const found = SUPPORTED_LOCALES.find((item) => item.code === safeLocale);
  return found?.nativeLabel ?? 'Português (Angola)';
}

export function getLocaleShortCode(locale: AppLocale): string {
  const safeLocale = normalizeAppLocale(locale);
  const found = SUPPORTED_LOCALES.find((item) => item.code === safeLocale);
  return found?.shortCode ?? 'PT-AO';
}

// === LOCALE-SENSITIVE FORMATTERS ===

const APP_LOCALE_SET = new Set<string>(SUPPORTED_LOCALES.map((item) => item.code));

function isAppLocale(value: unknown): value is AppLocale {
  return typeof value === 'string' && APP_LOCALE_SET.has(value);
}

type DateInput = string | number | Date | null | undefined;

export function formatDate(
  locale: AppLocale,
  value: DateInput,
  options?: Intl.DateTimeFormatOptions,
): string;
export function formatDate(
  value: DateInput,
  locale: AppLocale,
  options?: Intl.DateTimeFormatOptions,
): string;
export function formatDate(
  arg1: AppLocale | DateInput,
  arg2: DateInput | AppLocale,
  options?: Intl.DateTimeFormatOptions,
): string {
  const locale = isAppLocale(arg1) ? arg1 : isAppLocale(arg2) ? arg2 : DEFAULT_LOCALE;
  const value = isAppLocale(arg1) ? (arg2 as DateInput) : (arg1 as DateInput);
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  try {
    return new Intl.DateTimeFormat(normalizeAppLocale(locale), {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      ...options,
    }).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

export function formatDateTime(locale: AppLocale, value: DateInput): string;
export function formatDateTime(value: DateInput, locale: AppLocale): string;
export function formatDateTime(
  arg1: AppLocale | DateInput,
  arg2: DateInput | AppLocale,
): string {
  const locale = isAppLocale(arg1) ? arg1 : isAppLocale(arg2) ? arg2 : DEFAULT_LOCALE;
  const value = isAppLocale(arg1) ? (arg2 as DateInput) : (arg1 as DateInput);
  return formatDate(locale, value, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatNumber(
  locale: AppLocale,
  value: number,
  options?: Intl.NumberFormatOptions,
): string;
export function formatNumber(
  value: number,
  locale: AppLocale,
  options?: Intl.NumberFormatOptions,
): string;
export function formatNumber(
  arg1: AppLocale | number,
  arg2: number | AppLocale,
  options?: Intl.NumberFormatOptions,
): string {
  const locale = isAppLocale(arg1) ? arg1 : isAppLocale(arg2) ? arg2 : DEFAULT_LOCALE;
  const value = typeof arg1 === 'number' ? arg1 : typeof arg2 === 'number' ? arg2 : 0;
  if (!Number.isFinite(value)) return '0';
  try {
    return new Intl.NumberFormat(normalizeAppLocale(locale), options).format(value);
  } catch {
    return String(value);
  }
}

export function formatPercent(locale: AppLocale, ratioOrPercent: number, isRatio?: boolean): string;
export function formatPercent(ratioOrPercent: number, locale: AppLocale, isRatio?: boolean): string;
export function formatPercent(
  arg1: AppLocale | number,
  arg2: number | AppLocale,
  isRatio = false,
): string {
  const locale = isAppLocale(arg1) ? arg1 : isAppLocale(arg2) ? arg2 : DEFAULT_LOCALE;
  const ratioOrPercent = typeof arg1 === 'number' ? arg1 : typeof arg2 === 'number' ? arg2 : 0;
  const normalized = isRatio ? ratioOrPercent : ratioOrPercent / 100;
  return formatNumber(locale, normalized, {
    style: 'percent',
    maximumFractionDigits: 0,
  });
}

export function formatBytes(locale: AppLocale, bytes: number): string;
export function formatBytes(bytes: number, locale: AppLocale): string;
export function formatBytes(arg1: AppLocale | number, arg2: number | AppLocale): string {
  const locale = isAppLocale(arg1) ? arg1 : isAppLocale(arg2) ? arg2 : DEFAULT_LOCALE;
  const bytes = typeof arg1 === 'number' ? arg1 : typeof arg2 === 'number' ? arg2 : 0;
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return locale === 'fr-FR' ? '0 o' : '0 B';
  }
  const units =
    locale === 'fr-FR' ? ['o', 'Ko', 'Mo', 'Go'] : ['B', 'KB', 'MB', 'GB'];
  const exp = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / Math.pow(1024, exp);
  const formatted = formatNumber(locale, val, {
    maximumFractionDigits: exp === 0 ? 0 : 1,
  });
  return `${formatted} ${units[exp]}`;
}

export function formatRelativeTime(locale: AppLocale, value: DateInput): string;
export function formatRelativeTime(value: DateInput, locale: AppLocale): string;
export function formatRelativeTime(
  arg1: AppLocale | DateInput,
  arg2: DateInput | AppLocale,
): string {
  const locale = isAppLocale(arg1) ? arg1 : isAppLocale(arg2) ? arg2 : DEFAULT_LOCALE;
  const value = isAppLocale(arg1) ? (arg2 as DateInput) : (arg1 as DateInput);
  if (!value) return '—';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  const diffSec = Math.round((date.getTime() - Date.now()) / 1000);
  const absSec = Math.abs(diffSec);

  try {
    const rtf = new Intl.RelativeTimeFormat(normalizeAppLocale(locale), { numeric: 'auto' });
    if (absSec < 60) return rtf.format(diffSec, 'second');
    if (absSec < 3600) return rtf.format(Math.round(diffSec / 60), 'minute');
    if (absSec < 86400) return rtf.format(Math.round(diffSec / 3600), 'hour');
    if (absSec < 2592000) return rtf.format(Math.round(diffSec / 86400), 'day');
    return formatDate(locale, date);
  } catch {
    return formatDate(locale, date);
  }
}

/**
 * Maps known backend error codes / HTTP statuses to cleanly localized user-facing messages.
 */
export function localizeApiError(
  locale: AppLocale,
  code?: string | null,
  status?: number,
  fallbackDetail?: string,
): string {
  const normalizedCode = (code ?? '').toUpperCase();
  if (status === 401 || normalizedCode.includes('UNAUTHORIZED') || normalizedCode.includes('TOKEN')) {
    return translate(locale, 'errors.unauthorized');
  }
  if (status === 403 || normalizedCode.includes('FORBIDDEN')) {
    return translate(locale, 'errors.forbidden');
  }
  if (status === 404 || normalizedCode.includes('NOT_FOUND')) {
    return translate(locale, 'errors.notFound');
  }
  if (status === 413 || normalizedCode.includes('LIMIT') || normalizedCode.includes('TOO_LARGE')) {
    return translate(locale, 'errors.uploadLimit');
  }
  if (status === 422 || status === 400 || normalizedCode.includes('VALIDATION')) {
    return fallbackDetail || translate(locale, 'errors.validation');
  }
  if (status === 503 || normalizedCode.includes('AI_') || normalizedCode.includes('GEMINI')) {
    return translate(locale, 'errors.aiUnavailable');
  }
  if (status === 0 || normalizedCode.includes('NETWORK')) {
    return translate(locale, 'errors.network');
  }
  return fallbackDetail || translate(locale, 'errors.generic');
}
