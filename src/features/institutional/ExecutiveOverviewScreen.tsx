import React, { useMemo, useState } from 'react';
import { ArrowRight, Building2, Search, UserPlus } from 'lucide-react';
import { getOrgVisualLabels } from '@/src/lib/institutional/orgLabels';
import type { InstitutionalExecutiveOverview } from '@/src/types/contracts';

interface ExecutiveOverviewScreenProps {
  data: InstitutionalExecutiveOverview | null;
  loading: boolean;
  error: string | null;
  onOpenDepartment: (departmentId: string) => void;
  onManageTeam?: () => void;
  onRetry: () => void;
}

export function ExecutiveOverviewScreen({
  data,
  loading,
  error,
  onOpenDepartment,
  onManageTeam,
  onRetry,
}: ExecutiveOverviewScreenProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const labels = getOrgVisualLabels(data?.orgType);

  const filteredDepartments = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return data.departments;
    return data.departments.filter(
      (dept) =>
        dept.departmentName.toLowerCase().includes(q) ||
        dept.leadName.toLowerCase().includes(q),
    );
  }, [data, searchQuery]);

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-24 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4 animate-pulse"
            >
              <div className="h-3 w-24 rounded bg-[var(--color-bg-subtle)]" />
              <div className="mt-4 h-7 w-16 rounded bg-[var(--color-bg-subtle)]" />
            </div>
          ))}
        </div>
        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4 space-y-3 animate-pulse">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-10 rounded bg-[var(--color-bg-subtle)]" />
          ))}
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

  const kpis = [
    {
      label: `Total de ${labels.unitPlural}`,
      value: String(data.kpis.totalDepartments),
      sub: `${data.maxSeats} lugares contratados`,
    },
    {
      label: 'Membros Activos',
      value: String(data.kpis.activeMembers),
      sub: labels.orgTypeName,
    },
    {
      label: 'Conclusão no Prazo',
      value: `${data.kpis.globalOnTimeCompletionPercent}%`,
      sub: 'Global da organização',
    },
    {
      label: 'Nota Média Geral',
      value: data.kpis.overallAverageScore !== null ? `${data.kpis.overallAverageScore}%` : '—',
      sub: 'Avaliações registadas',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top KPI Strip */}
      <section aria-label="Indicadores executivos" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpis.map((item) => (
          <div
            key={item.label}
            className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4"
          >
            <p className="text-xs font-medium text-[var(--color-text-secondary)]">{item.label}</p>
            <p className="mt-2 font-mono text-2xl font-bold tracking-tight text-[var(--color-text-primary)] tabular-nums">
              {item.value}
            </p>
            <p className="mt-1 text-[11px] text-[var(--color-text-muted)]">{item.sub}</p>
          </div>
        ))}
      </section>

      {/* Comparative Departments Table */}
      <section className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)]">
        <div className="flex flex-col gap-3 border-b border-[var(--color-border-default)] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[var(--color-text-primary)]">
              Comparativo por {labels.unitSingular}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
              {labels.executiveSubtitle}
            </p>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-text-muted)]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Filtrar ${labels.unitPlural.toLowerCase()} ou responsável...`}
              className="h-9 w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] pl-8 pr-3 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
            />
          </div>
        </div>

        {filteredDepartments.length === 0 ? (
          <div className="px-4 py-10 text-center">
            <Building2 className="mx-auto h-7 w-7 text-[var(--color-text-muted)]" />
            <p className="mt-2 text-sm font-medium text-[var(--color-text-primary)]">
              {data.departments.length === 0
                ? `Ainda não existem ${labels.unitPlural.toLowerCase()} nesta organização`
                : `Nenhum ${labels.unitSingular.toLowerCase()} encontrado`}
            </p>
            <p className="mt-1 text-xs text-[var(--color-text-muted)]">
              {data.departments.length === 0
                ? 'Configure departamentos e adicione membros reais para acompanhar os indicadores da organização.'
                : 'Ajuste a pesquisa ou confirme os departamentos activos desta organização.'}
            </p>
            {data.departments.length === 0 && onManageTeam && (
              <button
                type="button"
                onClick={onManageTeam}
                className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--color-action-primary)] px-4 text-xs font-semibold text-[var(--color-action-text)] hover:opacity-95 transition-opacity cursor-pointer"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>+ {labels.addMemberCta}</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/50 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                  <th className="px-4 py-2.5">{labels.unitSingular}</th>
                  <th className="px-4 py-2.5">{labels.leadColumnLabel}</th>
                  <th className="px-4 py-2.5 text-right">Membros</th>
                  <th className="px-4 py-2.5 text-right">% Conclusão</th>
                  <th className="px-4 py-2.5 text-right">Nota Média</th>
                  <th className="px-4 py-2.5 text-right">Acção</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border-default)] text-sm">
                {filteredDepartments.map((dept) => (
                  <tr
                    key={dept.departmentId}
                    className="hover:bg-[var(--color-bg-subtle)]/40 transition-colors"
                  >
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[var(--color-text-primary)] whitespace-nowrap">
                        {dept.departmentName}
                      </div>
                      {dept.atRiskCount > 0 && (
                        <p className="mt-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-400 tabular-nums">
                          {dept.atRiskCount}{' '}
                          {dept.atRiskCount === 1 ? 'alerta de risco' : 'alertas de risco'}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-xs font-medium text-[var(--color-text-primary)] whitespace-nowrap">
                        {dept.leadName}
                      </div>
                      <div className="text-[11px] text-[var(--color-text-muted)] whitespace-nowrap">
                        {dept.leadRoleLabel}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-[var(--color-text-primary)] tabular-nums">
                      {dept.activeMembersCount}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        <div className="hidden sm:block h-1.5 w-16 overflow-hidden rounded-full bg-[var(--color-bg-subtle)]">
                          <div
                            className="h-full rounded-full bg-[var(--color-action-primary)]"
                            style={{ width: `${Math.min(100, Math.max(0, dept.completionRatePercent))}%` }}
                          />
                        </div>
                        <span className="font-mono text-xs font-semibold text-[var(--color-text-primary)] tabular-nums">
                          {dept.completionRatePercent}%
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-[var(--color-text-primary)] tabular-nums">
                      {dept.averageScore !== null ? `${dept.averageScore}%` : '—'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => onOpenDepartment(dept.departmentId)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 text-xs font-semibold text-[var(--color-text-primary)] hover:border-[var(--color-action-primary)] hover:text-[var(--color-action-primary)] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <span>{labels.openUnitCta}</span>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
