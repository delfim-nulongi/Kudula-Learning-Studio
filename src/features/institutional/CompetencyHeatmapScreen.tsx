import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  Download,
  Eye,
  FileSpreadsheet,
  Filter,
  Grid3X3,
  Info,
  Printer,
  RotateCcw,
  Users,
  X,
} from 'lucide-react';
import { getOrgVisualLabels, getReadinessLabel } from '@/src/lib/institutional/orgLabels';
import {
  downloadInstitutionalReportCsv,
  formatReportDateTime,
  getPeriodLabel,
  triggerExecutiveReportPrint,
} from '@/src/lib/institutional/reportExport';
import type {
  HeatmapMasteryStatus,
  HeatmapPeriodFilter,
  InstitutionalHeatmapCell,
  InstitutionalHeatmapMemberRow,
  InstitutionalHeatmapResponse,
} from '@/src/types/contracts';
import {
  ExecutiveReportPreviewModal,
  ExecutiveReportSheet,
} from './ExecutiveReportPrintView';

interface CompetencyHeatmapScreenProps {
  data: InstitutionalHeatmapResponse | null;
  loading: boolean;
  error: string | null;
  canSelectDepartment: boolean;
  selectedDepartmentId: string | null;
  selectedMissionId: string | null;
  selectedPeriod: HeatmapPeriodFilter;
  onSelectDepartment: (deptId: string | null) => void;
  onSelectMission: (missionId: string | null) => void;
  onSelectPeriod: (period: HeatmapPeriodFilter) => void;
  onExportCsvSuccess: (filename: string) => void;
  onRetry: () => void;
}

interface SelectedCellDetail {
  row: InstitutionalHeatmapMemberRow;
  cell: InstitutionalHeatmapCell;
}

function getMasteryCellClasses(status: HeatmapMasteryStatus, selected: boolean): string {
  const ring = selected ? 'ring-2 ring-[var(--color-action-primary)] ring-offset-1 ring-offset-[var(--color-bg-surface)]' : '';
  switch (status) {
    case 'mastered':
      return `border-emerald-500/35 bg-emerald-500/15 text-emerald-800 hover:bg-emerald-500/25 dark:border-emerald-400/30 dark:bg-emerald-500/20 dark:text-emerald-200 dark:hover:bg-emerald-500/30 ${ring}`;
    case 'developing':
      return `border-amber-500/40 bg-amber-500/15 text-amber-900 hover:bg-amber-500/25 dark:border-amber-400/35 dark:bg-amber-500/20 dark:text-amber-200 dark:hover:bg-amber-500/30 ${ring}`;
    case 'critical':
      return `border-red-500/40 bg-red-500/15 text-red-800 hover:bg-red-500/25 dark:border-red-400/35 dark:bg-red-500/20 dark:text-red-200 dark:hover:bg-red-500/30 ${ring}`;
    default:
      return `border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] text-[var(--color-text-muted)] hover:bg-[var(--color-bg-container)] ${ring}`;
  }
}

function getMasteryShortCue(status: HeatmapMasteryStatus): string {
  switch (status) {
    case 'mastered':
      return 'Dominado';
    case 'developing':
      return 'Atenção';
    case 'critical':
      return 'Crítico';
    default:
      return 'Não aval.';
  }
}

function getMasteryFullLabel(status: HeatmapMasteryStatus): string {
  switch (status) {
    case 'mastered':
      return 'Dominado / Apto (>= 80%)';
    case 'developing':
      return 'Em desenvolvimento / Atenção (50% – 79%)';
    case 'critical':
      return 'Lacuna crítica — prioridade para reforço (< 50%)';
    default:
      return 'Ainda não avaliado neste período';
  }
}

const PERIOD_OPTIONS: Array<{ value: HeatmapPeriodFilter; label: string }> = [
  { value: '30d', label: 'Últimos 30 dias' },
  { value: '90d', label: 'Últimos 90 dias' },
  { value: 'all', label: 'Tudo' },
];

export function CompetencyHeatmapScreen({
  data,
  loading,
  error,
  canSelectDepartment,
  selectedDepartmentId,
  selectedMissionId,
  selectedPeriod,
  onSelectDepartment,
  onSelectMission,
  onSelectPeriod,
  onExportCsvSuccess,
  onRetry,
}: CompetencyHeatmapScreenProps) {
  const [selectedCell, setSelectedCell] = useState<SelectedCellDetail | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);

  const labels = getOrgVisualLabels(data?.orgType);

  // Keep selected cell synchronized when data refreshes
  const activeDetail = useMemo<SelectedCellDetail | null>(() => {
    if (!selectedCell || !data) return null;
    const row = data.rows.find((r) => r.userId === selectedCell.row.userId);
    if (!row) return null;
    const cell = row.cells[selectedCell.cell.topicId];
    if (!cell) return null;
    return { row, cell };
  }, [selectedCell, data]);

  const handleExportCsv = () => {
    if (!data) return;
    const filename = downloadInstitutionalReportCsv(data);
    onExportCsvSuccess(filename);
  };

  const handleExportPdf = () => {
    if (!data) return;
    triggerExecutiveReportPrint(data);
  };

  if (loading && !data) {
    return (
      <div className="space-y-4">
        <div className="h-24 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4 animate-pulse" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="h-24 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4 animate-pulse"
            />
          ))}
        </div>
        <div className="h-72 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4 animate-pulse" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-[var(--color-status-error)]/30 bg-[var(--color-bg-surface)] p-6 text-center">
        <AlertCircle className="mx-auto h-7 w-7 text-[var(--color-status-error)]" />
        <h3 className="mt-2.5 text-sm font-semibold text-[var(--color-text-primary)]">
          Não foi possível carregar o Heatmap & Relatórios
        </h3>
        <p className="mt-1 text-xs text-[var(--color-text-secondary)]">{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--color-action-primary)] px-4 text-xs font-semibold text-[var(--color-action-text)] cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Tentar novamente</span>
        </button>
      </div>
    );
  }

  if (!data) return null;

  const fixedDeptName =
    data.filters.departmentName ?? data.accessibleDepartments[0]?.name ?? labels.unitSingular;

  return (
    <div className="space-y-6">
      {/* Top Bar: Title + 1-Click Export Center */}
      <section className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0 space-y-1">
            <h2 className="text-base font-bold tracking-tight text-[var(--color-text-primary)] sm:text-lg">
              Mapa de Calor de Competências & Relatórios Executivos
            </h2>
            <p className="text-xs text-[var(--color-text-secondary)]">
              Diagnóstico matricial de domínio por tópico ({getPeriodLabel(data.filters.period)})
              {data.scopedToSupervisorTeam ? ` · Escopo: ${labels.teamScopeLabel}` : ''}
              {data.filters.departmentName ? ` · ${labels.unitSingular}: ${data.filters.departmentName}` : ''}
            </p>
          </div>

          {/* 1-Click Export Center */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Exportar CSV / Excel</span>
            </button>

            <button
              type="button"
              onClick={() => setPreviewOpen(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3 text-xs font-medium text-[var(--color-text-secondary)] hover:border-[var(--color-border-strong)] hover:text-[var(--color-text-primary)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Eye className="h-3.5 w-3.5 shrink-0" />
              <span>Pré-visualizar A4</span>
            </button>

            <button
              type="button"
              onClick={handleExportPdf}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--color-action-primary)] px-3.5 text-xs font-semibold text-[var(--color-action-text)] hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap shrink-0"
            >
              <Printer className="h-3.5 w-3.5 shrink-0" />
              <span>Exportar Relatório Executivo (PDF)</span>
            </button>
          </div>
        </div>

        {/* Filter Bar: Department + Mission/Manual + Period */}
        <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[var(--color-border-default)] pt-4 md:grid-cols-12">
          {/* Department Filter */}
          <div className="md:col-span-4">
            <label
              htmlFor="heatmap-dept-filter"
              className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--color-text-secondary)]"
            >
              <Filter className="h-3 w-3 text-[var(--color-text-muted)]" />
              <span>{labels.unitSingular}</span>
            </label>
            {canSelectDepartment ? (
              <select
                id="heatmap-dept-filter"
                value={selectedDepartmentId ?? ''}
                onChange={(e) => onSelectDepartment(e.target.value || null)}
                className="mt-1.5 h-9 w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-2.5 text-xs font-medium text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
              >
                <option value="">Todos os {labels.unitPlural}</option>
                {data.accessibleDepartments.map((dept) => (
                  <option key={dept.id} value={dept.id}>
                    {dept.name}
                  </option>
                ))}
              </select>
            ) : (
              <div className="mt-1.5 flex h-9 items-center rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2.5 text-xs font-semibold text-[var(--color-text-primary)]">
                <span className="truncate">{fixedDeptName}</span>
              </div>
            )}
          </div>

          {/* Mission / Manual Filter */}
          <div className="md:col-span-4">
            <label
              htmlFor="heatmap-mission-filter"
              className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--color-text-secondary)]"
            >
              <Grid3X3 className="h-3 w-3 text-[var(--color-text-muted)]" />
              <span>Missão / Manual Oficial</span>
            </label>
            <select
              id="heatmap-mission-filter"
              value={selectedMissionId ?? ''}
              onChange={(e) => onSelectMission(e.target.value || null)}
              className="mt-1.5 h-9 w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-2.5 text-xs font-medium text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
            >
              <option value="">Todas as missões activas</option>
              {data.availableMissions.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title} ({m.documentVersionLabel})
                </option>
              ))}
            </select>
          </div>

          {/* Period Segmented Filter */}
          <div className="md:col-span-4">
            <span className="flex items-center gap-1.5 text-[11px] font-semibold text-[var(--color-text-secondary)]">
              <Calendar className="h-3 w-3 text-[var(--color-text-muted)]" />
              <span>Período de análise</span>
            </span>
            <div
              role="group"
              aria-label="Seleccionar período de análise"
              className="mt-1.5 grid grid-cols-3 gap-1 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] p-0.5"
            >
              {PERIOD_OPTIONS.map((opt) => {
                const active = selectedPeriod === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSelectPeriod(opt.value)}
                    className={`h-8 rounded-md px-2 text-[11px] transition-colors cursor-pointer whitespace-nowrap truncate ${
                      active
                        ? 'bg-[var(--color-action-primary)] font-semibold text-[var(--color-action-text)]'
                        : 'font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Period KPI Strip */}
      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4">
          <p className="text-xs font-medium text-[var(--color-text-muted)]">
            {labels.memberPlural} Activos
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[var(--color-text-primary)] tabular-nums">
            {data.kpis.activeMembersCount}
          </p>
          <p className="mt-1 text-[11px] text-[var(--color-text-secondary)] tabular-nums">
            {data.kpis.evaluatedMembersCount} avaliados no período
          </p>
        </div>

        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4">
          <p className="text-xs font-medium text-[var(--color-text-muted)]">
            Taxa de Prontidão (Apto)
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
            {data.kpis.readinessRatePct}%
          </p>
          <p className="mt-1 text-[11px] text-[var(--color-text-secondary)] tabular-nums">
            {data.kpis.readyMembersCount} de {data.kpis.activeMembersCount} aptos
          </p>
        </div>

        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4">
          <p className="text-xs font-medium text-[var(--color-text-muted)]">Nota Média Global</p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-[var(--color-action-primary)] tabular-nums">
            {data.kpis.averageScorePct !== null ? `${data.kpis.averageScorePct}%` : '—'}
          </p>
          <p className="mt-1 text-[11px] text-[var(--color-text-secondary)]">
            Média das melhores avaliações
          </p>
        </div>

        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4">
          <p className="text-xs font-medium text-[var(--color-text-muted)]">
            Lacunas Críticas (&lt;50%)
          </p>
          <p className="mt-1.5 font-mono text-2xl font-bold text-red-600 dark:text-red-400 tabular-nums">
            {data.kpis.criticalGapsCount}
          </p>
          <p className="mt-1 text-[11px] text-[var(--color-text-secondary)] tabular-nums">
            Em {data.kpis.totalTopicsCount} tópicos monitorizados
          </p>
        </div>
      </section>

      {/* Competency Heatmap Matrix */}
      <section className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)]">
        <div className="flex flex-col gap-3 border-b border-[var(--color-border-default)] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">
              Matriz de Domínio por {labels.memberSingular} e Tópico
            </h3>
            <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
              Clique em qualquer célula para ver tentativas, erros e data da última avaliação.
            </p>
          </div>

          {/* Accessible Color + Label Legend */}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] text-[var(--color-text-secondary)]">
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className="h-3 w-3 rounded-sm border border-emerald-500/45 bg-emerald-500/25" />
              <span>&ge;80% Dominado</span>
            </span>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className="h-3 w-3 rounded-sm border border-amber-500/45 bg-amber-500/25" />
              <span>50–79% Atenção</span>
            </span>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className="h-3 w-3 rounded-sm border border-red-500/45 bg-red-500/25" />
              <span>&lt;50% Crítico</span>
            </span>
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
              <span className="h-3 w-3 rounded-sm border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)]" />
              <span>Não avaliado</span>
            </span>
          </div>
        </div>

        {/* Click-to-Inspect Cell Detail Bar */}
        {activeDetail && (
          <div
            role="status"
            className="flex flex-col gap-3 border-b border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/70 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                <Info className="h-3.5 w-3.5 shrink-0 text-[var(--color-action-primary)]" />
                <span className="font-semibold text-[var(--color-text-primary)]">
                  {activeDetail.row.memberName}
                </span>
                <span className="text-[var(--color-text-muted)]">·</span>
                <span className="font-medium text-[var(--color-text-primary)]">
                  {activeDetail.cell.topic}
                </span>
                {activeDetail.cell.missionTitle && (
                  <>
                    <span className="text-[var(--color-text-muted)]">·</span>
                    <span className="text-[var(--color-text-secondary)]">
                      {activeDetail.cell.missionTitle}
                    </span>
                  </>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-[var(--color-text-secondary)] tabular-nums">
                <span>
                  Domínio:{' '}
                  <strong className="text-[var(--color-text-primary)]">
                    {activeDetail.cell.scorePercent !== null
                      ? `${activeDetail.cell.scorePercent}%`
                      : 'Não avaliado'}
                  </strong>
                </span>
                <span>·</span>
                <span>
                  Tentativas:{' '}
                  <strong className="text-[var(--color-text-primary)]">
                    {activeDetail.cell.attempts}
                  </strong>
                </span>
                <span>·</span>
                <span>
                  Último acesso / avaliação:{' '}
                  <strong className="text-[var(--color-text-primary)]">
                    {formatReportDateTime(activeDetail.cell.lastEvaluatedAt)}
                  </strong>
                </span>
                <span>·</span>
                <span>
                  Erros em simulado: <strong>{activeDetail.cell.errorCount}</strong>
                </span>
                <span>·</span>
                <span>
                  Dúvidas Tutor Kudu: <strong>{activeDetail.cell.questionCount}</strong>
                </span>
              </div>
              <p className="text-[11px] text-[var(--color-text-muted)]">
                {getMasteryFullLabel(activeDetail.cell.status)}
              </p>
            </div>

            <button
              type="button"
              aria-label="Fechar detalhe da célula"
              onClick={() => setSelectedCell(null)}
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center self-end rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer sm:self-center"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Matrix Body or Empty State */}
        {data.rows.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <Users className="mx-auto h-7 w-7 text-[var(--color-text-muted)]" />
            <p className="mt-2 text-sm font-semibold text-[var(--color-text-primary)]">
              Sem {labels.memberPlural.toLowerCase()} activos neste escopo
            </p>
            <p className="mt-1 text-xs text-[var(--color-text-muted)]">
              Adicione membros activos na aba {labels.teamScreenTitle} ou ajuste os filtros acima.
            </p>
          </div>
        ) : data.topics.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <Grid3X3 className="mx-auto h-7 w-7 text-[var(--color-text-muted)]" />
            <p className="mt-2 text-sm font-semibold text-[var(--color-text-primary)]">
              Sem tópicos avaliados no período seleccionado
            </p>
            <p className="mt-1 text-xs text-[var(--color-text-muted)]">
              Experimente alargar o período para &ldquo;Últimos 90 dias&rdquo; ou &ldquo;Tudo&rdquo;, ou atribua
              uma nova missão ao {labels.unitSingular.toLowerCase()}.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto scroll-smooth">
            <table className="w-full min-w-[680px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/50">
                  <th className="sticky left-0 z-10 min-w-[210px] border-r border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-4 py-3 text-[11px] font-semibold text-[var(--color-text-secondary)]">
                    {labels.memberSingular}
                  </th>
                  {data.topics.map((col) => (
                    <th
                      key={col.id}
                      title={`${col.topic} (${col.departmentName})`}
                      className="min-w-[140px] max-w-[185px] px-2.5 py-3 text-center align-bottom"
                    >
                      <div className="line-clamp-2 text-[11px] font-semibold leading-snug text-[var(--color-text-primary)]">
                        {col.topic}
                      </div>
                      <div className="mt-1 font-mono text-[10px] font-normal text-[var(--color-text-muted)] tabular-nums">
                        {col.averageMasteryPct !== null ? `Média ${col.averageMasteryPct}%` : 'Sem dados'}
                      </div>
                    </th>
                  ))}
                  <th className="min-w-[115px] border-l border-[var(--color-border-default)] px-3 py-3 text-right text-[11px] font-semibold text-[var(--color-text-secondary)]">
                    Prontidão
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-[var(--color-border-default)]">
                {data.rows.map((row) => (
                  <tr
                    key={row.userId}
                    className="transition-colors hover:bg-[var(--color-bg-subtle)]/35"
                  >
                    {/* Sticky Member Column */}
                    <td className="sticky left-0 z-10 border-r border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-4 py-2.5">
                      <p
                        title={row.memberName}
                        className="truncate text-xs font-semibold text-[var(--color-text-primary)]"
                      >
                        {row.memberName}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-[var(--color-text-muted)]">
                        {row.departmentName}
                        {row.supervisorName ? ` · Sup.: ${row.supervisorName}` : ''}
                      </p>
                    </td>

                    {/* Topic Mastery Cells */}
                    {data.topics.map((col) => {
                      const cell = row.cells[col.id];
                      const isSelected =
                        activeDetail?.row.userId === row.userId &&
                        activeDetail?.cell.topicId === col.id;

                      if (!cell) {
                        return (
                          <td key={col.id} className="px-2 py-2 text-center">
                            <span className="font-mono text-xs text-[var(--color-text-muted)]">—</span>
                          </td>
                        );
                      }

                      const tooltipTitle = `${row.memberName} — ${cell.topic}: ${
                        cell.scorePercent !== null ? `${cell.scorePercent}%` : 'Não avaliado'
                      } | Tentativas: ${cell.attempts} | Última avaliação: ${formatReportDateTime(
                        cell.lastEvaluatedAt,
                      )}`;

                      return (
                        <td key={col.id} className="px-2 py-2 text-center">
                          <button
                            type="button"
                            title={tooltipTitle}
                            aria-label={tooltipTitle}
                            onClick={() =>
                              setSelectedCell(isSelected ? null : { row, cell })
                            }
                            className={`flex w-full min-h-[44px] flex-col items-center justify-center rounded-lg border px-2 py-1.5 transition-all cursor-pointer ${getMasteryCellClasses(
                              cell.status,
                              isSelected,
                            )}`}
                          >
                            <span className="font-mono text-xs font-bold leading-none tabular-nums">
                              {cell.scorePercent !== null ? `${cell.scorePercent}%` : '—'}
                            </span>
                            <span className="mt-1 text-[10px] font-medium leading-none opacity-85">
                              {getMasteryShortCue(cell.status)}
                            </span>
                          </button>
                        </td>
                      );
                    })}

                    {/* Overall Readiness Column */}
                    <td className="border-l border-[var(--color-border-default)] px-3 py-2.5 text-right">
                      <p
                        className={`text-xs font-semibold ${
                          row.readiness === 'apto'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : row.readiness === 'at_risk'
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-[var(--color-text-secondary)]'
                        }`}
                      >
                        {getReadinessLabel(row.readiness)}
                      </p>
                      <p className="mt-0.5 font-mono text-[10px] text-[var(--color-text-muted)] tabular-nums">
                        {row.overallBestScore !== null ? `${row.overallBestScore}%` : '—'} ·{' '}
                        {row.totalAttempts} tent.
                      </p>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Top 3 Critical Topics Summary */}
      <section className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border-default)] px-4 py-3.5">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <div>
              <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">
                Top 3 Tópicos Críticos para Reforço Imediato
              </h3>
              <p className="text-xs text-[var(--color-text-muted)]">
                Incluídos automaticamente no Relatório Executivo A4/PDF.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-2.5 text-[11px] font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5 shrink-0" />
            <span>Descarregar CSV ({data.exportRows.length} linhas)</span>
          </button>
        </div>

        {data.topCriticalTopics.length === 0 ? (
          <div className="px-4 py-6 text-center text-xs text-[var(--color-text-muted)]">
            Nenhum tópico crítico identificado nos filtros actuais.
          </div>
        ) : (
          <div className="divide-y divide-[var(--color-border-default)] sm:grid sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            {data.topCriticalTopics.map((topic, idx) => (
              <div key={`${topic.topic}-${idx}`} className="p-4">
                <div className="flex items-center justify-between text-[11px] text-[var(--color-text-muted)]">
                  <span className="font-mono font-semibold text-[var(--color-action-primary)]">
                    0{idx + 1}.
                  </span>
                  <span>{topic.departmentName}</span>
                </div>
                <p className="mt-1.5 text-xs font-semibold leading-snug text-[var(--color-text-primary)]">
                  {topic.topic}
                </p>
                <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11px] text-[var(--color-text-secondary)] tabular-nums">
                  <span>
                    Média:{' '}
                    <strong className="text-[var(--color-text-primary)]">
                      {topic.averageMasteryPct !== null ? `${topic.averageMasteryPct}%` : '—'}
                    </strong>
                  </span>
                  <span>·</span>
                  <span className="text-red-700 dark:text-red-400">{topic.errorCount} erros</span>
                  <span>·</span>
                  <span>{topic.affectedMembersCount} afectados</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Hidden Print-Only A4 Executive Report (activated cleanly on 1-click window.print) */}
      <div className="hidden print:block">
        <ExecutiveReportSheet data={data} printableId="kudula-institutional-executive-report" />
      </div>

      {/* Optional On-Screen A4 Executive Report Preview Modal */}
      <ExecutiveReportPreviewModal
        open={previewOpen}
        data={data}
        onClose={() => setPreviewOpen(false)}
        onPrint={handleExportPdf}
      />
    </div>
  );
}
