import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Globe, Loader2 } from 'lucide-react';
import { useApp } from '@/src/stores/appContext';
import {
  SUPPORTED_LOCALES,
  getLocaleDisplayName,
  getLocaleShortCode,
  translate,
  type AppLocale,
} from '@/src/lib/i18n';

interface LanguageConfirmPickerProps {
  align?: 'left' | 'right';
  size?: 'sm' | 'md';
  compact?: boolean;
  tone?: 'auto' | 'dark' | 'light';
  className?: string;
}

/**
 * Reusable platform-wide Language Selector with explicit Select-Then-Confirm flow.
 * Selecting a language highlights it as pending; the active platform language ONLY
 * changes when the user explicitly clicks "Confirm & Apply".
 */
export function LanguageConfirmPicker({
  align = 'right',
  size = 'sm',
  compact = false,
  tone = 'auto',
  className = '',
}: LanguageConfirmPickerProps) {
  const { locale, setLocale, pushToast, t } = useApp();
  const [open, setOpen] = useState(false);
  const [pendingLocale, setPendingLocale] = useState<AppLocale>(locale);
  const [applying, setApplying] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      setPendingLocale(locale);
    }
  }, [locale, open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (ev: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(ev.target as Node)) {
        setPendingLocale(locale);
        setOpen(false);
      }
    };
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') {
        setPendingLocale(locale);
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open, locale]);

  const hasPendingChange = pendingLocale !== locale;

  const handleConfirm = async () => {
    if (!hasPendingChange || applying) return;
    setApplying(true);
    try {
      const target = pendingLocale;
      await setLocale(target);
      pushToast({
        tone: 'success',
        title: translate(target, 'settings.languageApplied'),
        description: translate(target, 'settings.languageAppliedDesc', {
          language: getLocaleDisplayName(target),
        }),
      });
      setOpen(false);
    } finally {
      setApplying(false);
    }
  };

  const handleCancel = () => {
    setPendingLocale(locale);
    setOpen(false);
  };

  const triggerToneClass =
    tone === 'dark'
      ? 'border-white/20 bg-white/10 text-white hover:bg-white/15'
      : tone === 'light'
        ? 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
        : 'border-[var(--color-border-default)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:border-[var(--color-border-strong)] hover:text-[var(--color-text-primary)]';

  const effectiveSize = compact ? 'sm' : size;
  const triggerSizeClass = effectiveSize === 'md' ? 'h-9 px-3 text-xs' : 'h-8 px-2.5 text-xs';

  return (
    <div ref={containerRef} className={`relative inline-flex ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`${t('common.selectLanguage')}: ${getLocaleDisplayName(locale)}`}
        title={t('common.selectLanguage')}
        className={`inline-flex items-center gap-1.5 rounded-lg border font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${triggerToneClass} ${triggerSizeClass}`}
      >
        <Globe className="h-3.5 w-3.5 shrink-0 opacity-85" />
        <span>{getLocaleShortCode(locale)}</span>
        <ChevronDown
          className={`h-3 w-3 shrink-0 opacity-70 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label={t('common.selectLanguage')}
          className={`absolute top-full mt-2 z-[70] w-80 max-w-[calc(100vw-1.5rem)] rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-elevated)] p-3.5 shadow-xl text-left ${
            align === 'right' ? 'right-0' : 'left-0'
          }`}
        >
          <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-[var(--color-border-default)] pb-2.5">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[var(--color-text-primary)]">
                {t('common.selectLanguage')}
              </p>
              <p className="text-[11px] text-[var(--color-text-muted)] truncate">
                {t('common.currentLanguage')}: {getLocaleDisplayName(locale)}
              </p>
            </div>
          </div>

          <div className="space-y-1">
            {SUPPORTED_LOCALES.map((opt) => {
              const isActive = opt.code === locale;
              const isSelected = opt.code === pendingLocale;
              return (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => setPendingLocale(opt.code)}
                  className={`flex w-full items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-subtle)]'
                      : 'border-transparent hover:bg-[var(--color-bg-subtle)]'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-semibold text-[var(--color-text-primary)] truncate">
                        {opt.nativeLabel}
                      </span>
                      <span className="text-[10px] font-mono text-[var(--color-text-muted)] shrink-0 whitespace-nowrap">
                        {opt.shortCode}
                      </span>
                    </div>
                    <p className="text-[10.5px] text-[var(--color-text-muted)] truncate">
                      {opt.regionLabel[locale]}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {isActive && !hasPendingChange && (
                      <span className="text-[10px] font-semibold text-[var(--color-action-primary)] whitespace-nowrap">
                        {t('common.active')}
                      </span>
                    )}
                    {isSelected && hasPendingChange && (
                      <span className="text-[10px] font-semibold text-[var(--color-status-warning)] whitespace-nowrap">
                        {t('common.pendingConfirmation')}
                      </span>
                    )}
                    {isSelected && (
                      <Check className="h-3.5 w-3.5 shrink-0 text-[var(--color-action-primary)]" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>

          {hasPendingChange && (
            <div className="mt-2.5 rounded-lg border border-[var(--color-action-primary)]/35 bg-[var(--color-bg-container)]/70 px-2.5 py-2 text-[11px] leading-snug text-[var(--color-text-primary)]">
              {t('settings.languagePendingNotice', {
                language: getLocaleDisplayName(pendingLocale),
              })}
            </div>
          )}

          <div className="mt-3 flex items-center justify-end gap-2 border-t border-[var(--color-border-default)] pt-2.5">
            <button
              type="button"
              onClick={handleCancel}
              className="h-8 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 text-xs font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] transition-colors whitespace-nowrap cursor-pointer"
            >
              {t('common.cancel')}
            </button>
            <button
              type="button"
              disabled={!hasPendingChange || applying}
              onClick={() => void handleConfirm()}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--color-action-primary)] px-3.5 text-xs font-semibold text-[var(--color-action-text)] hover:bg-[var(--color-action-hover)] transition-colors disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap cursor-pointer"
            >
              {applying ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
              ) : (
                <Check className="h-3.5 w-3.5 shrink-0" />
              )}
              <span>{t('common.confirm')}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
