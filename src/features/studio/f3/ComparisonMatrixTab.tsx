import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Edit3,
  GitCompare,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Button } from '@/src/components/ui/Button';
import { pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
import type {
  ComparisonMatrixRow,
  EpistemicStatus,
  LibraryDocument,
  StudioCitation,
  StudioComparisonMatrix,
} from '@/src/types/contracts';
import {
  CitationChips,
  EpistemicBadge,
  EpistemicLegendBar,
  ValidationStatusBanner,
} from './EpistemicBadge';

interface ComparisonMatrixTabProps {
  matrix?: StudioComparisonMatrix;
  hasAnalysis: boolean;
  linkedDocuments: LibraryDocument[];
  allCitations: StudioCitation[];
  isGenerating: boolean;
  isSaving: boolean;
  onGenerate: (options?: { syncFromAnalysis?: boolean }) => void;
  onSave: (updated: StudioComparisonMatrix) => void;
  onOpenCitation: (citation: StudioCitation) => void;
  onOpenExport: () => void;
  onOpenAddSources: () => void;
}

/**
 * SCR-73 — Comparison — Matriz Comparativa
 * Multidimensional comparison table across 2+ documents (or primary concepts),
 * with alignment filters (Convergências / Tensões), Analysis sync, inline cell editing,
 * custom row creation, verifiable clickable citations, and persistent human validation.
 */
export function ComparisonMatrixTab({
  matrix,
  hasAnalysis,
  linkedDocuments,
  allCitations,
  isGenerating,
  isSaving,
  onGenerate,
  onSave,
  onOpenCitation,
  onOpenExport,
  onOpenAddSources,
}: ComparisonMatrixTabProps) {
  const { locale } = useApp();
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  const [draft, setDraft] = useState<StudioComparisonMatrix | null>(matrix ?? null);
  const [dirty, setDirty] = useState(false);
  const [filterMode, setFilterMode] = useState<'all' | 'tension' | 'convergence'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [newDimension, setNewDimension] = useState('');

  useEffect(() => {
    setDraft(matrix ?? null);
    setDirty(false);
    setEditingRowId(null);
  }, [matrix]);

  if (linkedDocuments.length === 0) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="max-w-md rounded-2xl border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] p-6 text-center">
          <GitCompare className="mx-auto h-8 w-8 text-[var(--color-action-primary)]" />
          <h3 className="mt-3 text-base font-bold text-[var(--color-text-primary)]">
            {L({
              pt: 'Vincule fontes para gerar a Matriz Comparativa',
              en: 'Link sources to generate the Comparison Matrix',
              fr: 'Liez des sources pour générer la Matrice Comparative',
            })}
          </h3>
          <p className="mt-1.5 text-xs text-[var(--color-text-secondary)]">
            {L({
              pt: 'Compare argumentos, metodologias e conceitos entre 2 ou mais documentos (ou eixos de um mesmo documento) com citações rastreáveis.',
              en: 'Compare arguments, methodologies, and concepts across 2 or more documents (or axes within a single document) with traceable citations.',
              fr: 'Comparez des arguments, méthodologies et concepts entre 2 documents ou plus (ou axes d’un même document) avec des citations traçables.',
            })}
          </p>
          <Button
            size="sm"
            className="mt-4"
            leftIcon={<Plus className="h-3.5 w-3.5" />}
            onClick={onOpenAddSources}
          >
            {L({ pt: 'Adicionar Fontes', en: 'Add Sources', fr: 'Ajouter des sources' })}
          </Button>
        </div>
      </div>
    );
  }

  if (!draft) {
    return (
      <div className="h-full overflow-y-auto p-5 sm:p-6">
        <div className="mx-auto max-w-2xl rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-4">
          <span className="inline-flex items-center gap-1.5 rounded-md bg-[var(--color-action-primary)]/10 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-action-primary)]">
            {L({
              pt: 'SCR-73 · Matriz Comparativa Multidimensional',
              en: 'SCR-73 · Multidimensional Comparison Matrix',
              fr: 'SCR-73 · Matrice Comparative Multidimensionnelle',
            })}
          </span>
          <h2 className="text-xl font-bold text-[var(--color-text-primary)]">
            {L({
              pt: 'Comparar Documentos e Conceitos Lado a Lado',
              en: 'Compare Documents and Concepts Side by Side',
              fr: 'Comparer des documents et concepts côte à côte',
            })}
          </h2>
          <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
            {linkedDocuments.length >= 2
              ? L({
                  pt: `Cruza os ${linkedDocuments.length} documentos ligados por dimensões epistémicas, destacando convergências, tensões e citações verificáveis.`,
                  en: `Cross-compares the ${linkedDocuments.length} linked documents across epistemic dimensions, highlighting convergences, tensions, and verifiable citations.`,
                  fr: `Croise les ${linkedDocuments.length} documents liés selon des dimensions épistémiques, en mettant en évidence convergences, tensions et citations vérifiables.`,
                })
              : L({
                  pt: `Com 1 documento ligado ("${linkedDocuments[0].title}"), a Kudula compara os principais conceitos e abordagens internas do documento lado a lado.`,
                  en: `With 1 linked document ("${linkedDocuments[0].title}"), Kudula compares the document's core concepts and internal approaches side by side.`,
                  fr: `Avec 1 document lié (« ${linkedDocuments[0].title} »), Kudula compare côte à côte les principaux concepts et approches internes du document.`,
                })}
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="primary"
              loading={isGenerating}
              leftIcon={<Sparkles className="h-4 w-4" />}
              onClick={() => onGenerate({ syncFromAnalysis: hasAnalysis })}
            >
              {isGenerating
                ? L({
                    pt: 'A construir matriz comparativa...',
                    en: 'Building comparison matrix...',
                    fr: 'Construction de la matrice comparative...',
                  })
                : L({
                    pt: 'Gerar Matriz Comparativa',
                    en: 'Generate Comparison Matrix',
                    fr: 'Générer la matrice comparative',
                  })}
            </Button>
            {linkedDocuments.length < 2 && (
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={onOpenAddSources}
              >
                {L({
                  pt: 'Ligar 2.ª fonte para comparar documentos',
                  en: 'Link a 2nd source to compare documents',
                  fr: 'Lier une 2e source pour comparer des documents',
                })}
              </Button>
            )}
          </div>
        </div>
      </div>
    );
  }

  const convergenceCount = draft.rows.filter((r) => r.alignment === 'convergence').length;
  const tensionCount = draft.rows.filter((r) => r.alignment === 'tension').length;

  const visibleRows = draft.rows.filter((row) => {
    if (filterMode !== 'all' && row.alignment !== filterMode) return false;
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    if (row.dimension.toLowerCase().includes(q)) return true;
    return Object.values(row.cells).some((c) => c.text.toLowerCase().includes(q));
  });

  const updateCell = (
    rowId: string,
    colId: string,
    patch: { text?: string; epistemicStatus?: EpistemicStatus },
  ) => {
    setDraft({
      ...draft,
      validationStatus: 'user_edited',
      rows: draft.rows.map((r) =>
        r.id === rowId
          ? {
              ...r,
              cells: {
                ...r.cells,
                [colId]: {
                  ...(r.cells[colId] ?? {
                    text: '',
                    epistemicStatus: 'unconfirmed',
                    citationIds: [],
                  }),
                  ...patch,
                },
              },
            }
          : r,
      ),
    });
    setDirty(true);
  };

  const handleAddRow = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDimension.trim()) return;
    const cells: ComparisonMatrixRow['cells'] = {};
    for (const col of draft.columns) {
      cells[col.id] = {
        text: L({
          pt: 'Preencha ou edite a análise desta dimensão...',
          en: 'Fill in or edit the analysis for this dimension...',
          fr: 'Complétez ou modifiez l’analyse de cette dimension...',
        }),
        epistemicStatus: 'unconfirmed',
        citationIds: [],
      };
    }
    const newRow: ComparisonMatrixRow = {
      id: `mrow_usr_${Date.now().toString(36)}`,
      index: draft.rows.length + 1,
      dimension: newDimension.trim(),
      dimensionSubtitle: L({ pt: 'Critério manual', en: 'Manual criterion', fr: 'Critère manuel' }),
      cells,
      alignment: 'neutral',
      validatedByUser: false,
    };
    setDraft({
      ...draft,
      validationStatus: 'user_edited',
      rows: [...draft.rows, newRow],
    });
    setEditingRowId(newRow.id);
    setNewDimension('');
    setDirty(true);
  };

  const deleteRow = (rowId: string) => {
    setDraft({
      ...draft,
      validationStatus: 'user_edited',
      rows: draft.rows.filter((r) => r.id !== rowId).map((r, i) => ({ ...r, index: i + 1 })),
    });
    setDirty(true);
  };

  const handleSave = (validateAll = false) => {
    onSave({
      ...draft,
      validationStatus: validateAll ? 'user_validated' : 'user_edited',
      rows: validateAll ? draft.rows.map((r) => ({ ...r, validatedByUser: true })) : draft.rows,
    });
    setDirty(false);
    setEditingRowId(null);
  };

  return (
    <div className="h-full overflow-y-auto px-4 py-4 sm:px-6">
      <div className="mx-auto max-w-5xl space-y-4">
        <ValidationStatusBanner
          status={draft.validationStatus}
          dirty={dirty}
          saving={isSaving}
          artifactLabel={L({
            pt: `Matriz Comparativa v${draft.version}`,
            en: `Comparison Matrix v${draft.version}`,
            fr: `Matrice Comparative v${draft.version}`,
          })}
          onSave={() => handleSave(false)}
          onMarkValidated={() => handleSave(true)}
        />

        {/* Header & Filters (Faithful to SCR-73) */}
        <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-[var(--color-action-primary)] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white">
                  {L({
                    pt: `MATRIZ COMPARATIVA · v${draft.version}`,
                    en: `COMPARISON MATRIX · v${draft.version}`,
                    fr: `MATRICE COMPARATIVE · v${draft.version}`,
                  })}
                </span>
                <span className="font-mono text-[11px] tabular-nums text-[var(--color-text-muted)]">
                  {L({
                    pt: `${convergenceCount} convergência(s) · ${tensionCount} tensão(ões) · ${draft.columns.length} colunas`,
                    en: `${convergenceCount} convergence(s) · ${tensionCount} tension(s) · ${draft.columns.length} columns`,
                    fr: `${convergenceCount} convergence(s) · ${tensionCount} tension(s) · ${draft.columns.length} colonnes`,
                  })}
                </span>
              </div>
              <h2 className="mt-2 text-lg font-bold text-[var(--color-text-primary)]">
                {draft.title}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {hasAnalysis && (
                <Button
                  size="sm"
                  variant="secondary"
                  loading={isGenerating}
                  leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                  onClick={() => onGenerate({ syncFromAnalysis: true })}
                >
                  {L({
                    pt: 'Sincronizar com Síntese',
                    en: 'Sync with Synthesis',
                    fr: 'Synchroniser avec la synthèse',
                  })}
                </Button>
              )}
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<Download className="h-3.5 w-3.5" />}
                onClick={onOpenExport}
              >
                {L({ pt: 'Exportar', en: 'Export', fr: 'Exporter' })}
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[var(--color-border-default)]">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-text-muted)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={L({
                  pt: 'Filtrar dimensões ou conceitos na matriz...',
                  en: 'Filter dimensions or concepts in the matrix...',
                  fr: 'Filtrer les dimensions ou concepts dans la matrice...',
                })}
                className="w-full rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] py-1.5 pl-8 pr-3 text-xs text-[var(--color-text-primary)]"
              />
            </div>

            <div className="flex items-center gap-1.5">
              {(
                [
                  {
                    id: 'all',
                    label: L({
                      pt: `Todas (${draft.rows.length})`,
                      en: `All (${draft.rows.length})`,
                      fr: `Toutes (${draft.rows.length})`,
                    }),
                  },
                  {
                    id: 'tension',
                    label: L({
                      pt: `Só Tensões (${tensionCount})`,
                      en: `Tensions Only (${tensionCount})`,
                      fr: `Tensions uniquement (${tensionCount})`,
                    }),
                  },
                  {
                    id: 'convergence',
                    label: L({
                      pt: `Só Convergências (${convergenceCount})`,
                      en: `Convergences Only (${convergenceCount})`,
                      fr: `Convergences uniquement (${convergenceCount})`,
                    }),
                  },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilterMode(f.id)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                    filterMode === f.id
                      ? 'bg-[var(--color-bg-navy)] text-white'
                      : 'bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <EpistemicLegendBar />
        </section>

        {/* Multidimensional Matrix Table */}
        <div className="overflow-x-auto rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)]">
          <table className="w-full min-w-[720px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]">
                <th className="w-48 px-4 py-3 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                  {L({
                    pt: 'Dimensão Epistémica',
                    en: 'Epistemic Dimension',
                    fr: 'Dimension épistémique',
                  })}
                </th>
                {draft.columns.map((col) => (
                  <th key={col.id} className="px-4 py-3 align-top">
                    <p className="text-xs font-bold text-[var(--color-text-primary)]">{col.label}</p>
                    <p className="font-mono text-[10px] font-normal text-[var(--color-text-muted)]">
                      {col.subtitle}
                    </p>
                  </th>
                ))}
                <th className="w-20 px-3 py-3 text-right font-mono text-[10px] uppercase text-[var(--color-text-muted)]">
                  {L({ pt: 'Acções', en: 'Actions', fr: 'Actions' })}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border-default)]">
              {visibleRows.map((row) => {
                const isEditing = editingRowId === row.id;
                return (
                  <tr
                    key={row.id}
                    className="align-top hover:bg-[var(--color-bg-subtle)]/35 transition-colors"
                  >
                    <td className="px-4 py-4 space-y-1.5">
                      <span className="font-mono text-[10px] font-bold text-[var(--color-action-primary)] tabular-nums">
                        {String(row.index).padStart(2, '0')}
                      </span>
                      <p className="text-xs font-bold text-[var(--color-text-primary)]">
                        {row.dimension}
                      </p>
                      <p className="text-[11px] text-[var(--color-text-muted)]">
                        {row.dimensionSubtitle}
                      </p>
                      <span
                        className={`inline-block rounded-md px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${
                          row.alignment === 'tension'
                            ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
                            : row.alignment === 'convergence'
                              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                              : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {row.alignment === 'tension'
                          ? L({ pt: 'Tensão', en: 'Tension', fr: 'Tension' })
                          : row.alignment === 'convergence'
                            ? L({ pt: 'Convergência', en: 'Convergence', fr: 'Convergence' })
                            : L({ pt: 'Neutro', en: 'Neutral', fr: 'Neutre' })}
                      </span>
                    </td>

                    {draft.columns.map((col) => {
                      const cell = row.cells[col.id] ?? {
                        text: '—',
                        epistemicStatus: 'unconfirmed' as EpistemicStatus,
                        citationIds: [],
                      };
                      return (
                        <td key={col.id} className="px-4 py-4 space-y-2">
                          {isEditing ? (
                            <div className="space-y-1.5">
                              <textarea
                                rows={3}
                                value={cell.text}
                                onChange={(e) =>
                                  updateCell(row.id, col.id, { text: e.target.value })
                                }
                                className="w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] p-2 text-xs text-[var(--color-text-primary)]"
                              />
                              <select
                                value={cell.epistemicStatus}
                                onChange={(e) =>
                                  updateCell(row.id, col.id, {
                                    epistemicStatus: e.target.value as EpistemicStatus,
                                  })
                                }
                                className="rounded-md border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-2 py-1 text-[10px] text-[var(--color-text-primary)]"
                              >
                                <option value="direct_source">
                                  {L({
                                    pt: 'Fonte Directa',
                                    ptPT: 'Fonte Direta',
                                    en: 'Direct Source',
                                    fr: 'Source directe',
                                  })}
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
                                  {L({
                                    pt: 'Não Confirmado',
                                    en: 'Unconfirmed',
                                    fr: 'Non confirmé',
                                  })}
                                </option>
                              </select>
                            </div>
                          ) : (
                            <>
                              <p className="leading-relaxed text-[var(--color-text-secondary)]">
                                {cell.text}
                              </p>
                              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                                <EpistemicBadge status={cell.epistemicStatus} compact />
                              </div>
                              <CitationChips
                                citationIds={cell.citationIds}
                                allCitations={allCitations}
                                onOpenCitation={onOpenCitation}
                              />
                            </>
                          )}
                        </td>
                      );
                    })}

                    <td className="px-3 py-4 text-right space-y-1">
                      <div className="flex justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => setEditingRowId(isEditing ? null : row.id)}
                          title={L({ pt: 'Editar linha', en: 'Edit row', fr: 'Modifier la ligne' })}
                          className="rounded-md p-1.5 text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDraft({
                              ...draft,
                              validationStatus: 'user_edited',
                              rows: draft.rows.map((r) =>
                                r.id === row.id ? { ...r, validatedByUser: !r.validatedByUser } : r,
                              ),
                            });
                            setDirty(true);
                          }}
                          title={L({
                            pt: 'Validar linha',
                            en: 'Validate row',
                            fr: 'Valider la ligne',
                          })}
                          className={`rounded-md p-1.5 cursor-pointer ${
                            row.validatedByUser
                              ? 'text-emerald-600'
                              : 'text-[var(--color-text-muted)] hover:text-emerald-600'
                          }`}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteRow(row.id)}
                          title={L({
                            pt: 'Remover linha',
                            en: 'Remove row',
                            fr: 'Supprimer la ligne',
                          })}
                          className="rounded-md p-1.5 text-[var(--color-text-muted)] hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Add Custom Comparison Row */}
        <form
          onSubmit={handleAddRow}
          className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-3.5"
        >
          <input
            type="text"
            value={newDimension}
            onChange={(e) => setNewDimension(e.target.value)}
            placeholder={L({
              pt: 'Adicionar critério ou dimensão personalizada à matriz...',
              en: 'Add a custom criterion or dimension to the matrix...',
              fr: 'Ajouter un critère ou une dimension personnalisée à la matrice...',
            })}
            className="flex-1 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3 py-2 text-xs text-[var(--color-text-primary)]"
          />
          <Button size="sm" type="submit" variant="secondary" leftIcon={<Plus className="h-3.5 w-3.5" />}>
            {L({ pt: 'Adicionar Dimensão', en: 'Add Dimension', fr: 'Ajouter une dimension' })}
          </Button>
        </form>
      </div>
    </div>
  );
}
