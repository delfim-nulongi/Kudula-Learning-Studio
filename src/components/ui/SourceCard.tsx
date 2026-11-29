import React from 'react';
import { BookOpen, ExternalLink, FileText } from 'lucide-react';
import { useApp } from '@/src/stores/appContext';
import { pickLocale } from '@/src/lib/i18n';
import { StatusBadge, type OperationalStatus } from './Badge';

export interface SourceCardProps {
  referenceCode: string;
  title: string;
  excerpt: string;
  origin: string;
  status: OperationalStatus;
  statusLabel?: string;
  documentType?: string;
  onInspect?: () => void;
  className?: string;
}

export function SourceCard({
  referenceCode,
  title,
  excerpt,
  origin,
  status,
  statusLabel,
  documentType,
  onInspect,
  className = '',
}: SourceCardProps) {
  const { locale } = useApp();
  const effectiveDocType =
    documentType ??
    pickLocale(locale, {
      pt: 'Documento Académico',
      en: 'Academic Document',
      fr: 'Document académique',
    });

  return (
    <article
      className={`rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-elevated)] p-4 transition-colors hover:border-[var(--color-border-strong)] ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="rounded-md bg-[var(--color-bg-subtle)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--color-accent-cyan)] tabular-nums">
            {referenceCode}
          </span>
          <span className="truncate text-xs text-[var(--color-text-muted)]">{effectiveDocType}</span>
        </div>
        <StatusBadge status={status} label={statusLabel} />
      </div>

      <h4 className="mt-2.5 text-sm font-semibold leading-snug text-[var(--color-text-primary)]">
        {title}
      </h4>
      <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-text-secondary)]">
        {excerpt}
      </p>

      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border-default)] pt-3 text-xs">
        <span className="inline-flex items-center gap-1.5 text-[var(--color-text-secondary)]">
          <BookOpen className="h-3.5 w-3.5 text-[var(--color-text-muted)]" aria-hidden="true" />
          <span>{origin}</span>
        </span>
        {onInspect ? (
          <button
            type="button"
            onClick={onInspect}
            className="inline-flex items-center gap-1 font-medium text-[var(--color-action-primary)] hover:underline cursor-pointer"
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              {pickLocale(locale, {
                pt: 'Inspeccionar fonte',
                en: 'Inspect source',
                fr: 'Inspecter la source',
              })}
            </span>
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </button>
        ) : (
          <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
            {pickLocale(locale, {
              pt: 'Citação estruturada',
              en: 'Structured citation',
              fr: 'Citation structurée',
            })}
          </span>
        )}
      </div>
    </article>
  );
}
