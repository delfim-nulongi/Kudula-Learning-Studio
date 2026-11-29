import type { AppLocale } from '@/src/types/contracts';

export type { AppLocale };

export type TranslationParams = Record<string, string | number | boolean | null | undefined>;

export interface LocaleOptionMeta {
  code: AppLocale;
  shortCode: string;
  label: string;
  nativeLabel: string;
  regionLabel: Record<AppLocale, string>;
  intlTag: string;
}

export const DEFAULT_LOCALE: AppLocale = 'pt-AO';

export const SUPPORTED_LOCALES: readonly LocaleOptionMeta[] = [
  {
    code: 'pt-AO',
    shortCode: 'PT-AO',
    label: 'Português (AO)',
    nativeLabel: 'Português (Angola)',
    regionLabel: {
      'pt-AO': 'Padrão Angola',
      'pt-PT': 'Variante Angolana',
      'en-US': 'Angolan Standard',
      'fr-FR': 'Standard Angola',
    },
    intlTag: 'pt-AO',
  },
  {
    code: 'pt-PT',
    shortCode: 'PT-PT',
    label: 'Português (PT)',
    nativeLabel: 'Português (Portugal)',
    regionLabel: {
      'pt-AO': 'Norma Europeia',
      'pt-PT': 'Norma Europeia',
      'en-US': 'European Standard',
      'fr-FR': 'Norme Européenne',
    },
    intlTag: 'pt-PT',
  },
  {
    code: 'en-US',
    shortCode: 'EN',
    label: 'English (EN)',
    nativeLabel: 'English',
    regionLabel: {
      'pt-AO': 'Inglês Académico',
      'pt-PT': 'Inglês Académico',
      'en-US': 'Academic English',
      'fr-FR': 'Anglais Académique',
    },
    intlTag: 'en-US',
  },
  {
    code: 'fr-FR',
    shortCode: 'FR',
    label: 'Français (FR)',
    nativeLabel: 'Français',
    regionLabel: {
      'pt-AO': 'Francês Académico',
      'pt-PT': 'Francês Académico',
      'en-US': 'Academic French',
      'fr-FR': 'Français Académique',
    },
    intlTag: 'fr-FR',
  },
] as const;

export function normalizeAppLocale(raw: string | null | undefined): AppLocale {
  if (!raw) return DEFAULT_LOCALE;
  const trimmed = raw.trim();
  if (trimmed === 'pt-AO' || trimmed === 'pt-PT' || trimmed === 'en-US' || trimmed === 'fr-FR') {
    return trimmed;
  }
  const lower = trimmed.toLowerCase();
  if (lower === 'en' || lower.startsWith('en-')) return 'en-US';
  if (lower === 'fr' || lower.startsWith('fr-')) return 'fr-FR';
  if (lower === 'pt-pt') return 'pt-PT';
  if (lower === 'pt' || lower.startsWith('pt-')) return 'pt-AO';
  return DEFAULT_LOCALE;
}

export interface LocalizedTextMap<T = string> {
  pt: T;
  ptPT?: T;
  en: T;
  fr: T;
}

/**
 * Selects the exact localized value for rich structured data objects
 * (e.g. Landing Page arrays, Onboarding tracks, KUI questions, Career cards)
 * without ever falling back silently to Portuguese when EN or FR is active.
 */
export function pickLocale<T>(locale: AppLocale, map: LocalizedTextMap<T>): T {
  switch (locale) {
    case 'en-US':
      return map.en;
    case 'fr-FR':
      return map.fr;
    case 'pt-PT':
      return map.ptPT ?? map.pt;
    case 'pt-AO':
    default:
      return map.pt;
  }
}
