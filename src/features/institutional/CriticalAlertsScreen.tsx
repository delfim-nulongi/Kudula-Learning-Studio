import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  MessageSquareText,
  TrendingDown,
} from 'lucide-react';
import { getOrgVisualLabels } from '@/src/lib/institutional/orgLabels';
import type {
  InstitutionalAlertsResponse,
  InstitutionalDepartmentOption,
} from '@/src/types/contracts';

interface CriticalAlertsScreenProps {
  data: InstitutionalAlertsResponse | null;
  loading: boolean;
  error: string | null;
  canFilterDepartments: boolean;
  accessibleDepartments: InstitutionalDepartmentOption[];
  selectedDepartmentId: string | null;
  onSelectDepartmentFilter: (deptId: string | null) => void;
  onRetry: () => void;
}

export function CriticalAlertsScreen({
  data,
  loading,
  error,
  canFilterDepartments,
  accessibleDepartments,
  selectedDepartmentId,
  onSelectDepartmentFilter,
  onRetry,
}: CriticalAlertsScreenProps) {
  const labels = getOrgVisualLabels(data?.orgType);

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="h-24 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4 animate-pulse"
            >
              <div className="h-3 w-32 rounded bg-[var(--color-bg-subtle)]" />
              <div className="mt-4 h-7 w-16 rounded bg-[var(--color-bg-subtle)]" />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="h-56 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4 animate-pulse" />
          <div className="h-56 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4 animate-pulse" />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-[var(--color-status-error)]/30 bg-[var(--color-bg-surface)] p-6 text-center">
        <p className="text-sm font-semibold text-[var(--color-text-primary)]">{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 inline-flex h-9 items-center justify-center rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-4 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-container)] cursor-pointer"
        >
          Tentar novamente
        </button>
      </div>
    );
  }

  if (!data) return null;

  const maxTopicErrors = Math.max(1, ...data.topErrorTopics.map((t) => t.errorCount));

  return (
    <div className="space-y-6">
      {/* Scope Filter for org_admin */}
      {canFilterDepartments && accessibleDepartments.length > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-4 py-3">
          <span className="text-xs font-medium text-[var(--color-text-secondary)]">
            Escopo dos alertas e telemetria de aprendizagem
          </span>
          <select
            value={selectedDepartmentId ?? 'all'}
            onChange={(e) =>
              onSelectDepartmentFilter(e.target.value === 'all' ? null : e.target.value)
            }
            className="h-9 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3 text-xs font-semibold text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
          >
            <option value="all">Toda a organização ({data.organizationName})</option>
            {accessibleDepartments.map((d) => (
              <option key={d.id} value={d.id}>
                {labels.unitSingular}: {d.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Top Metrics Row including Tutor Kudu Questions Counter */}
      <section aria-label="Resumo de alertas e apoio do Tutor Kudu" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[var(--color-text-secondary)]">
              Dúvidas Respondidas pelo Tutor Kudu
            </p>
            <MessageSquareText className="h-4 w-4 text-[var(--color-action-primary)]" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tracking-tight text-[var(--color-text-primary)] tabular-nums">
            {data.tutorKuduQuestionsCount}
          </p>
          <p className="mt-1 text-[11px] text-[var(--color-text-muted)]">
            {data.departmentName
              ? `${labels.unitSingular}: ${data.departmentName}`
              : 'Acumulado na organização'}
          </p>
        </div>

        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[var(--color-text-secondary)]">
              Membros em Alerta de Risco / Inactividade
            </p>
            <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tracking-tight text-[var(--color-text-primary)] tabular-nums">
            {data.riskAlerts.length}
          </p>
          <p className="mt-1 text-[11px] text-[var(--color-text-muted)]">
            5+ dias sem acesso ou 2+ tentativas abaixo do mínimo
          </p>
        </div>

        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-[var(--color-text-secondary)]">
              Tópicos Críticos Identificados
            </p>
            <TrendingDown className="h-4 w-4 text-red-600 dark:text-red-400" />
          </div>
          <p className="mt-2 font-mono text-2xl font-bold tracking-tight text-[var(--color-text-primary)] tabular-nums">
            {data.topErrorTopics.length}
          </p>
          <p className="mt-1 text-[11px] text-[var(--color-text-muted)]">
            Top 3 temas com maior incidência de erro
          </p>
        </div>
      </section>

      {/* Main 2-column grid: Top 3 Error Topics + Risk/Inactivity Alerts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Top 3 Tópicos com Maior Erro */}
        <section className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)]">
          <div className="border-b border-[var(--color-border-default)] px-4 py-3.5">
            <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
              Top 3 Tópicos com Maior Erro
            </h2>
            <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
              Baseado em erros reais de avaliação registados nas missões oficiais.
            </p>
          </div>

          {data.topErrorTopics.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <CheckCircle2 className="mx-auto h-7 w-7 text-emerald-600 dark:text-emerald-400" />
              <p className="mt-2 text-sm font-semibold text-[var(--color-text-primary)]">
                Sem tópicos críticos registados
              </p>
              <p className="mt-1 text-xs text-[var(--color-text-muted)]">
                Os tópicos com maior taxa de erro aparecerão automaticamente após as avaliações.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--color-border-default)]">
              {data.topErrorTopics.map((item, idx) => {
                const widthPct = Math.round((item.errorCount / maxTopicErrors) * 100);
                return (
                  <div key={item.topic} className="px-4 py-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[var(--color-text-primary)]">
                          <span className="mr-1.5 font-mono text-[var(--color-text-muted)]">
                            0{idx + 1}.
                          </span>
                          {item.topic}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[var(--color-text-muted)] tabular-nums">
                          {item.affectedMembers}{' '}
                          {item.affectedMembers === 1 ? 'membro afectado' : 'membros afectados'}
                          {item.departmentName ? ` · ${item.departmentName}` : ''}
                        </p>
                      </div>
                      <span className="font-mono text-xs font-bold text-red-700 dark:text-red-400 tabular-nums whitespace-nowrap">
                        {item.errorCount} {item.errorCount === 1 ? 'erro' : 'erros'}
                      </span>
                    </div>
                    <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-bg-subtle)]">
                      <div
                        className="h-full rounded-full bg-red-600/80 dark:bg-red-500/80"
                        style={{ width: `${Math.max(8, widthPct)}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Alertas de Inactividade e Risco */}
        <section className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)]">
          <div className="border-b border-[var(--color-border-default)] px-4 py-3.5">
            <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
              Alertas de Inactividade e Risco
            </h2>
            <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
              Membros sem acesso há 5+ dias ou com 2+ tentativas abaixo da nota mínima.
            </p>
          </div>

          {data.riskAlerts.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <CheckCircle2 className="mx-auto h-7 w-7 text-emerald-600 dark:text-emerald-400" />
              <p className="mt-2 text-sm font-semibold text-[var(--color-text-primary)]">
                Nenhum membro em risco neste momento
              </p>
              <p className="mt-1 text-xs text-[var(--color-text-muted)]">
                Todos os membros activos estão dentro do ritmo esperado de acompanhamento.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--color-border-default)]">
              {data.riskAlerts.map((alert) => (
                <div key={alert.userId} className="px-4 py-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[var(--color-text-primary)] truncate">
                        {alert.memberName}
                      </p>
                      <p className="text-[11px] text-[var(--color-text-muted)] truncate">
                        {alert.departmentName}
                        {alert.missionTitle ? ` · ${alert.missionTitle}` : ''}
                      </p>
                    </div>
                    <span className="font-mono text-xs font-semibold text-[var(--color-text-primary)] tabular-nums whitespace-nowrap">
                      {alert.bestScore}% / {alert.minScore}%
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                    {alert.reasons.includes('low_score_attempts') && (
                      <span className="inline-flex items-center gap-1 font-semibold text-red-700 dark:text-red-400 tabular-nums">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          Em risco / Não apto ({alert.attempts} tentativas)
                        </span>
                      </span>
                    )}
                    {alert.reasons.includes('inactive_5d') && (
                      <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400 tabular-nums">
                        <Clock className="h-3.5 w-3.5 shrink-0" />
                        <span>Sem acesso há {alert.daysInactive ?? 5} dias</span>
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
