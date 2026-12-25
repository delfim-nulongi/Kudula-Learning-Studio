import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileText,
  Plus,
  Search,
  Users,
} from 'lucide-react';
import {
  getMissionStatusLabel,
  getOrgVisualLabels,
  getReadinessLabel,
} from '@/src/lib/institutional/orgLabels';
import type {
  DepartmentDetailResponse,
  InstitutionalDepartmentOption,
  MissionProgressStatus,
  ReadinessStatus,
} from '@/src/types/contracts';

interface DepartmentViewScreenProps {
  data: DepartmentDetailResponse | null;
  loading: boolean;
  error: string | null;
  accessibleDepartments: InstitutionalDepartmentOption[];
  selectedDepartmentId: string | null;
  canManageMissions: boolean;
  onSelectDepartment: (deptId: string) => void;
  onSelectMission: (missionId: string) => void;
  onOpenNewMission: () => void;
  onRetry: () => void;
}

function formatDatePt(iso: string | null): string {
  if (!iso) return 'Sem acesso';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('pt-PT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function StatusCell({ status }: { status: MissionProgressStatus | null }) {
  const label = getMissionStatusLabel(status);
  if (status === 'completed') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
        <span>{label}</span>
      </span>
    );
  }
  if (status === 'overdue') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700 dark:text-red-400 whitespace-nowrap">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
        <span>{label}</span>
      </span>
    );
  }
  if (status === 'in_progress') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-400 whitespace-nowrap">
        <Clock className="h-3.5 w-3.5 shrink-0" />
        <span>{label}</span>
      </span>
    );
  }
  return (
    <span className="text-xs font-medium text-[var(--color-text-muted)] whitespace-nowrap">
      {label}
    </span>
  );
}

function ReadinessSeal({ readiness }: { readiness: ReadinessStatus }) {
  const label = getReadinessLabel(readiness);
  if (readiness === 'apto') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-600/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 whitespace-nowrap">
        <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
        <span>{label}</span>
      </span>
    );
  }
  if (readiness === 'at_risk') {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-md border border-red-600/30 bg-red-500/10 px-2 py-0.5 text-[11px] font-semibold text-red-800 dark:text-red-300 whitespace-nowrap">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
        <span>{label}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--color-text-secondary)] whitespace-nowrap">
      <span>{label}</span>
    </span>
  );
}

export function DepartmentViewScreen({
  data,
  loading,
  error,
  accessibleDepartments,
  selectedDepartmentId,
  canManageMissions,
  onSelectDepartment,
  onSelectMission,
  onOpenNewMission,
  onRetry,
}: DepartmentViewScreenProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [readinessFilter, setReadinessFilter] = useState<'all' | ReadinessStatus>('all');
  const labels = getOrgVisualLabels(data?.orgType);

  const filteredMembers = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    return data.members.filter((m) => {
      if (readinessFilter !== 'all' && m.readiness !== readinessFilter) return false;
      if (!q) return true;
      return (
        m.memberName.toLowerCase().includes(q) ||
        m.memberEmail.toLowerCase().includes(q) ||
        (m.missionTitle ?? '').toLowerCase().includes(q)
      );
    });
  }, [data, searchQuery, readinessFilter]);

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {Array.from({ length: 3 }).map((_, i) => (
            <div
              key={i}
              className="h-24 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4 animate-pulse"
            >
              <div className="h-3 w-28 rounded bg-[var(--color-bg-subtle)]" />
              <div className="mt-4 h-7 w-16 rounded bg-[var(--color-bg-subtle)]" />
            </div>
          ))}
        </div>
        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4 space-y-3 animate-pulse">
          {Array.from({ length: 4 }).map((_, i) => (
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

  if (!data) {
    return (
      <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-8 text-center">
        <Users className="mx-auto h-7 w-7 text-[var(--color-text-muted)]" />
        <p className="mt-2 text-sm font-semibold text-[var(--color-text-primary)]">
          Seleccione um {labels.unitSingular.toLowerCase()} para visualizar os membros
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Department & Mission Control Strip */}
      <div className="flex flex-col gap-3 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          {accessibleDepartments.length > 1 ? (
            <label className="flex items-center gap-2 text-xs font-medium text-[var(--color-text-secondary)]">
              <span>{labels.unitSingular}:</span>
              <select
                value={selectedDepartmentId ?? data.departmentId}
                onChange={(e) => onSelectDepartment(e.target.value)}
                className="h-9 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-2.5 text-xs font-semibold text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
              >
                {accessibleDepartments.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <div>
              <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                {data.departmentName}
              </p>
              <p className="text-[11px] text-[var(--color-text-muted)]">
                {data.scopedToSupervisorTeam
                  ? `Escopo restrito · ${labels.teamScopeLabel}`
                  : `${labels.unitSingular} completo`}
              </p>
            </div>
          )}

          {data.missions.length > 1 && (
            <label className="flex items-center gap-2 text-xs font-medium text-[var(--color-text-secondary)]">
              <span>Missão:</span>
              <select
                value={data.activeMission?.id ?? ''}
                onChange={(e) => onSelectMission(e.target.value)}
                className="h-9 max-w-[260px] rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-2.5 text-xs font-medium text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
              >
                {data.missions.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.title}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        {canManageMissions && (
          <button
            type="button"
            onClick={onOpenNewMission}
            className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-[var(--color-action-primary)] px-3.5 text-xs font-semibold text-[var(--color-action-text)] hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span>+ {labels.newMissionCta}</span>
          </button>
        )}
      </div>

      {/* Active Mission Metadata Strip (clean unboxed metadata) */}
      {data.activeMission && (
        <div className="space-y-1.5 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/40 px-4 py-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[var(--color-text-secondary)]">
              <FileText className="h-3.5 w-3.5 text-[var(--color-action-primary)] shrink-0" />
              <span className="font-semibold text-[var(--color-text-primary)]">
                {data.activeMission.title}
              </span>
              <span className="text-[var(--color-text-muted)]">·</span>
              <span>
                PDF Oficial: {data.activeMission.documentTitle} ({data.activeMission.documentVersionLabel})
              </span>
            </div>
            <div className="flex items-center gap-x-2 font-mono text-[11px] text-[var(--color-text-muted)] tabular-nums whitespace-nowrap">
              <span>Mínimo {data.activeMission.minScore}%</span>
              <span>·</span>
              <span>Prazo {formatDatePt(data.activeMission.dueAt)}</span>
            </div>
          </div>
          {data.activeMission.description && (
            <p className="pl-5 text-[11.5px] leading-relaxed text-[var(--color-text-secondary)]">
              {data.activeMission.description}
            </p>
          )}
        </div>
      )}

      {/* Top 3 KPI Cards */}
      <section aria-label="Indicadores do departamento" className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4">
          <p className="text-xs font-medium text-[var(--color-text-secondary)]">
            Membros Activos
          </p>
          <p className="mt-2 font-mono text-2xl font-bold tracking-tight text-[var(--color-text-primary)] tabular-nums">
            {data.kpis.activeMembers}
          </p>
          <p className="mt-1 text-[11px] text-[var(--color-text-muted)]">
            {data.scopedToSupervisorTeam ? labels.teamScopeLabel : labels.memberPlural}
          </p>
        </div>

        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4">
          <p className="text-xs font-medium text-[var(--color-text-secondary)]">
            Conclusão da Missão Actual
          </p>
          <p className="mt-2 font-mono text-2xl font-bold tracking-tight text-[var(--color-text-primary)] tabular-nums">
            {data.kpis.currentMissionCompletionPercent}%
          </p>
          <p className="mt-1 text-[11px] text-[var(--color-text-muted)]">
            {data.activeMission ? `Meta de aprovação: ${data.activeMission.minScore}%` : 'Sem missão activa'}
          </p>
        </div>

        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4">
          <p className="text-xs font-medium text-[var(--color-text-secondary)]">
            Nota Média
          </p>
          <p className="mt-2 font-mono text-2xl font-bold tracking-tight text-[var(--color-text-primary)] tabular-nums">
            {data.kpis.averageScore !== null ? `${data.kpis.averageScore}%` : '—'}
          </p>
          <p className="mt-1 text-[11px] text-[var(--color-text-muted)]">
            Melhor resultado por membro
          </p>
        </div>
      </section>

      {/* Member Progress Table */}
      <section className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)]">
        <div className="flex flex-col gap-3 border-b border-[var(--color-border-default)] px-4 py-3.5 md:flex-row md:items-center md:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'all', label: 'Todos' },
                { id: 'apto', label: 'Apto' },
                { id: 'at_risk', label: 'Em risco' },
                { id: 'in_progress', label: 'Em progresso' },
              ] as const
            ).map((tab) => {
              const active = readinessFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setReadinessFilter(tab.id)}
                  className={`h-8 rounded-lg px-2.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[var(--color-bg-container)] text-[var(--color-text-primary)] font-semibold'
                      : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="relative w-full md:w-64">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-text-muted)]" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Pesquisar ${labels.memberSingular.toLowerCase()}...`}
              className="h-9 w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] pl-8 pr-3 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
            />
          </div>
        </div>

        {filteredMembers.length === 0 ? (
          <div className="px-4 py-10 text-center">
            <Users className="mx-auto h-7 w-7 text-[var(--color-text-muted)]" />
            <p className="mt-2 text-sm font-semibold text-[var(--color-text-primary)]">
              Nenhum membro encontrado neste filtro
            </p>
            <p className="mt-1 text-xs text-[var(--color-text-muted)]">
              {data.members.length === 0
                ? 'Ainda não existem membros activos vinculados a este escopo.'
                : 'Limpe os filtros para ver todos os membros acompanhados.'}
            </p>
            {canManageMissions && !data.activeMission && (
              <button
                type="button"
                onClick={onOpenNewMission}
                className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--color-action-primary)] px-3.5 text-xs font-semibold text-[var(--color-action-text)] cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Criar primeira missão</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/50 text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                  <th className="px-4 py-2.5">Nome</th>
                  <th className="px-4 py-2.5">Missão Actual</th>
                  <th className="px-4 py-2.5">Estado</th>
                  <th className="px-4 py-2.5 text-right">Melhor Nota</th>
                  <th className="px-4 py-2.5">Selo de Prontidão</th>
                  <th className="px-4 py-2.5 text-right">Último Acesso</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--color-border-default)] text-sm">
                {filteredMembers.map((member) => (
                  <tr
                    key={member.userId}
                    className="hover:bg-[var(--color-bg-subtle)]/40 transition-colors"
                  >
                    <td className="px-4 py-3">
                      <div className="font-semibold text-[var(--color-text-primary)] whitespace-nowrap">
                        {member.memberName}
                      </div>
                      <div className="text-[11px] text-[var(--color-text-muted)] whitespace-nowrap">
                        {member.memberEmail}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className="text-xs font-medium text-[var(--color-text-primary)]">
                        {member.missionTitle ?? 'Sem missão atribuída'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <StatusCell status={member.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="font-mono text-xs font-semibold text-[var(--color-text-primary)] tabular-nums">
                        {member.attempts > 0 || member.bestScore > 0
                          ? `${member.bestScore}%`
                          : '—'}
                      </div>
                      <div className="font-mono text-[10px] text-[var(--color-text-muted)] tabular-nums">
                        {member.attempts}{' '}
                        {member.attempts === 1 ? 'tentativa' : 'tentativas'}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <ReadinessSeal readiness={member.readiness} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="font-mono text-xs text-[var(--color-text-primary)] tabular-nums whitespace-nowrap">
                        {formatDatePt(member.lastAccessAt)}
                      </div>
                      {member.daysInactive !== null && member.daysInactive >= 5 && member.status !== 'completed' && (
                        <div className="text-[10px] font-semibold text-amber-700 dark:text-amber-400 tabular-nums whitespace-nowrap">
                          {member.daysInactive}d inactivo
                        </div>
                      )}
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
