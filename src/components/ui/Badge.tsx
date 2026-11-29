import React from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  Loader2,
} from 'lucide-react';

import type { TranslationKey } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';

export type OperationalStatus =
  | 'verified'
  | 'pending'
  | 'processing'
  | 'failed'
  | 'needs_review'
  | 'neutral';

interface StatusBadgeProps {
  status: OperationalStatus;
  label?: string;
  className?: string;
}

const STATUS_META: Record<
  OperationalStatus,
  { labelKey: TranslationKey; style: string; icon: React.ReactNode }
> = {
  verified: {
    labelKey: 'status.verified',
    style:
      'text-[var(--color-status-success)] bg-[var(--color-status-success)]/10 border-[var(--color-status-success)]/25',
    icon: <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
  },
  pending: {
    labelKey: 'status.pending',
    style:
      'text-[var(--color-text-secondary)] bg-[var(--color-bg-subtle)] border-[var(--color-border-strong)]',
    icon: <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
  },
  processing: {
    labelKey: 'status.processing',
    style:
      'text-[var(--color-status-info)] bg-[var(--color-status-info)]/10 border-[var(--color-status-info)]/25',
    icon: <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" aria-hidden="true" />,
  },
  needs_review: {
    labelKey: 'status.needsReview',
    style:
      'text-[var(--color-status-warning)] bg-[var(--color-status-warning)]/10 border-[var(--color-status-warning)]/25',
    icon: <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
  },
  failed: {
    labelKey: 'status.failed',
    style:
      'text-[var(--color-status-error)] bg-[var(--color-status-error)]/10 border-[var(--color-status-error)]/25',
    icon: <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
  },
  neutral: {
    labelKey: 'status.neutral',
    style:
      'text-[var(--color-text-secondary)] bg-[var(--color-bg-surface)] border-[var(--color-border-default)]',
    icon: <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />,
  },
};

export function StatusBadge({ status, label, className = '' }: StatusBadgeProps) {
  const { t } = useApp();
  const meta = STATUS_META[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${meta.style} ${className}`}
    >
      {meta.icon}
      <span>{label ?? t(meta.labelKey)}</span>
    </span>
  );
}
