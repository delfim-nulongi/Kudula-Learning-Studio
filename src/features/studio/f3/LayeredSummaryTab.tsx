import React, { useEffect, useState } from 'react';
import {
  AlignLeft,
  BookOpen,
  Edit3,
  Layers,
  Plus,
  RefreshCw,
  Sparkles,
  Tag,
  Zap,
} from 'lucide-react';
import { Button } from '@/src/components/ui/Button';
import type {
  LibraryDocument,
  StudioCitation,
  StudioLayeredSummary,
  SummaryDepthLevel,
} from '@/src/types/contracts';
import {
  CitationChips,
  EpistemicBadge,
  EpistemicLegendBar,
  ValidationStatusBanner,
} from './EpistemicBadge';

interface LayeredSummaryTabProps {
  layeredSummary?: StudioLayeredSummary;
  linkedDocuments: LibraryDocument[];
  activeDocument: LibraryDocument | null;
  allCitations: StudioCitation[];
  isGenerating: boolean;
  isSaving: boolean;
  onGenerate: (documentId?: string | null) => void;
  onSave: (updated: StudioLayeredSummary) => void;
  onOpenCitation: (citation: StudioCitation) => void;
  onOpenMindMap: () => void;
  onOpenComparison: () => void;
  onOpenAddSources: () => void;
}

const DEPTH_META: Array<{
  id: SummaryDepthLevel;
  label: string;
  subtitle: string;
  icon: React.ReactNode;
}> = [
  {
    id: 'one_minute',
    label: 'Em 1 minuto',
    subtitle: 'Síntese relâmpago',
    icon: <Zap className="h-3.5 w-3.5" />,
  },
  {
    id: 'essential',
    label: 'Essencial',
    subtitle: 'Ideias nucleares',
    icon: <Layers className="h-3.5 w-3.5" />,
  },
  {
    id: 'detailed',
    label: 'Detalhado',
    subtitle: 'Rigor completo',
    icon: <AlignLeft className="h-3.5 w-3.5" />,
  },
];

/**
 * SCR-17 — Modo Resumo — 3 Níveis de Profundidade
 * Lets the learner toggle smoothly between "Em 1 minuto", "Essencial", and "Detalhado",
 * inspect verifiable source citations per card, filter/inspect Key Terms, and edit/save cards.
 */
export function LayeredSummaryTab({
  layeredSummary,
  linkedDocuments,
  activeDocument,
  allCitations,
  isGenerating,
  isSaving,
  onGenerate,
  onSave,
  onOpenCitation,
  onOpenMindMap,
  onOpenComparison,
  onOpenAddSources,
}: LayeredSummaryTabProps) {
  const [depth, setDepth] = useState<SummaryDepthLevel>('essential');
  const [draft, setDraft] = useState<StudioLayeredSummary | null>(layeredSummary ?? null);
  const [dirty, setDirty] = useState(false);
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [selectedTermId, setSelectedTermId] = useState<string | null>(null);
  const [selectedDocId, setSelectedDocId] = useState<string>(
    activeDocument?.id ?? linkedDocuments[0]?.id ?? '',
  );

  useEffect(() => {
    setDraft(layeredSummary ?? null);
    setDirty(false);
    setEditingCardId(null);
  }, [layeredSummary]);

  useEffect(() => {
    if (activeDocument && !selectedDocId) {
      setSelectedDocId(activeDocument.id);
    }
  }, [activeDocument, selectedDocId]);

  if (linkedDocuments.length === 0) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="max-w-md rounded-2xl border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] p-6 text-center">
          <BookOpen className="mx-auto h-8 w-8 text-[var(--color-action-primary)]" />
          <h3 className="mt-3 text-base font-bold text-[var(--color-text-primary)]">
            Sem documentos ligados para resumir
          </h3>
          <p className="mt-1.5 text-xs text-[var(--color-text-secondary)]">
            Vincule um documento da Smart Library para gerar automaticamente resumos nos 3 níveis de
            profundidade.
          </p>
          <Button
            size="sm"
            className="mt-4"
            leftIcon={<Plus className="h-3.5 w-3.5" />}
            onClick={onOpenAddSources}
          >
            Adicionar Fontes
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
            SCR-17 · Modo Resumo — 3 Níveis de Profundidade
          </span>
          <h2 className="text-xl font-bold text-[var(--color-text-primary)]">
            O essencial, ao teu ritmo.
          </h2>
          <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
            Gera simultaneamente três versões pedagógicas do documento seleccionado —{' '}
            <strong>Em 1 minuto</strong>, <strong>Essencial</strong> e <strong>Detalhado</strong> —
            com termos-chave, classificação epistémica e ligação directa à página original.
          </p>

          <div className="space-y-1.5">
            <label
              htmlFor="summary-doc-select"
              className="block text-xs font-semibold text-[var(--color-text-primary)]"
            >
              Documento alvo
            </label>
            <select
              id="summary-doc-select"
              value={selectedDocId}
              onChange={(e) => setSelectedDocId(e.target.value)}
              className="w-full rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
            >
              {linkedDocuments.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.title} ({doc.pageCount ?? 1} pág.)
                </option>
              ))}
            </select>
          </div>

          <Button
            variant="primary"
            loading={isGenerating}
            leftIcon={<Sparkles className="h-4 w-4" />}
            onClick={() => onGenerate(selectedDocId || activeDocument?.id)}
          >
            {isGenerating ? 'A sintetizar nos 3 níveis...' : 'Gerar Resumo em 3 Níveis'}
          </Button>
        </div>
      </div>
    );
  }

  const levelData = draft.levels[depth];
  const activeTerm =
    levelData.keyTerms.find((t) => t.id === selectedTermId) ?? levelData.keyTerms[0] ?? null;

  const updateCard = (
    cardId: string,
    patch: Partial<StudioLayeredSummary['levels'][SummaryDepthLevel]['cards'][number]>,
  ) => {
    setDraft({
      ...draft,
      validationStatus: 'user_edited',
      levels: {
        ...draft.levels,
        [depth]: {
          ...levelData,
          cards: levelData.cards.map((c) => (c.id === cardId ? { ...c, ...patch } : c)),
        },
      },
    });
    setDirty(true);
  };

  const handleSave = (validate = false) => {
    onSave({
      ...draft,
      validationStatus: validate ? 'user_validated' : 'user_edited',
    });
    setDirty(false);
    setEditingCardId(null);
  };

  return (
    <div className="h-full overflow-y-auto px-4 py-5 sm:px-6">
      <div className="mx-auto max-w-4xl space-y-5">
        <ValidationStatusBanner
          status={draft.validationStatus}
          dirty={dirty}
          saving={isSaving}
          artifactLabel="Resumo em 3 Níveis"
          onSave={() => handleSave(false)}
          onMarkValidated={() => handleSave(true)}
        />

        {/* Header & 3-Depth Segmented Switcher (Faithful to SCR-17) */}
        <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-[var(--color-bg-subtle)] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-action-primary)]">
                  SÍNTESE KUDU STUDIO
                </span>
                <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                  Fonte: {draft.documentTitle} · {levelData.estimatedReadLabel}
                </span>
              </div>
              <h2 className="mt-2 text-xl font-bold text-[var(--color-text-primary)]">
                {levelData.headline}
              </h2>
              <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                Escolhe a profundidade do resumo. Cada ideia indica a secção e página original com
                rastreio verificável.
              </p>
            </div>

            {/* Depth Switcher */}
            <div
              role="tablist"
              aria-label="Profundidade do resumo"
              className="inline-flex rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-1"
            >
              {DEPTH_META.map((opt) => {
                const active = depth === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setDepth(opt.id);
                      setEditingCardId(null);
                      setSelectedTermId(null);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                      active
                        ? 'bg-[var(--color-bg-surface)] text-[var(--color-action-primary)] shadow-xs'
                        : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                    }`}
                  >
                    {opt.icon}
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--color-border-default)]">
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Seleccionar documento para resumir"
                value={selectedDocId}
                onChange={(e) => setSelectedDocId(e.target.value)}
                className="rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
              >
                {linkedDocuments.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.title}
                  </option>
                ))}
              </select>
              <Button
                size="sm"
                variant="secondary"
                loading={isGenerating}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                onClick={() => onGenerate(selectedDocId)}
              >
                Regenerar resumo
              </Button>
            </div>

            <div className="flex items-center gap-2">
              <Button size="sm" variant="ghost" onClick={onOpenMindMap}>
                Abrir Mapa Mental
              </Button>
              <Button size="sm" variant="ghost" onClick={onOpenComparison}>
                Comparar Fontes
              </Button>
            </div>
          </div>

          <EpistemicLegendBar />
        </section>

        {/* Numbered Summary Cards Grid */}
        <div className="grid gap-4 md:grid-cols-2">
          {levelData.cards.map((card) => {
            const isEditing = editingCardId === card.id;
            return (
              <article
                key={card.id}
                className="flex flex-col justify-between rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 space-y-3"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-bold text-[var(--color-action-primary)] tabular-nums">
                      {String(card.index).padStart(2, '0')}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <EpistemicBadge status={card.epistemicStatus} compact />
                      <button
                        type="button"
                        onClick={() => setEditingCardId(isEditing ? null : card.id)}
                        title="Editar cartão de resumo"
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
                        value={card.title}
                        onChange={(e) => updateCard(card.id, { title: e.target.value })}
                        className="w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-2.5 py-1.5 text-sm font-bold text-[var(--color-text-primary)]"
                      />
                      <textarea
                        rows={4}
                        value={card.body}
                        onChange={(e) => updateCard(card.id, { body: e.target.value })}
                        className="w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-2.5 py-1.5 text-xs leading-relaxed text-[var(--color-text-primary)]"
                      />
                      <input
                        type="text"
                        value={card.takeaway}
                        onChange={(e) => updateCard(card.id, { takeaway: e.target.value })}
                        placeholder="Ideia-chave / pressuposto"
                        className="w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
                      />
                      <Button size="sm" variant="primary" onClick={() => setEditingCardId(null)}>
                        Concluir edição
                      </Button>
                    </div>
                  ) : (
                    <>
                      <h3 className="text-base font-bold text-[var(--color-text-primary)]">
                        {card.title}
                      </h3>
                      <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                        {card.body}
                      </p>
                      {card.takeaway && (
                        <div className="rounded-xl bg-[var(--color-bg-subtle)] px-3 py-2 text-xs text-[var(--color-text-primary)]">
                          <span className="font-semibold text-[var(--color-action-primary)]">
                            Ponto-chave:{' '}
                          </span>
                          <span>{card.takeaway}</span>
                        </div>
                      )}
                    </>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[var(--color-border-default)]">
                  <CitationChips
                    citationIds={card.citationIds}
                    allCitations={allCitations}
                    onOpenCitation={onOpenCitation}
                  />
                  <span className="font-mono text-[10px] text-[var(--color-text-muted)]">
                    {card.sectionRef}
                  </span>
                </div>
              </article>
            );
          })}
        </div>

        {/* Termos-Chave Extractor & Interactive Inspector (Faithful to SCR-17) */}
        {levelData.keyTerms.length > 0 && (
          <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-sm font-bold text-[var(--color-text-primary)]">
                <Tag className="h-4 w-4 text-[var(--color-action-primary)]" />
                <span>Termos-Chave Extraídos</span>
              </div>
              <span className="font-mono text-[11px] tabular-nums text-[var(--color-text-muted)]">
                {levelData.keyTerms.length} conceito(s)
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {levelData.keyTerms.map((term) => {
                const isSelected = activeTerm?.id === term.id;
                return (
                  <button
                    key={term.id}
                    type="button"
                    onClick={() => setSelectedTermId(term.id)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-[var(--color-action-primary)] bg-[var(--color-action-primary)] text-white'
                        : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] text-[var(--color-text-primary)] hover:border-[var(--color-action-primary)]'
                    }`}
                  >
                    {term.term}
                  </button>
                );
              })}
            </div>

            {activeTerm && (
              <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[var(--color-text-primary)]">
                    {activeTerm.term}
                  </p>
                  <EpistemicBadge status={activeTerm.epistemicStatus} compact />
                </div>
                <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                  {activeTerm.definition}
                </p>
                <CitationChips
                  citationIds={activeTerm.citationIds}
                  allCitations={allCitations}
                  onOpenCitation={onOpenCitation}
                />
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
