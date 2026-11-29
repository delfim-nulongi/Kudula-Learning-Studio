import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { useApp } from '@/src/stores/appContext';
import { pickLocale } from '@/src/lib/i18n';

const TONE_STYLES = {
  info: {
    border: 'border-[var(--color-status-info)]/35',
    icon: <Info className="h-4 w-4 text-[var(--color-status-info)] shrink-0" />,
  },
  success: {
    border: 'border-[var(--color-status-success)]/35',
    icon: <CheckCircle2 className="h-4 w-4 text-[var(--color-status-success)] shrink-0" />,
  },
  warning: {
    border: 'border-[var(--color-status-warning)]/35',
    icon: <AlertTriangle className="h-4 w-4 text-[var(--color-status-warning)] shrink-0" />,
  },
  error: {
    border: 'border-[var(--color-status-error)]/35',
    icon: <AlertCircle className="h-4 w-4 text-[var(--color-status-error)] shrink-0" />,
  },
};

export function ToastContainer() {
  const { toasts, dismissToast, locale } = useApp();

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed bottom-14 right-4 z-50 flex w-full max-w-sm flex-col gap-2"
    >
      {toasts.map((toast) => {
        const tone = TONE_STYLES[toast.tone];
        return (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto flex items-start gap-3 rounded-xl border ${tone.border} bg-[var(--color-bg-elevated)] p-3.5 shadow-lg`}
          >
            <span className="mt-0.5">{tone.icon}</span>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-[var(--color-text-primary)]">{toast.title}</p>
              {toast.description && (
                <p className="mt-0.5 text-xs leading-relaxed text-[var(--color-text-secondary)]">
                  {toast.description}
                </p>
              )}
            </div>
            <button
              type="button"
              aria-label={pickLocale(locale, {
                pt: 'Dispensar notificação',
                en: 'Dismiss notification',
                fr: 'Fermer la notification',
              })}
              onClick={() => dismissToast(toast.id)}
              className="rounded p-1 text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
