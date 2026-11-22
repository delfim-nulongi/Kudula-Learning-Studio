import React from 'react';
import {
  CheckCircle2,
  Circle,
  Loader2,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import type { AsyncTask, TaskExecutionState } from '@/src/types/contracts';
import { StatusBadge, type OperationalStatus } from './Badge';
import { Button } from './Button';

const STATE_CONFIG: Record<
  TaskExecutionState,
  { label: string; badge: OperationalStatus }
> = {
  idle: { label: 'Em espera', badge: 'neutral' },
  planning: { label: 'A planear', badge: 'processing' },
  running: { label: 'Em execução', badge: 'processing' },
  awaiting_approval: { label: 'A aguardar aprovação', badge: 'needs_review' },
  validating: { label: 'A validar resultado', badge: 'processing' },
  completed: { label: 'Concluída', badge: 'verified' },
  failed: { label: 'Falhou', badge: 'failed' },
  cancelled: { label: 'Cancelada', badge: 'pending' },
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
  return (
    <div className="rounded-lg border border-[var(--color-status-warning)]/35 bg-[var(--color-status-warning)]/10 p-3.5">
      <div className="flex items-start gap-2.5">
        <ShieldAlert
          className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-status-warning)]"
          aria-hidden="true"
        />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold text-[var(--color-text-primary)]">
            Aprovação humana necessária
          </p>
          <p className="mt-1 text-xs leading-relaxed text-[var(--color-text-secondary)]">
            {prompt}
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Button size="sm" variant="primary" loading={busy} onClick={onApprove}>
              Aprovar e continuar
            </Button>
            <Button size="sm" variant="secondary" disabled={busy} onClick={onCancel}>
              Cancelar execução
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
  const meta = STATE_CONFIG[task.state];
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
          <StatusBadge status={meta.badge} label={meta.label} />
          {isActive && onCancel && task.state !== 'awaiting_approval' && (
            <Button size="sm" variant="ghost" onClick={onCancel} disabled={busy}>
              Cancelar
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
              'Confirme para prosseguir com a conclusão desta operação.'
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
