import React from 'react';
import {
  CheckCircle2,
  Circle,
  Loader2,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import { useApp } from '@/src/stores/appContext';
import { pickLocale } from '@/src/lib/i18n';
import type { AsyncTask, TaskExecutionState } from '@/src/types/contracts';
import { StatusBadge, type OperationalStatus } from './Badge';
import { Button } from './Button';

const STATE_BADGE: Record<TaskExecutionState, OperationalStatus> = {
  idle: 'neutral',
  planning: 'processing',
  running: 'processing',
  awaiting_approval: 'needs_review',
  validating: 'processing',
  completed: 'verified',
  failed: 'failed',
  cancelled: 'pending',
};

export function ApprovalCard({
  prompt,
  onApprove,
  onCancel,
  busy = false,
}: {
  prompt: string;
  onApprove: () => void;
  onCancel: () => void;
  busy?: boolean;
}) {
  const { locale } = useApp();
  return (
    <div className="rounded-lg border border-[var(--color-status-warning)]/35 bg-[var(--color-status-warning)]/10 p-3.5">
      <div className="flex items-start gap-2.5">
        <ShieldAlert
          className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-status-warning)]"
          aria-hidden="true"
        />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-[var(--color-text-primary)]">
            {pickLocale(locale, {
              pt: 'Aprovação humana necessária',
              en: 'Human approval required',
              fr: 'Approbation humaine requise',
            })}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[var(--color-text-secondary)]">
            {prompt}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button size="sm" variant="primary" loading={busy} onClick={onApprove}>
              {pickLocale(locale, {
                pt: 'Aprovar e continuar',
                en: 'Approve and continue',
                fr: 'Approuver et continuer',
              })}
            </Button>
            <Button size="sm" variant="secondary" disabled={busy} onClick={onCancel}>
              {pickLocale(locale, {
                pt: 'Cancelar execução',
                en: 'Cancel execution',
                fr: "Annuler l'exécution",
              })}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ExecutionTracker({
  task,
  onApprove,
  onCancel,
  busy = false,
  className = '',
}: {
  task: AsyncTask;
  onApprove?: () => void;
  onCancel?: () => void;
  busy?: boolean;
  className?: string;
}) {
  const { locale, t } = useApp();
  const stateLabels: Record<TaskExecutionState, string> = {
    idle: pickLocale(locale, { pt: 'Em espera', en: 'Idle', fr: 'En attente' }),
    planning: pickLocale(locale, { pt: 'A planear', en: 'Planning', fr: 'Planification' }),
    running: pickLocale(locale, { pt: 'Em execução', en: 'Running', fr: 'En cours' }),
    awaiting_approval: pickLocale(locale, {
      pt: 'A aguardar aprovação',
      en: 'Awaiting approval',
      fr: "En attente d'approbation",
    }),
    validating: pickLocale(locale, {
      pt: 'A validar resultado',
      en: 'Validating output',
      fr: 'Validation du résultat',
    }),
    completed: pickLocale(locale, { pt: 'Concluída', en: 'Completed', fr: 'Terminée' }),
    failed: pickLocale(locale, { pt: 'Falhou', en: 'Failed', fr: 'Échec' }),
    cancelled: pickLocale(locale, { pt: 'Cancelada', en: 'Cancelled', fr: 'Annulée' }),
  };
  const badge = STATE_BADGE[task.state];
  const stateLabel = stateLabels[task.state];
  const isActive =
    task.state === 'planning' ||
    task.state === 'running' ||
    task.state === 'awaiting_approval' ||
    task.state === 'validating';

  return (
    <div
      className={`rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-elevated)] p-4 ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[var(--color-text-primary)]">{task.title}</p>
          <p className="mt-0.5 font-mono text-[11px] text-[var(--color-text-muted)]">
            {task.id} · {task.progress}%
          </p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge status={badge} label={stateLabel} />
          {isActive && onCancel && task.state !== 'awaiting_approval' && (
            <Button size="sm" variant="ghost" onClick={onCancel} disabled={busy}>
              {t('common.cancel')}
            </Button>
          )}
        </div>
      </div>

      {/* Progress Bar */}
      <div
        className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-bg-subtle)]"
        role="progressbar"
        aria-valuenow={task.progress}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div
          className={`h-full transition-all duration-300 ${
            task.state === 'failed'
              ? 'bg-[var(--color-status-error)]'
              : task.state === 'completed'
                ? 'bg-[var(--color-status-success)]'
                : 'bg-[var(--color-action-primary)]'
          }`}
          style={{ width: `${task.progress}%` }}
        />
      </div>

      {/* Step List */}
      <ol className="mt-3.5 space-y-2">
        {task.steps.map((step) => (
          <li key={step.id} className="flex items-start gap-2.5 text-xs">
            <span className="mt-0.5 shrink-0">
              {step.status === 'done' && (
                <CheckCircle2
                  className="h-3.5 w-3.5 text-[var(--color-status-success)]"
                  aria-hidden="true"
                />
              )}
              {step.status === 'active' && (
                <Loader2
                  className="h-3.5 w-3.5 animate-spin text-[var(--color-action-primary)]"
                  aria-hidden="true"
                />
              )}
              {step.status === 'error' && (
                <XCircle
                  className="h-3.5 w-3.5 text-[var(--color-status-error)]"
                  aria-hidden="true"
                />
              )}
              {step.status === 'pending' && (
                <Circle
                  className="h-3.5 w-3.5 text-[var(--color-text-muted)]"
                  aria-hidden="true"
                />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <span
                className={
                  step.status === 'pending'
                    ? 'text-[var(--color-text-muted)]'
                    : 'text-[var(--color-text-primary)]'
                }
              >
                {step.label}
              </span>
              {step.detail && (
                <span className="ml-2 font-mono text-[11px] text-[var(--color-text-secondary)]">
                  — {step.detail}
                </span>
              )}
            </div>
          </li>
        ))}
      </ol>

      {task.state === 'awaiting_approval' && onApprove && onCancel && (
        <div className="mt-4">
          <ApprovalCard
            prompt={
              task.approvalPrompt ??
              pickLocale(locale, {
                pt: 'Confirme para prosseguir com a conclusão desta operação.',
                en: 'Confirm to proceed with completing this operation.',
                fr: 'Confirmez pour poursuivre et terminer cette opération.',
              })
            }
            onApprove={onApprove}
            onCancel={onCancel}
            busy={busy}
          />
        </div>
      )}

      {task.resultSummary && (
        <p className="mt-3.5 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3 py-2 text-xs text-[var(--color-text-secondary)]">
          {task.resultSummary}
        </p>
      )}
    </div>
  );
}
