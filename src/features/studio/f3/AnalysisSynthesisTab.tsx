import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Download,
  Edit3,
  GitCompare,
  Lightbulb,
  Network,
  Plus,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/src/components/ui/Button';
import type {
  EpistemicStatus,
  LibraryDocument,
  StudioAnalysisSynthesis,
  StudioCitation,
} from '@/src/types/contracts';
import {
  CitationChips,
  EpistemicBadge,
  EpistemicLegendBar,
  ValidationStatusBanner,
} from './EpistemicBadge';

interface AnalysisSynthesisTabProps {
  analysis?: StudioAnalysisSynthesis;
  linkedDocuments: LibraryDocument[];
  allCitations: StudioCitation[];
  isGenerating: boolean;
  isSaving: boolean;
  onGenerate: (focusPrompt?: string) => void;
  onSave: (updated: StudioAnalysisSynthesis) => void;
  onOpenCitation: (citation: StudioCitation) => void;
  onSyncToComparison: () => void;
  onOpenOntology: () => void;
  onOpenExport: () => void;
  onOpenAddSources: () => void;
}

const TENSION_LABELS: Record<'low' | 'medium' | 'high', { label: string; cls: string }> = {
  low: {
    label: 'BAIXO',
    cls: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
  },
  medium: {
    label: 'MÉDIO',
    cls: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
  },
  high: {
    label: 'ELEVADO',
    cls: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800',
  },
};

/**
 * SCR-33 — Analysis — Síntese
 * Structured analytical synthesis grounded in active Smart Library sources,
 * with explicit epistemic classification, editable sections, convergence/rupture matrix,
 * practical Angola/CPLP implications, and direct sync to Comparison Matrix & Export.
 */
export function AnalysisSynthesisTab({
  analysis,
  linkedDocuments,
  allCitations,
  isGenerating,
  isSaving,
  onGenerate,
  onSave,
  onOpenCitation,
  onSyncToComparison,
  onOpenOntology,
  onOpenExport,
  onOpenAddSources,
}: AnalysisSynthesisTabProps) {
  const [draft, setDraft] = useState<StudioAnalysisSynthesis | null>(analysis ?? null);
  const [dirty, setDirty] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [focusPrompt, setFocusPrompt] = useState('');

  useEffect(() => {
    setDraft(analysis ?? null);
    setDirty(false);
    setEditingId(null);
  }, [analysis]);

  const handleUpdateSection = (
    sectionId: string,
    patch: Partial<StudioAnalysisSynthesis['sections'][number]>,
  ) => {
    if (!draft) return;
    setDraft({
      ...draft,
      validationStatus: 'user_edited',
      sections: draft.sections.map((s) => (s.id === sectionId ? { ...s, ...patch } : s)),
    });
    setDirty(true);
  };

  const handleSaveDraft = (markValidated = false) => {
    if (!draft) return;
    const next: StudioAnalysisSynthesis = {
      ...draft,
      validationStatus: markValidated ? 'user_validated' : 'user_edited',
    };
    onSave(next);
    setDirty(false);
    setEditingId(null);
  };

  if (linkedDocuments.length === 0) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="max-w-md rounded-2xl border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] p-6 text-center">
          <Sparkles className="mx-auto h-8 w-8 text-[var(--color-action-primary)]" />
          <h3 className="mt-3 text-base font-bold text-[var(--color-text-primary)]">
            Vincule fontes para gerar a Síntese Analítica
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-text-secondary)]">
            Adicione um ou mais documentos PDF/TXT da sua Smart Library para decompor conceitos,
            identificar convergências e pontos de ruptura com citações auditáveis.
          </p>
          <Button
            size="sm"
            className="mt-4"
            leftIcon={<Plus className="h-3.5 w-3.5" />}
            onClick={onOpenAddSources}
          >
            Adicionar Fontes da Smart Library
          </Button>
        </div>
      </div>
    );
  }

  if (!draft) {
    return (
      <div className="h-full overflow-y-auto p-5 sm:p-6">
        <div className="mx-auto max-w-3xl rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 shadow-2xs">
          <span className="inline-flex items-center gap-1.5 rounded-md bg-[var(--color-action-primary)]/10 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-action-primary)]">
            SCR-33 · Relatório Analítico Consolidado
          </span>
          <h2 className="mt-3 text-xl font-bold text-[var(--color-text-primary)]">
            Síntese Analítica & Triangulação Conceptual
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--color-text-secondary)]">
            A Kudula analisa as <strong>{linkedDocuments.length} fonte(s)</strong> ligadas a este
            workspace, gera decomposição conceptual, tabela de convergências e rupturas e classifica
            explicitamente o que vem directamente das fontes vs. interpretação ou inferência.
          </p>

          <div className="mt-4">
            <label
              htmlFor="analysis-focus-prompt"
              className="block text-xs font-semibold text-[var(--color-text-primary)]"
            >
              Foco analítico opcional
            </label>
            <input
              id="analysis-focus-prompt"
              type="text"
              value={focusPrompt}
              onChange={(e) => setFocusPrompt(e.target.value)}
              placeholder="Ex.: Comparar fundamentos teóricos e implicações práticas para o ensino em Angola..."
              className="mt-1.5 w-full rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3.5 py-2.5 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
            />
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            <Button
              variant="primary"
              loading={isGenerating}
              leftIcon={<Sparkles className="h-4 w-4" />}
              onClick={() => onGenerate(focusPrompt.trim() || undefined)}
            >
              {isGenerating ? 'A sintetizar fontes...' : 'Gerar Síntese Analítica'}
            </Button>
            <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
              Fontes: {linkedDocuments.map((d) => d.title).join(', ').slice(0, 80)}
            </span>
          </div>
        </div>
      </div>
    );
  }

  const convergenceCount = draft.convergenceRows.filter((r) => r.tensionLevel === 'low').length;
  const ruptureCount = draft.convergenceRows.filter((r) => r.tensionLevel === 'high').length;
  const uniqueCitationIds = new Set<string>();
  draft.sections.forEach((s) => s.citationIds.forEach((id) => uniqueCitationIds.add(id)));
  draft.convergenceRows.forEach((r) => r.citationIds.forEach((id) => uniqueCitationIds.add(id)));

  return (
    <div className="h-full overflow-y-auto px-4 py-5 sm:px-6 space-y-5">
      <div className="mx-auto max-w-4xl space-y-5">
        {/* Validation & Human-in-the-Loop Control Banner */}
        <ValidationStatusBanner
          status={draft.validationStatus}
          dirty={dirty}
          saving={isSaving}
          artifactLabel="Relatório de Síntese"
          onSave={() => handleSaveDraft(false)}
          onMarkValidated={() => handleSaveDraft(true)}
        />

        {/* Header Block (Faithful to SCR-33) */}
        <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-[var(--color-action-primary)] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white">
                  RELATÓRIO ANALÍTICO CONSOLIDADO
                </span>
                <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                  Modelo: {draft.modelUsed}
                </span>
              </div>
              <h2 className="mt-2.5 text-xl sm:text-2xl font-bold tracking-tight text-[var(--color-text-primary)]">
                {draft.title}
              </h2>
              <p className="mt-1 text-sm text-[var(--color-text-secondary)]">{draft.subtitle}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<GitCompare className="h-3.5 w-3.5" />}
                onClick={onSyncToComparison}
              >
                Sincronizar Matriz
              </Button>
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<Network className="h-3.5 w-3.5" />}
                onClick={onOpenOntology}
              >
                Ver Ontologia
              </Button>
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<Download className="h-3.5 w-3.5" />}
                onClick={onOpenExport}
              >
                Exportar
              </Button>
              <Button
                size="sm"
                variant="ghost"
                loading={isGenerating}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                onClick={() => onGenerate(focusPrompt.trim() || undefined)}
              >
                Regenerar
              </Button>
            </div>
          </div>

          {/* Executive Summary (Editable) */}
          <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4">
            <p className="text-sm leading-relaxed text-[var(--color-text-primary)]">
              {draft.executiveSummary}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-4 border-t border-[var(--color-border-default)] pt-2.5 font-mono text-[11px] tabular-nums text-[var(--color-text-secondary)]">
              <span>Fontes analisadas: {linkedDocuments.length}</span>
              <span>Convergências: {convergenceCount}</span>
              <span>Pontos de tensão elevada: {ruptureCount}</span>
              <span>Citações mapeadas: {uniqueCitationIds.size}</span>
            </div>
          </div>

          <EpistemicLegendBar />
        </section>

        {/* Section A: Decomposição Conceptual & Síntese Crítica */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[var(--color-bg-navy)] font-mono text-xs font-bold text-white">
                A
              </span>
              <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
                Decomposição Conceptual & Síntese Crítica
              </h3>
            </div>
            <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
              {draft.sections.length} eixos mapeados
            </span>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {draft.sections.map((sec, idx) => {
              const isEditing = editingId === sec.id;
              return (
                <article
                  key={sec.id}
                  className="flex flex-col justify-between rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 space-y-3"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <span className="rounded-md bg-[var(--color-bg-subtle)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--color-action-primary)]">
                        {sec.axisLabel}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <EpistemicBadge status={sec.epistemicStatus} compact />
                        <button
                          type="button"
                          onClick={() => setEditingId(isEditing ? null : sec.id)}
                          title="Editar esta secção"
                          className="rounded-md p-1 text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {isEditing ? (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={sec.title}
                          onChange={(e) => handleUpdateSection(sec.id, { title: e.target.value })}
                          className="w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-2.5 py-1.5 text-sm font-bold text-[var(--color-text-primary)]"
                        />
                        <textarea
                          rows={4}
                          value={sec.body}
                          onChange={(e) => handleUpdateSection(sec.id, { body: e.target.value })}
                          className="w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-2.5 py-1.5 text-xs leading-relaxed text-[var(--color-text-primary)]"
                        />
                        <div className="flex items-center justify-between gap-2">
                          <select
                            value={sec.epistemicStatus}
                            onChange={(e) =>
                              handleUpdateSection(sec.id, {
                                epistemicStatus: e.target.value as EpistemicStatus,
                              })
                            }
                            className="rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-2 py-1 text-xs text-[var(--color-text-primary)]"
                          >
                            <option value="direct_source">Fonte Directa</option>
                            <option value="ai_interpretation">Interpretação IA</option>
                            <option value="inference">Inferência</option>
                            <option value="unconfirmed">Não Confirmado</option>
                          </select>
                          <Button size="sm" variant="primary" onClick={() => setEditingId(null)}>
                            Concluir edição
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <h4 className="text-sm font-bold text-[var(--color-text-primary)]">
                          {idx + 1}. {sec.title}
                        </h4>
                        <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                          {sec.body}
                        </p>
                      </>
                    )}

                    {sec.calloutText && (
                      <div
                        className={`rounded-xl border p-3 text-xs ${
                          sec.calloutType === 'alert'
                            ? 'border-amber-200 bg-amber-50/70 text-amber-950 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200'
                            : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] text-[var(--color-text-primary)]'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider">
                          {sec.calloutType === 'alert' ? (
                            <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                          ) : (
                            <Lightbulb className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
                          )}
                          <span>{sec.calloutTitle}</span>
                        </div>
                        <p className="mt-1 leading-relaxed opacity-90">{sec.calloutText}</p>
                      </div>
                    )}
                  </div>

                  <div className="pt-2 border-t border-[var(--color-border-default)]">
                    <CitationChips
                      citationIds={sec.citationIds}
                      allCitations={allCitations}
                      onOpenCitation={onOpenCitation}
                    />
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Section B: Matriz de Convergências e Pontos de Ruptura */}
        {draft.convergenceRows.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[var(--color-bg-navy)] font-mono text-xs font-bold text-white">
                  B
                </span>
                <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
                  Matriz de Convergências e Pontos de Ruptura
                </h3>
              </div>
              <button
                type="button"
                onClick={onSyncToComparison}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-action-primary)] hover:underline cursor-pointer"
              >
                <span>Expandir na Matriz Comparativa</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)]">
              <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] font-mono text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
                    <th className="px-4 py-3">Dimensão</th>
                    <th className="px-4 py-3">{draft.perspectiveALabel}</th>
                    <th className="px-4 py-3">{draft.perspectiveBLabel}</th>
                    <th className="px-4 py-3">Síntese Integradora</th>
                    <th className="px-4 py-3 text-right">Tensão</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border-default)]">
                  {draft.convergenceRows.map((row) => {
                    const tMeta = TENSION_LABELS[row.tensionLevel];
                    return (
                      <tr
                        key={row.id}
                        className="align-top hover:bg-[var(--color-bg-subtle)]/40 transition-colors"
                      >
                        <td className="px-4 py-3.5 font-semibold text-[var(--color-text-primary)] space-y-1.5">
                          <p>{row.dimension}</p>
                          <EpistemicBadge status={row.epistemicStatus} compact />
                        </td>
                        <td className="px-4 py-3.5 leading-relaxed text-[var(--color-text-secondary)]">
                          {row.perspectiveA}
                        </td>
                        <td className="px-4 py-3.5 leading-relaxed text-[var(--color-text-secondary)]">
                          {row.perspectiveB}
                        </td>
                        <td className="px-4 py-3.5 space-y-2 leading-relaxed text-[var(--color-text-primary)]">
                          <p>{row.synthesis}</p>
                          <CitationChips
                            citationIds={row.citationIds}
                            allCitations={allCitations}
                            onOpenCitation={onOpenCitation}
                          />
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <span
                            className={`inline-block rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold ${tMeta.cls}`}
                          >
                            {tMeta.label}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Section C: Implicações Práticas (Angola & Contexto Actual) */}
        {draft.implications.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[var(--color-bg-navy)] font-mono text-xs font-bold text-white">
                C
              </span>
              <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
                Implicações Práticas & Aplicação Pedagógica
              </h3>
            </div>

            <div className="grid gap-3 md:grid-cols-3">
              {draft.implications.map((imp, idx) => (
                <div
                  key={imp.id}
                  className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-action-primary)]">
                      {idx + 1}. {imp.title}
                    </span>
                  </div>
                  <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                    {imp.description}
                  </p>
                  <EpistemicBadge status={imp.epistemicStatus} compact />
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
