import React from 'react';
import { Printer, X } from 'lucide-react';
import {
  getMissionStatusLabel,
  getOrgVisualLabels,
  getRoleDisplayLabel,
} from '@/src/lib/institutional/orgLabels';
import {
  formatBinaryReadiness,
  formatReportDateTime,
  formatReportShortDate,
  getPeriodLabel,
} from '@/src/lib/institutional/reportExport';
import type { InstitutionalHeatmapResponse } from '@/src/types/contracts';

interface ExecutiveReportSheetProps {
  data: InstitutionalHeatmapResponse;
  printableId?: string;
}

/**
 * Pure A4 Executive Report sheet designed for crisp printing / Save as PDF (`@media print`)
 * and on-screen A4 preview. Uses explicit high-contrast print colors (ink on white paper).
 */
export function ExecutiveReportSheet({ data, printableId }: ExecutiveReportSheetProps) {
  const labels = getOrgVisualLabels(data.orgType);
  const generatedLabel = formatReportDateTime(data.generatedAt);
  const scopeUnitLabel = data.filters.departmentName
    ? `${labels.unitSingular}: ${data.filters.departmentName}`
    : `Todos os ${labels.unitPlural}`;
  const scopeMissionLabel = data.filters.missionTitle
    ? `Missão: ${data.filters.missionTitle}`
    : 'Todas as missões activas';

  return (
    <article
      id={printableId}
      className="mx-auto w-full max-w-[820px] rounded-xl border border-slate-200 bg-white p-6 text-[#0B1C30] sm:p-8 print:max-w-none print:rounded-none print:border-0 print:p-0"
    >
      {/* Organization & Platform Header */}
      <header className="flex flex-col gap-3 border-b-2 border-[#0B1C30] pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="font-mono text-[10px] font-semibold uppercase tracking-widest text-[#006591]">
            Kudula Learning Studio · Relatório Executivo de Competências
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#0B1C30]">
            {data.organizationName}
          </h1>
          <p className="mt-1 text-xs text-slate-600">
            {labels.orgTypeName} · {scopeUnitLabel} · {scopeMissionLabel}
          </p>
        </div>

        <div className="text-left text-xs text-slate-600 sm:text-right">
          <p className="font-semibold text-[#0B1C30]">Período: {getPeriodLabel(data.filters.period)}</p>
          <p className="mt-0.5 font-mono text-[11px] tabular-nums">Emitido em {generatedLabel}</p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Perfil emissor: {getRoleDisplayLabel(data.orgType, data.viewerRole)}
            {data.scopedToSupervisorTeam ? ` (${labels.teamScopeLabel})` : ''}
          </p>
        </div>
      </header>

      {/* Period KPIs */}
      <section className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3">
          <p className="text-[11px] font-medium text-slate-500">{labels.memberPlural} Activos</p>
          <p className="mt-1 font-mono text-xl font-bold text-[#0B1C30] tabular-nums">
            {data.kpis.activeMembersCount}
          </p>
          <p className="mt-0.5 text-[10px] text-slate-500 tabular-nums">
            {data.kpis.evaluatedMembersCount} avaliados no período
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3">
          <p className="text-[11px] font-medium text-slate-500">Taxa de Prontidão (Apto)</p>
          <p className="mt-1 font-mono text-xl font-bold text-emerald-700 tabular-nums">
            {data.kpis.readinessRatePct}%
          </p>
          <p className="mt-0.5 text-[10px] text-slate-500 tabular-nums">
            {data.kpis.readyMembersCount} de {data.kpis.activeMembersCount} aptos
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3">
          <p className="text-[11px] font-medium text-slate-500">Nota Média Global</p>
          <p className="mt-1 font-mono text-xl font-bold text-[#006591] tabular-nums">
            {data.kpis.averageScorePct !== null ? `${data.kpis.averageScorePct}%` : '—'}
          </p>
          <p className="mt-0.5 text-[10px] text-slate-500">Média das melhores notas</p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-3">
          <p className="text-[11px] font-medium text-slate-500">Lacunas Críticas (&lt;50%)</p>
          <p className="mt-1 font-mono text-xl font-bold text-red-700 tabular-nums">
            {data.kpis.criticalGapsCount}
          </p>
          <p className="mt-0.5 text-[10px] text-slate-500 tabular-nums">
            Em {data.kpis.totalTopicsCount} tópicos avaliados
          </p>
        </div>
      </section>

      {/* Top 3 Critical Topics */}
      <section className="mt-6">
        <div className="border-b border-slate-200 pb-2">
          <h2 className="text-sm font-bold text-[#0B1C30]">
            Top 3 Tópicos Críticos (Prioridade de Reforço)
          </h2>
          <p className="text-[11px] text-slate-500">
            Módulos com maior incidência de erros em simulados ou menor domínio médio no período.
          </p>
        </div>

        {data.topCriticalTopics.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">
            Nenhum tópico crítico registado para os filtros seleccionados.
          </p>
        ) : (
          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {data.topCriticalTopics.map((topic, idx) => (
              <div
                key={`${topic.topic}-${idx}`}
                className="rounded-lg border border-slate-200 bg-white p-3"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span className="font-mono font-semibold text-[#006591]">0{idx + 1}.</span>
                  <span>{topic.departmentName}</span>
                </div>
                <p className="mt-1.5 text-xs font-bold leading-snug text-[#0B1C30]">
                  {topic.topic}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-[11px] text-slate-600 tabular-nums">
                  <span>
                    Domínio:{' '}
                    <strong className="text-[#0B1C30]">
                      {topic.averageMasteryPct !== null ? `${topic.averageMasteryPct}%` : '—'}
                    </strong>
                  </span>
                  <span>·</span>
                  <span className="text-red-700">{topic.errorCount} erros</span>
                  <span>·</span>
                  <span>{topic.affectedMembersCount} afectados</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Member Readiness Summary Table */}
      <section className="mt-6">
        <div className="border-b border-slate-200 pb-2">
          <h2 className="text-sm font-bold text-[#0B1C30]">
            Resumo de Prontidão por {labels.memberSingular}
          </h2>
          <p className="text-[11px] text-slate-500">
            Consolidado individual de execução, nota máxima, tentativas e prontidão operacional.
          </p>
        </div>

        <div className="mt-3 overflow-x-auto">
          <table className="w-full border-collapse text-left text-[11px]">
            <thead>
              <tr className="border-b border-slate-300 bg-slate-50 text-[10px] font-semibold uppercase tracking-wide text-slate-600">
                <th className="px-2.5 py-2">Nome</th>
                <th className="px-2.5 py-2">{labels.unitSingular}</th>
                <th className="px-2.5 py-2">Supervisor</th>
                <th className="px-2.5 py-2">Missão</th>
                <th className="px-2.5 py-2">Estado</th>
                <th className="px-2.5 py-2 text-right">Melhor Nota</th>
                <th className="px-2.5 py-2 text-right">Tent.</th>
                <th className="px-2.5 py-2">Prontidão</th>
                <th className="px-2.5 py-2 text-right">Último Acesso</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {data.exportRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-2.5 py-5 text-center text-slate-500">
                    Sem registos para o período e filtros seleccionados.
                  </td>
                </tr>
              ) : (
                data.exportRows.map((row, idx) => {
                  const isReady = row.readiness === 'apto';
                  return (
                    <tr key={`${row.userId}-${row.missionTitle}-${idx}`}>
                      <td className="px-2.5 py-2 font-semibold text-[#0B1C30]">{row.memberName}</td>
                      <td className="px-2.5 py-2 text-slate-700">{row.departmentName}</td>
                      <td className="px-2.5 py-2 text-slate-600">{row.supervisorName}</td>
                      <td className="px-2.5 py-2 text-slate-700">{row.missionTitle}</td>
                      <td className="px-2.5 py-2 text-slate-700">
                        {getMissionStatusLabel(row.status)}
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono font-semibold text-[#0B1C30] tabular-nums">
                        {row.attempts > 0 ? `${row.bestScore}%` : '—'}
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono text-slate-700 tabular-nums">
                        {row.attempts}
                      </td>
                      <td className="px-2.5 py-2 font-semibold">
                        <span className={isReady ? 'text-emerald-700' : 'text-red-700'}>
                          {formatBinaryReadiness(row.readiness)}
                        </span>
                      </td>
                      <td className="px-2.5 py-2 text-right font-mono text-slate-600 tabular-nums">
                        {formatReportShortDate(row.lastAccessAt)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Formal Footer */}
      <footer className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-[10px] text-slate-500">
        <span>
          {data.organizationName} · Documento gerado via Kudula Learning Studio (Painel Institucional)
        </span>
        <span className="font-mono tabular-nums">
          Escala: Verde &ge;80% (Dominado) · Amarelo 50–79% (Atenção) · Vermelho &lt;50% (Crítico)
        </span>
      </footer>
    </article>
  );
}

interface ExecutiveReportPreviewModalProps {
  open: boolean;
  data: InstitutionalHeatmapResponse;
  onClose: () => void;
  onPrint: () => void;
}

export function ExecutiveReportPreviewModal({
  open,
  data,
  onClose,
  onPrint,
}: ExecutiveReportPreviewModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="executive-report-preview-title"
      className="fixed inset-0 z-50 flex flex-col bg-slate-950/70 backdrop-blur-[1px] print:static print:bg-white"
      onClick={onClose}
    >
      {/* Modal Action Header (hidden on print) */}
      <div
        className="kudula-no-print flex items-center justify-between gap-3 border-b border-[var(--color-border-default)] bg-[var(--color-bg-elevated)] px-4 py-3 sm:px-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0">
          <h2
            id="executive-report-preview-title"
            className="truncate text-sm font-semibold text-[var(--color-text-primary)]"
          >
            Pré-visualização A4 — Relatório Executivo ({data.organizationName})
          </h2>
          <p className="text-[11px] text-[var(--color-text-muted)]">
            Formato optimizado para impressão A4 ou gravação directa em PDF sem menus laterais.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onPrint}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--color-action-primary)] px-3.5 text-xs font-semibold text-[var(--color-action-text)] hover:opacity-95 cursor-pointer whitespace-nowrap"
          >
            <Printer className="h-3.5 w-3.5 shrink-0" />
            <span>Imprimir / Guardar PDF</span>
          </button>
          <button
            type="button"
            aria-label="Fechar pré-visualização"
            onClick={onClose}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Scrollable A4 Paper Preview Area */}
      <div
        className="flex-1 overflow-y-auto p-4 sm:p-8 print:overflow-visible print:p-0"
        onClick={(e) => e.stopPropagation()}
      >
        <ExecutiveReportSheet data={data} />
      </div>
    </div>
  );
}
