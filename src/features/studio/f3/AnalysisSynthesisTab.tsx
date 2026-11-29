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
import { pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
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

const TENSION_CLASSES: Record<'low' | 'medium' | 'high', string> = {
  low: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
  medium:
    'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
  high: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800',
};

/**
 * SCR-33 — Analysis — Síntese
 * Structured analytical synthesis grounded in active Smart Library sources,
 * with explicit epistemic classification, editable sections, convergence/rupture matrix,
 * practical implications, and direct sync to Comparison Matrix & Export.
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
  const { locale } = useApp();
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  const tensionLabels: Record<'low' | 'medium' | 'high', string> = {
    low: L({ pt: 'BAIXO', en: 'LOW', fr: 'FAIBLE' }),
    medium: L({ pt: 'MÉDIO', en: 'MEDIUM', fr: 'MOYEN' }),
    high: L({ pt: 'ELEVADO', en: 'HIGH', fr: 'ÉLEVÉ' }),
  };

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
            {L({
              pt: 'Vincule fontes para gerar a Síntese Analítica',
              en: 'Link sources to generate Analytical Synthesis',
              fr: 'Associez des sources pour générer la synthèse analytique',
            })}
          </h3>
          <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-text-secondary)]">
            {L({
              pt: 'Adicione um ou mais documentos PDF/TXT da sua Smart Library para decompor conceitos, identificar convergências e pontos de ruptura com citações auditáveis.',
              en: 'Add one or more PDF/TXT documents from Smart Library to break down concepts, identify convergences and tension points with auditable citations.',
              fr: 'Ajoutez un ou plusieurs documents PDF/TXT de votre Smart Library pour décomposer les concepts, identifier les convergences et points de rupture avec citations vérifiables.',
            })}
          </p>
          <Button
            size="sm"
            className="mt-4"
            leftIcon={<Plus className="h-3.5 w-3.5" />}
            onClick={onOpenAddSources}
          >
            {L({
              pt: 'Adicionar Fontes da Smart Library',
              en: 'Add Sources from Smart Library',
              fr: 'Ajouter des sources de la Smart Library',
            })}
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
            {L({
              pt: 'SCR-33 · Relatório Analítico Consolidado',
              en: 'SCR-33 · Consolidated Analytical Report',
              fr: 'SCR-33 · Rapport analytique consolidé',
            })}
          </span>
          <h2 className="mt-3 text-xl font-bold text-[var(--color-text-primary)]">
            {L({
              pt: 'Síntese Analítica & Triangulação Conceptual',
              en: 'Analytical Synthesis & Conceptual Triangulation',
              fr: 'Synthèse analytique et triangulation conceptuelle',
            })}
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[var(--color-text-secondary)]">
            {L({
              pt: `A Kudula analisa as ${linkedDocuments.length} fonte(s) ligadas a este workspace, gera decomposição conceptual, tabela de convergências e rupturas e classifica explicitamente o que vem directamente das fontes vs. interpretação ou inferência.`,
              en: `Kudula analyzes the ${linkedDocuments.length} linked source(s) in this workspace, produces conceptual breakdown and a convergence/rupture matrix, and explicitly labels direct source evidence vs. interpretation or inference.`,
              fr: `Kudula analyse les ${linkedDocuments.length} source(s) liées à cet espace, génère une décomposition conceptuelle et un tableau de convergences/ruptures en distinguant source directe, interprétation et inférence.`,
            })}
          </p>

          <div className="mt-4">
            <label
              htmlFor="analysis-focus-prompt"
              className="block text-xs font-semibold text-[var(--color-text-primary)]"
            >
              {L({
                pt: 'Foco analítico opcional',
                en: 'Optional analytical focus',
                fr: 'Axe analytique facultatif',
              })}
            </label>
            <input
              id="analysis-focus-prompt"
              type="text"
              value={focusPrompt}
              onChange={(e) => setFocusPrompt(e.target.value)}
              placeholder={L({
                pt: 'Ex.: Comparar fundamentos teóricos e implicações práticas...',
                en: 'E.g.: Compare theoretical foundations and practical implications...',
                fr: 'Ex. : Comparer les fondements théoriques et les implications pratiques...',
              })}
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
              {isGenerating
                ? L({
                    pt: 'A sintetizar fontes...',
                    en: 'Synthesizing sources...',
                    fr: 'Synthèse des sources...',
                  })
                : L({
                    pt: 'Gerar Síntese Analítica',
                    en: 'Generate Analytical Synthesis',
                    fr: 'Générer la synthèse analytique',
                  })}
            </Button>
            <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
              {L({ pt: 'Fontes:', en: 'Sources:', fr: 'Sources :' })}{' '}
              {linkedDocuments.map((d) => d.title).join(', ').slice(0, 80)}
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
        <ValidationStatusBanner
          status={draft.validationStatus}
          dirty={dirty}
          saving={isSaving}
          artifactLabel={L({
            pt: 'Relatório de Síntese',
            en: 'Synthesis Report',
            fr: 'Rapport de synthèse',
          })}
          onSave={() => handleSaveDraft(false)}
          onMarkValidated={() => handleSaveDraft(true)}
        />

        {/* Header Block */}
        <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-[var(--color-action-primary)] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white">
                  {L({
                    pt: 'RELATÓRIO ANALÍTICO CONSOLIDADO',
                    en: 'CONSOLIDATED ANALYTICAL REPORT',
                    fr: 'RAPPORT ANALYTIQUE CONSOLIDÉ',
                  })}
                </span>
                <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                  {L({ pt: 'Modelo:', en: 'Model:', fr: 'Modèle :' })} {draft.modelUsed}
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
                {L({ pt: 'Sincronizar Matriz', en: 'Sync Matrix', fr: 'Synchroniser la matrice' })}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<Network className="h-3.5 w-3.5" />}
                onClick={onOpenOntology}
              >
                {L({ pt: 'Ver Ontologia', en: 'View Ontology', fr: "Voir l'ontologie" })}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<Download className="h-3.5 w-3.5" />}
                onClick={onOpenExport}
              >
                {L({ pt: 'Exportar', en: 'Export', fr: 'Exporter' })}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                loading={isGenerating}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                onClick={() => onGenerate(focusPrompt.trim() || undefined)}
              >
                {L({ pt: 'Regenerar', en: 'Regenerate', fr: 'Régénérer' })}
              </Button>
            </div>
          </div>

          {/* Executive Summary */}
          <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4">
            <p className="text-sm leading-relaxed text-[var(--color-text-primary)]">
              {draft.executiveSummary}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-4 border-t border-[var(--color-border-default)] pt-2.5 font-mono text-[11px] tabular-nums text-[var(--color-text-secondary)]">
              <span>
                {L({ pt: 'Fontes analisadas:', en: 'Sources analyzed:', fr: 'Sources analysées :' })}{' '}
                {linkedDocuments.length}
              </span>
              <span>
                {L({ pt: 'Convergências:', en: 'Convergences:', fr: 'Convergences :' })}{' '}
                {convergenceCount}
              </span>
              <span>
                {L({
                  pt: 'Pontos de tensão elevada:',
                  en: 'High-tension points:',
                  fr: 'Points de forte tension :',
                })}{' '}
                {ruptureCount}
              </span>
              <span>
                {L({ pt: 'Citações mapeadas:', en: 'Mapped citations:', fr: 'Citations mappées :' })}{' '}
                {uniqueCitationIds.size}
              </span>
            </div>
          </div>

          <EpistemicLegendBar />
        </section>

        {/* Section A: Conceptual Breakdown & Critical Synthesis */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[var(--color-bg-navy)] font-mono text-xs font-bold text-white">
                A
              </span>
              <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
                {L({
                  pt: 'Decomposição Conceptual & Síntese Crítica',
                  en: 'Conceptual Breakdown & Critical Synthesis',
                  fr: 'Décomposition conceptuelle et synthèse critique',
                })}
              </h3>
            </div>
            <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
              {L({
                pt: `${draft.sections.length} eixos mapeados`,
                en: `${draft.sections.length} axes mapped`,
                fr: `${draft.sections.length} axes cartographiés`,
              })}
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
                          title={L({
                            pt: 'Editar esta secção',
                            en: 'Edit this section',
                            fr: 'Modifier cette section',
                          })}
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
                            <option value="direct_source">
                              {L({ pt: 'Fonte Directa', en: 'Direct Source', fr: 'Source directe' })}
                            </option>
                            <option value="ai_interpretation">
                              {L({
                                pt: 'Interpretação IA',
                                en: 'AI Interpretation',
                                fr: 'Interprétation IA',
                              })}
                            </option>
                            <option value="inference">
                              {L({ pt: 'Inferência', en: 'Inference', fr: 'Inférence' })}
                            </option>
                            <option value="unconfirmed">
                              {L({ pt: 'Não Confirmado', en: 'Unconfirmed', fr: 'Non confirmé' })}
                            </option>
                          </select>
                          <Button size="sm" variant="primary" onClick={() => setEditingId(null)}>
                            {L({ pt: 'Concluir edição', en: 'Done editing', fr: 'Terminer' })}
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

        {/* Section B: Convergence & Rupture Matrix */}
        {draft.convergenceRows.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[var(--color-bg-navy)] font-mono text-xs font-bold text-white">
                  B
                </span>
                <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
                  {L({
                    pt: 'Matriz de Convergências e Pontos de Ruptura',
                    en: 'Convergence & Rupture Matrix',
                    fr: 'Matrice de convergences et points de rupture',
                  })}
                </h3>
              </div>
              <button
                type="button"
                onClick={onSyncToComparison}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-action-primary)] hover:underline cursor-pointer"
              >
                <span>
                  {L({
                    pt: 'Expandir na Matriz Comparativa',
                    en: 'Expand in Comparison Matrix',
                    fr: 'Ouvrir dans la matrice comparative',
                  })}
                </span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)]">
              <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] font-mono text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
                    <th className="px-4 py-3">
                      {L({ pt: 'Dimensão', en: 'Dimension', fr: 'Dimension' })}
                    </th>
                    <th className="px-4 py-3">{draft.perspectiveALabel}</th>
                    <th className="px-4 py-3">{draft.perspectiveBLabel}</th>
                    <th className="px-4 py-3">
                      {L({
                        pt: 'Síntese Integradora',
                        en: 'Integrative Synthesis',
                        fr: 'Synthèse intégratrice',
                      })}
                    </th>
                    <th className="px-4 py-3 text-right">
                      {L({ pt: 'Tensão', en: 'Tension', fr: 'Tension' })}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border-default)]">
                  {draft.convergenceRows.map((row) => (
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
                          className={`inline-block rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold ${TENSION_CLASSES[row.tensionLevel]}`}
                        >
                          {tensionLabels[row.tensionLevel]}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* Section C: Practical Implications */}
        {draft.implications.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[var(--color-bg-navy)] font-mono text-xs font-bold text-white">
                C
              </span>
              <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
                {L({
                  pt: 'Implicações Práticas & Aplicação Pedagógica',
                  en: 'Practical Implications & Pedagogical Application',
                  fr: 'Implications pratiques et application pédagogique',
                })}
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
