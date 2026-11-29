import React from 'react';
import { AlertCircle, Inbox, RefreshCw } from 'lucide-react';
import { useApp } from '@/src/stores/appContext';
import { pickLocale } from '@/src/lib/i18n';
import type { ProblemDetails } from '@/src/types/contracts';
import { Button } from './Button';

export function EmptyState({
  icon,
  title,
  description,
  action,
  className = '',
}: {
  icon?: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-6 py-12 text-center ${className}`}
    >
      <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] text-[var(--color-accent-cyan)]">
        {icon ?? <Inbox className="h-5 w-5" aria-hidden="true" />}
      </div>
      <h4 className="text-sm font-semibold text-[var(--color-text-primary)]">{title}</h4>
      <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[var(--color-text-secondary)]">
        {description}
      </p>
      {action && <div className="mt-5 flex flex-wrap items-center justify-center gap-2">{action}</div>}
    </div>
  );
}

export function LoadingSkeleton({
  rows = 3,
  className = '',
}: {
  rows?: number;
  className?: string;
}) {
  const { t } = useApp();
  return (
    <div
      role="status"
      aria-label={t('common.loading')}
      className={`space-y-3 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 ${className}`}
    >
      <div className="h-4 w-40 animate-pulse rounded bg-[var(--color-bg-subtle)]" />
      <div className="space-y-2.5 pt-1">
        {Array.from({ length: rows }).map((_, i) => (
          <div
            key={i}
            className="flex items-center justify-between gap-4 rounded-lg border border-[var(--color-border-default)] px-3.5 py-2.5"
          >
            <div className="space-y-1.5 flex-1">
              <div className="h-3.5 w-2/3 animate-pulse rounded bg-[var(--color-bg-subtle)]" />
              <div className="h-2.5 w-1/3 animate-pulse rounded bg-[var(--color-bg-subtle)]" />
            </div>
            <div className="h-5 w-20 animate-pulse rounded bg-[var(--color-bg-subtle)]" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function ErrorState({
  title,
  description,
  problem,
  onRetry,
  className = '',
}: {
  title?: string;
  description?: string;
  problem?: ProblemDetails | null;
  onRetry?: () => void;
  className?: string;
}) {
  const { t, locale } = useApp();
  const effectiveTitle =
    problem?.title ??
    title ??
    pickLocale(locale, {
      pt: 'Não foi possível concluir o pedido',
      en: 'Unable to complete the request',
      fr: 'Impossible de terminer la requête',
    });
  const effectiveDescription =
    problem?.detail ??
    description ??
    pickLocale(locale, {
      pt: 'Ocorreu uma falha inesperada. Tente novamente.',
      en: 'An unexpected error occurred. Please try again.',
      fr: "Une erreur inattendue s'est produite. Veuillez réessayer.",
    });

  return (
    <div
      role="alert"
      className={`rounded-xl border border-[var(--color-status-error)]/30 bg-[var(--color-status-error)]/5 p-5 ${className}`}
    >
      <div className="flex items-start gap-3">
        <AlertCircle
          className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-status-error)]"
          aria-hidden="true"
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-sm font-semibold text-[var(--color-text-primary)]">
              {effectiveTitle}
            </h4>
            {problem && (
              <span className="rounded border border-[var(--color-status-error)]/25 bg-[var(--color-bg-surface)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--color-status-error)] tabular-nums">
                {problem.status} · {problem.code}
              </span>
            )}
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[var(--color-text-secondary)]">
            {effectiveDescription}
          </p>
          {problem?.errors && problem.errors.length > 0 && (
            <ul className="mt-2.5 space-y-1 border-l-2 border-[var(--color-status-error)]/40 pl-3 text-xs text-[var(--color-text-secondary)]">
              {problem.errors.map((err, idx) => (
                <li key={idx}>
                  <span className="font-mono font-medium text-[var(--color-text-primary)]">
                    {err.field}:
                  </span>{' '}
                  {err.message}
                </li>
              ))}
            </ul>
          )}
          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2">
            {problem?.requestId ? (
              <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                Ref: {problem.requestId}
              </span>
            ) : (
              <span />
            )}
            {onRetry && (
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                onClick={onRetry}
              >
                {t('common.retry')}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
