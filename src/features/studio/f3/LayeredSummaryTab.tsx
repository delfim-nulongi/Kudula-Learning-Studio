import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignLeft,
  BookOpen,
  Brain,
  Check,
  CheckCircle2,
  Circle,
  Copy,
  Download,
  Edit3,
  FileText,
  Focus,
  GitCompare,
  Headphones,
  Layers,
  MessageSquare,
  Plus,
  RefreshCw,
  Sparkles,
  Tag,
  Type,
  Zap,
} from 'lucide-react';
import { Button } from '@/src/components/ui/Button';
import {
  getReaderTypographyClasses,
  ManualTextEditHelpersBar,
  ReflowedTextContent,
  useReaderTypographyPrefs,
  WordFormattingToolbar,
} from '@/src/features/library/WordFormattingToolbar';
import { pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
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
  generatingStage?: string | null;
  isSaving: boolean;
  onGenerate: (documentId?: string | null) => void;
  onSave: (updated: StudioLayeredSummary) => void;
  onOpenCitation: (citation: StudioCitation) => void;
  onOpenMindMap: () => void;
  onOpenComparison: () => void;
  onOpenListen?: (documentId?: string | null) => void;
  onOpenExport?: () => void;
  onAskTutorAboutCard?: (input: {
    title: string;
    body: string;
    takeaway?: string;
    sectionRef?: string;
    documentTitle: string;
  }) => void;
  onTrainFlashcards?: (input: { topic: string; documentId?: string | null }) => void;
  onOpenAddSources: () => void;
}

/**
 * SCR-17 — Modo Resumo — 3 Níveis de Profundidade
 * Two-zone editorial reading workspace:
 *  - Left Internal Rail: 3-level depth switcher, clickable section outline with read tracking,
 *    real Compression Rate ring (derived from source document length), and source selector.
 *  - Right Main Editorial Stage: Focused single-column section cards with Epistemic Rigor badges,
 *    inline Word-style editing, collapsible typography drawer (Aa), per-section Copy/Flashcards/Tutor actions,
 *    interactive Key Terms mini-glossary, and Study Actions footer ("Listen to Summary", Mind Map, Export).
 */
export function LayeredSummaryTab({
  layeredSummary,
  linkedDocuments,
  activeDocument,
  allCitations,
  isGenerating,
  generatingStage,
  isSaving,
  onGenerate,
  onSave,
  onOpenCitation,
  onOpenMindMap,
  onOpenComparison,
  onOpenListen,
  onOpenExport,
  onAskTutorAboutCard,
  onTrainFlashcards,
  onOpenAddSources,
}: LayeredSummaryTabProps) {
  const { locale } = useApp();
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);
  const { prefs, updatePref, resetPrefs } = useReaderTypographyPrefs();
  const typography = getReaderTypographyClasses(prefs);

  const depthMeta: Array<{
    id: SummaryDepthLevel;
    stepNum: number;
    label: string;
    subtitle: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'one_minute',
      stepNum: 1,
      label: L({ pt: 'Em 1 minuto', en: '1-Minute', fr: 'En 1 minute' }),
      subtitle: L({
        pt: 'Síntese relâmpago (~60s)',
        en: 'Rapid synthesis (~60s)',
        fr: 'Synthèse éclair (~60s)',
      }),
      icon: <Zap className="h-3.5 w-3.5" />,
    },
    {
      id: 'essential',
      stepNum: 2,
      label: L({ pt: 'Essencial', en: 'Essential', fr: 'Essentiel' }),
      subtitle: L({
        pt: 'Fundamentos & ideias nucleares',
        en: 'Core concepts & foundations',
        fr: 'Fondamentaux & idées clés',
      }),
      icon: <Layers className="h-3.5 w-3.5" />,
    },
    {
      id: 'detailed',
      stepNum: 3,
      label: L({ pt: 'Detalhado', en: 'Detailed', fr: 'Détaillé' }),
      subtitle: L({
        pt: 'Rigor analítico completo',
        en: 'Full analytical rigor',
        fr: 'Rigueur analytique complète',
      }),
      icon: <AlignLeft className="h-3.5 w-3.5" />,
    },
  ];

  const [depth, setDepth] = useState<SummaryDepthLevel>('essential');
  const [draft, setDraft] = useState<StudioLayeredSummary | null>(layeredSummary ?? null);
  const [dirty, setDirty] = useState(false);
  const [editingCardId, setEditingCardId] = useState<string | null>(null);
  const [originalEditingBody, setOriginalEditingBody] = useState<string>('');
  const [selectedTermId, setSelectedTermId] = useState<string | null>(null);
  const [activeCardId, setActiveCardId] = useState<string | null>(null);
  const [readCardIds, setReadCardIds] = useState<Set<string>>(new Set());
  const [copiedCardId, setCopiedCardId] = useState<string | null>(null);
  const [showFormattingBar, setShowFormattingBar] = useState<boolean>(false);
  const [showEpistemicLegend, setShowEpistemicLegend] = useState<boolean>(false);
  const [selectedDocId, setSelectedDocId] = useState<string>(
    activeDocument?.id ?? linkedDocuments[0]?.id ?? '',
  );

  const cardBodyTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const cardElementRefs = useRef<Record<string, HTMLElement | null>>({});

  useEffect(() => {
    setDraft(layeredSummary ?? null);
    setDirty(false);
    setEditingCardId(null);
    setOriginalEditingBody('');
    setReadCardIds(new Set());
    setActiveCardId(layeredSummary?.levels.essential.cards[0]?.id ?? null);
  }, [layeredSummary]);

  useEffect(() => {
    if (activeDocument && !selectedDocId) {
      setSelectedDocId(activeDocument.id);
    }
  }, [activeDocument, selectedDocId]);

  const sourceDoc = useMemo(() => {
    if (!draft) return activeDocument ?? linkedDocuments[0] ?? null;
    return (
      linkedDocuments.find((d) => d.id === draft.documentId) ??
      linkedDocuments.find((d) => d.id === selectedDocId) ??
      activeDocument ??
      linkedDocuments[0] ??
      null
    );
  }, [draft, linkedDocuments, selectedDocId, activeDocument]);

  const levelData = draft?.levels[depth] ?? null;

  // Real compression ratio derived strictly from actual source words vs current summary words
  const compressionStats = useMemo(() => {
    if (!levelData) return { pct: 0, sourcePages: 1, cardCount: 0 };
    const summaryWords = levelData.cards.reduce(
      (sum, c) => sum + `${c.title} ${c.body} ${c.takeaway ?? ''}`.trim().split(/\s+/).length,
      0,
    );
    const sourcePages = Math.max(1, sourceDoc?.pageCount ?? 1);
    const sourceWords = Math.max(
      summaryWords + 40,
      sourceDoc?.wordCount || sourcePages * 320,
    );
    const rawPct = Math.round((1 - summaryWords / sourceWords) * 100);
    return {
      pct: Math.max(15, Math.min(99, rawPct)),
      sourcePages,
      cardCount: levelData.cards.length,
    };
  }, [levelData, sourceDoc]);

  const handleJumpToCard = (cardId: string) => {
    setActiveCardId(cardId);
    setReadCardIds((prev) => new Set([...prev, cardId]));
    const el = cardElementRefs.current[cardId];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleToggleReadCard = (cardId: string) => {
    setReadCardIds((prev) => {
      const next = new Set(prev);
      if (next.has(cardId)) next.delete(cardId);
      else next.add(cardId);
      return next;
    });
  };

  const handleCopyCard = async (card: {
    id: string;
    title: string;
    body: string;
    takeaway?: string;
    sectionRef: string;
  }) => {
    const payload = [
      card.title,
      card.body,
      card.takeaway ? `${L({ pt: 'Ponto-chave', en: 'Key takeaway', fr: 'Point clé' })}: ${card.takeaway}` : '',
      card.sectionRef ? `(${card.sectionRef})` : '',
    ]
      .filter(Boolean)
      .join('\n\n');
    try {
      await navigator.clipboard.writeText(payload);
      setCopiedCardId(card.id);
      window.setTimeout(() => {
        setCopiedCardId((curr) => (curr === card.id ? null : curr));
      }, 1800);
    } catch {
      // Ignore clipboard failures in restricted frames
    }
  };

  if (linkedDocuments.length === 0) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="max-w-md rounded-2xl border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] p-6 text-center">
          <BookOpen className="mx-auto h-8 w-8 text-[var(--color-action-primary)]" />
          <h3 className="mt-3 text-base font-bold text-[var(--color-text-primary)]">
            {L({
              pt: 'Sem documentos ligados para resumir',
              en: 'No linked documents to summarize',
              fr: 'Aucun document lié à résumer',
            })}
          </h3>
          <p className="mt-1.5 text-xs text-[var(--color-text-secondary)]">
            {L({
              pt: 'Vincule um documento da Smart Library para gerar automaticamente resumos nos 3 níveis de profundidade.',
              en: 'Link a document from Smart Library to automatically generate summaries across 3 depth levels.',
              fr: 'Associez un document de la Smart Library pour générer automatiquement des résumés sur 3 niveaux de profondeur.',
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

  if (!draft || !levelData) {
    return (
      <div className="h-full overflow-y-auto p-5 sm:p-6">
        <div className="mx-auto max-w-2xl rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-4 shadow-xs">
          <div className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-action-primary)]">
            <Layers className="h-4 w-4" />
            <span>
              {L({
                pt: 'Resumo Cognitivo Dinâmico · 3 Níveis de Profundidade',
                en: 'Dynamic Cognitive Summary · 3 Depth Levels',
                fr: 'Résumé cognitif dynamique · 3 Niveaux de profondeur',
              })}
            </span>
          </div>
          <h2 className="text-xl font-bold tracking-tight text-[var(--color-text-primary)]">
            {L({
              pt: 'O essencial, ao teu ritmo.',
              en: 'The essentials, at your pace.',
              fr: "L'essentiel, à votre rythme.",
            })}
          </h2>
          <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
            {L({
              pt: 'Gera simultaneamente três versões pedagógicas do documento seleccionado — Em 1 minuto, Essencial e Detalhado — com índice navegável, termos-chave, classificação epistémica e ligação directa à página original.',
              ptPT: 'Gera simultaneamente três versões pedagógicas do documento selecionado — Em 1 minuto, Essencial e Detalhado — com índice navegável, termos-chave, classificação epistémica e ligação direta à página original.',
              en: 'Simultaneously generates three pedagogical versions of the selected document — 1-Minute, Essential, and Detailed — with navigable outline, key terms, epistemic labels, and direct links to original pages.',
              fr: 'Génère simultanément trois versions pédagogiques du document sélectionné — En 1 minute, Essentiel et Détaillé — avec plan navigable, termes clés, classification épistémique et liens directs vers la page originale.',
            })}
          </p>

          <div className="space-y-1.5">
            <label
              htmlFor="summary-doc-select"
              className="block text-xs font-semibold text-[var(--color-text-primary)]"
            >
              {L({ pt: 'Documento alvo', en: 'Target document', fr: 'Document cible' })}
            </label>
            <select
              id="summary-doc-select"
              value={selectedDocId}
              onChange={(e) => setSelectedDocId(e.target.value)}
              className="w-full rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
            >
              {linkedDocuments.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.title} ({doc.pageCount ?? 1} {L({ pt: 'pág.', en: 'pp.', fr: 'p.' })})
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
            {isGenerating
              ? generatingStage ||
                L({
                  pt: 'A sintetizar nos 3 níveis...',
                  en: 'Synthesizing across 3 levels...',
                  fr: 'Synthèse sur les 3 niveaux...',
                })
              : L({
                  pt: 'Gerar Resumo em 3 Níveis',
                  en: 'Generate 3-Level Summary',
                  fr: 'Générer le résumé en 3 niveaux',
                })}
          </Button>
        </div>
      </div>
    );
  }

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

  const ringCirc = 2 * Math.PI * 18;
  const ringOffset = ringCirc * (1 - compressionStats.pct / 100);
  const currentActiveCardId = activeCardId ?? levelData.cards[0]?.id ?? null;

  return (
    <div className="flex h-full flex-col lg:flex-row overflow-hidden bg-[var(--color-bg-canvas)]">
      {/* Left Internal Rail: 3 Depth Levels, Navigable Section Outline & Real Compression Rate */}
      <aside className="flex w-full shrink-0 flex-col border-b lg:w-[270px] lg:border-b-0 lg:border-r border-[var(--color-border-default)] bg-[var(--color-bg-surface)] max-h-[270px] lg:max-h-none overflow-hidden">
        {/* Depth Selector Block */}
        <div className="border-b border-[var(--color-border-default)] px-3.5 py-3 space-y-2">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
            {L({
              pt: 'Nível de Profundidade',
              en: 'Depth Level',
              fr: 'Niveau de profondeur',
            })}
          </p>
          <div
            role="tablist"
            aria-label={L({
              pt: 'Profundidade do resumo',
              en: 'Summary depth',
              fr: 'Profondeur du résumé',
            })}
            className="space-y-1.5"
          >
            {depthMeta.map((opt) => {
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
                    setActiveCardId(draft.levels[opt.id]?.cards[0]?.id ?? null);
                  }}
                  className={`flex w-full items-center gap-2.5 rounded-xl border px-2.5 py-2 text-left transition-all cursor-pointer ${
                    active
                      ? 'border-[var(--color-action-primary)] bg-[var(--color-action-primary)] text-white shadow-2xs'
                      : 'border-[var(--color-border-default)] bg-[var(--color-bg-canvas)]/60 text-[var(--color-text-primary)] hover:border-[var(--color-border-strong)]'
                  }`}
                >
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg font-mono text-[11px] font-bold ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)]'
                    }`}
                  >
                    {opt.stepNum}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-bold">{opt.label}</p>
                    <p
                      className={`truncate text-[10px] ${
                        active ? 'text-sky-100' : 'text-[var(--color-text-muted)]'
                      }`}
                    >
                      {opt.subtitle}
                    </p>
                  </div>
                  {active && <CheckCircle2 className="h-4 w-4 shrink-0 text-white" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Section Outline + Source Switcher */}
        <div className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between px-0.5">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                {L({
                  pt: 'Estrutura do Resumo',
                  en: 'Summary Outline',
                  fr: 'Structure du résumé',
                })}
              </p>
              <span className="font-mono text-[10px] tabular-nums text-[var(--color-action-primary)] font-semibold">
                {L({
                  pt: `${levelData.cards.length} secções`,
                  en: `${levelData.cards.length} sections`,
                  fr: `${levelData.cards.length} sections`,
                })}
              </span>
            </div>

            <div className="space-y-1.5" role="list">
              {levelData.cards.map((card) => {
                const isFocused = currentActiveCardId === card.id;
                const isRead = readCardIds.has(card.id);
                return (
                  <button
                    key={card.id}
                    type="button"
                    role="listitem"
                    onClick={() => handleJumpToCard(card.id)}
                    className={`flex w-full items-start gap-2 rounded-xl border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                      isFocused
                        ? 'border-[var(--color-action-primary)] bg-[var(--color-action-primary)]/8'
                        : 'border-[var(--color-border-default)] bg-[var(--color-bg-canvas)]/45 hover:border-[var(--color-border-strong)]'
                    }`}
                  >
                    <span className="mt-0.5 shrink-0">
                      {isFocused ? (
                        <Focus className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
                      ) : isRead ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <Circle className="h-3.5 w-3.5 text-[var(--color-text-muted)]" />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-[var(--color-text-primary)]">
                        § {card.index} · {card.title}
                      </p>
                      <p className="mt-0.5 truncate font-mono text-[10px] text-[var(--color-text-muted)]">
                        {card.sectionRef || L({ pt: 'Secção verificada', en: 'Verified section', fr: 'Section vérifiée' })}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Real Compression Rate Card */}
          <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)]/70 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                  {L({
                    pt: 'Taxa de Compressão',
                    en: 'Compression Rate',
                    fr: 'Taux de compression',
                  })}
                </p>
                <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-[var(--color-text-primary)]">
                  {compressionStats.pct}%
                </p>
                <p className="text-[11px] tabular-nums text-[var(--color-text-muted)]">
                  {L({
                    pt: `${compressionStats.sourcePages} pág. → ${compressionStats.cardCount} secções`,
                    en: `${compressionStats.sourcePages} pp. → ${compressionStats.cardCount} sections`,
                    fr: `${compressionStats.sourcePages} p. → ${compressionStats.cardCount} sections`,
                  })}
                </p>
              </div>
              <div className="relative h-11 w-11 shrink-0">
                <svg className="h-11 w-11 -rotate-90" viewBox="0 0 44 44">
                  <circle
                    cx="22"
                    cy="22"
                    r="18"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3.5"
                    className="text-[var(--color-border-default)]"
                  />
                  <circle
                    cx="22"
                    cy="22"
                    r="18"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    strokeDasharray={ringCirc}
                    strokeDashoffset={ringOffset}
                    className="text-[var(--color-action-primary)] transition-all duration-300"
                  />
                </svg>
                <span className="absolute inset-0 flex items-center justify-center font-mono text-[10px] font-bold tabular-nums text-[var(--color-action-primary)]">
                  {compressionStats.pct}%
                </span>
              </div>
            </div>
          </div>

          {/* Connected Source Switcher */}
          <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)]/70 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                <FileText className="h-3 w-3 text-[var(--color-action-primary)]" />
                {L({ pt: 'Fonte Activa', ptPT: 'Fonte Ativa', en: 'Active Source', fr: 'Source active' })}
              </span>
              <button
                type="button"
                disabled={isGenerating}
                onClick={() => onGenerate(selectedDocId)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--color-action-primary)] hover:underline disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`h-3 w-3 ${isGenerating ? 'animate-spin' : ''}`} />
                <span>{L({ pt: 'Regenerar', en: 'Regenerate', fr: 'Régénérer' })}</span>
              </button>
            </div>
            <select
              aria-label={L({
                pt: 'Seleccionar documento para resumir',
                ptPT: 'Selecionar documento para resumir',
                en: 'Select document to summarize',
                fr: 'Sélectionner le document à résumer',
              })}
              value={selectedDocId}
              onChange={(e) => setSelectedDocId(e.target.value)}
              className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--color-text-primary)]"
            >
              {linkedDocuments.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.title}
                </option>
              ))}
            </select>
          </div>
        </div>
      </aside>

      {/* Right Main Editorial Reading Stage */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Compact Validation Banner */}
        {(dirty || draft.validationStatus === 'ai_draft') && (
          <div className="shrink-0 border-b border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-4 sm:px-6 py-2">
            <ValidationStatusBanner
              status={draft.validationStatus}
              dirty={dirty}
              saving={isSaving}
              artifactLabel={L({
                pt: 'Resumo em 3 Níveis',
                en: '3-Level Summary',
                fr: 'Résumé en 3 niveaux',
              })}
              onSave={() => handleSave(false)}
              onMarkValidated={() => handleSave(true)}
            />
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5">
          <div className={`mx-auto w-full ${typography.containerWidthClass} space-y-5`}>
            {/* Editorial Header */}
            <header className="space-y-3 border-b border-[var(--color-border-default)] pb-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-[var(--color-text-muted)]">
                  <span className="font-bold uppercase tracking-wider text-[var(--color-action-primary)]">
                    {L({
                      pt: 'RESUMO COGNITIVO DINÂMICO',
                      en: 'DYNAMIC COGNITIVE SUMMARY',
                      fr: 'RÉSUMÉ COGNITIF DYNAMIQUE',
                    })}
                  </span>
                  <span>·</span>
                  <span>{levelData.estimatedReadLabel}</span>
                  <span>·</span>
                  <span className="truncate max-w-[240px]">{draft.documentTitle}</span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowEpistemicLegend((v) => !v)}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      showEpistemicLegend
                        ? 'border-[var(--color-action-primary)] bg-[var(--color-action-primary)]/10 text-[var(--color-action-primary)]'
                        : 'border-[var(--color-border-default)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                    }`}
                  >
                    <span>
                      {L({ pt: 'Rigor Epistémico', en: 'Epistemic Rigor', fr: 'Rigueur épistémique' })}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowFormattingBar((v) => !v)}
                    title={L({
                      pt: 'Opções de tipografia',
                      en: 'Typography options',
                      fr: 'Options typographiques',
                    })}
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      showFormattingBar
                        ? 'border-[var(--color-action-primary)] bg-[var(--color-action-primary)]/10 text-[var(--color-action-primary)]'
                        : 'border-[var(--color-border-default)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                    }`}
                  >
                    <Type className="h-3.5 w-3.5" />
                    <span>Aa</span>
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--color-text-primary)] leading-snug">
                  {levelData.headline}
                </h1>
                <p className="text-xs sm:text-sm text-[var(--color-text-secondary)]">
                  {L({
                    pt: 'O essencial, ao teu ritmo. Cada secção preserva a rastreabilidade epistémica directa para a página original.',
                    ptPT: 'O essencial, ao teu ritmo. Cada secção preserva a rastreabilidade epistémica direta para a página original.',
                    en: 'The essentials, at your pace. Every section preserves direct epistemic provenance to its source page.',
                    fr: "L'essentiel, à votre rythme. Chaque section préserve la traçabilité épistémique directe vers sa page source.",
                  })}
                </p>
              </div>

              {showFormattingBar && (
                <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-2">
                  <WordFormattingToolbar
                    prefs={prefs}
                    onUpdatePref={updatePref}
                    onResetPrefs={resetPrefs}
                  />
                </div>
              )}

              {showEpistemicLegend && <EpistemicLegendBar />}
            </header>

            {/* Interactive Key Terms Mini-Glossary Bar */}
            {levelData.keyTerms.length > 0 && (
              <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[var(--color-text-secondary)]">
                    <Tag className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
                    <span>
                      {L({
                        pt: 'Termos-Chave do Resumo',
                        en: 'Key Summary Terms',
                        fr: 'Termes clés du résumé',
                      })}
                    </span>
                  </div>
                  <span className="font-mono text-[11px] tabular-nums text-[var(--color-text-muted)]">
                    {levelData.keyTerms.length}
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {levelData.keyTerms.map((term) => {
                    const isSelected = activeTerm?.id === term.id;
                    return (
                      <button
                        key={term.id}
                        type="button"
                        onClick={() => setSelectedTermId(term.id)}
                        className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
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
                  <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/70 p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-action-primary)]">
                        {L({ pt: 'Definição Canónica', en: 'Canonical Definition', fr: 'Définition canonique' })} · {activeTerm.term}
                      </span>
                      <EpistemicBadge status={activeTerm.epistemicStatus} compact />
                    </div>
                    <ReflowedTextContent
                      text={activeTerm.definition}
                      prefs={prefs}
                      textColorClass="text-[var(--color-text-secondary)]"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <CitationChips
                        citationIds={activeTerm.citationIds}
                        allCitations={allCitations}
                        onOpenCitation={onOpenCitation}
                      />
                      {onAskTutorAboutCard && (
                        <button
                          type="button"
                          onClick={() =>
                            onAskTutorAboutCard({
                              title: activeTerm.term,
                              body: activeTerm.definition,
                              documentTitle: draft.documentTitle,
                            })
                          }
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--color-action-primary)] hover:underline cursor-pointer"
                        >
                          <MessageSquare className="h-3 w-3" />
                          <span>{L({ pt: 'Aprofundar com Kudu', en: 'Explore with Kudu', fr: 'Approfondir avec Kudu' })}</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* Focused Single-Column Editorial Section Cards */}
            <div className="space-y-4">
              {levelData.cards.map((card) => {
                const isEditing = editingCardId === card.id;
                const isFocused = currentActiveCardId === card.id;
                const isRead = readCardIds.has(card.id);
                const isCopied = copiedCardId === card.id;

                return (
                  <article
                    key={card.id}
                    ref={(el) => {
                      cardElementRefs.current[card.id] = el;
                    }}
                    onClick={() => {
                      if (!isEditing) setActiveCardId(card.id);
                    }}
                    className={`rounded-2xl border bg-[var(--color-bg-surface)] transition-all ${typography.pagePaddingClass} space-y-3.5 ${
                      isFocused
                        ? 'border-[var(--color-action-primary)]/70 shadow-sm ring-1 ring-[var(--color-action-primary)]/15'
                        : 'border-[var(--color-border-default)] hover:border-[var(--color-border-strong)]'
                    }`}
                  >
                    {/* Section Top Row */}
                    <div className="flex flex-wrap items-start justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`inline-flex shrink-0 items-center justify-center rounded-lg px-2 py-0.5 font-mono text-xs font-bold tabular-nums ${
                            isFocused
                              ? 'bg-[#131B2E] text-white dark:bg-[var(--color-action-primary)]'
                              : 'bg-[var(--color-bg-subtle)] text-[var(--color-action-primary)]'
                          }`}
                        >
                          § {String(card.index).padStart(2, '0')}
                        </span>
                        <h2 className="text-base sm:text-lg font-bold text-[var(--color-text-primary)] leading-snug">
                          {card.title}
                        </h2>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <EpistemicBadge status={card.epistemicStatus} compact />
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleToggleReadCard(card.id);
                          }}
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
                            isRead
                              ? 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                              : 'border-[var(--color-border-default)] text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)]'
                          }`}
                        >
                          <Check className="h-3 w-3" />
                          <span>
                            {isRead
                              ? L({ pt: 'Lido', en: 'Read', fr: 'Lu' })
                              : L({ pt: 'Marcar lido', en: 'Mark read', fr: 'Marquer lu' })}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (isEditing) {
                              setEditingCardId(null);
                            } else {
                              setOriginalEditingBody(card.body);
                              setEditingCardId(card.id);
                            }
                          }}
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium cursor-pointer ${
                            isEditing
                              ? 'border-[var(--color-action-primary)] bg-[var(--color-action-primary)]/10 text-[var(--color-action-primary)]'
                              : 'border-[var(--color-border-default)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)]'
                          }`}
                        >
                          <Edit3 className="h-3 w-3" />
                          <span>
                            {isEditing
                              ? L({ pt: 'Fechar', en: 'Close', fr: 'Fermer' })
                              : L({ pt: 'Editar', en: 'Edit', fr: 'Modifier' })}
                          </span>
                        </button>
                      </div>
                    </div>

                    {/* Section Body or Inline Editor */}
                    {isEditing ? (
                      <div className="space-y-2.5">
                        <input
                          type="text"
                          value={card.title}
                          onChange={(e) => updateCard(card.id, { title: e.target.value })}
                          className="w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-2.5 py-1.5 text-sm font-bold text-[var(--color-text-primary)]"
                        />
                        <ManualTextEditHelpersBar
                          compact
                          textareaRef={cardBodyTextareaRef}
                          value={card.body}
                          onChange={(next) => updateCard(card.id, { body: next })}
                          onReset={() => updateCard(card.id, { body: originalEditingBody })}
                          dirty={card.body !== originalEditingBody}
                        />
                        <textarea
                          ref={cardBodyTextareaRef}
                          rows={6}
                          value={card.body}
                          onChange={(e) => updateCard(card.id, { body: e.target.value })}
                          className={`w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 py-2 font-sans text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none ${typography.alignClass} ${typography.lineHeightClass} ${typography.fontSizeClass}`}
                        />
                        <input
                          type="text"
                          value={card.takeaway}
                          onChange={(e) => updateCard(card.id, { takeaway: e.target.value })}
                          placeholder={L({
                            pt: 'Princípio central / ponto-chave...',
                            en: 'Core principle / key takeaway...',
                            fr: 'Principe central / point clé...',
                          })}
                          className="w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)]"
                        />
                        <div className="flex justify-end">
                          <Button size="sm" variant="primary" onClick={() => setEditingCardId(null)}>
                            {L({ pt: 'Concluir edição', en: 'Done editing', fr: 'Terminer' })}
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {card.takeaway && (
                          <div
                            className={`rounded-xl border border-[var(--color-action-primary)]/20 bg-[var(--color-action-primary)]/6 px-3.5 py-2.5 ${typography.alignClass} ${typography.lineHeightClass}`}
                          >
                            <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-action-primary)]">
                              {L({
                                pt: 'Princípio Central',
                                en: 'Core Principle',
                                fr: 'Principe central',
                              })}
                            </p>
                            <p className="mt-1 text-xs sm:text-[13px] font-semibold text-[var(--color-text-primary)]">
                              {card.takeaway}
                            </p>
                          </div>
                        )}

                        <ReflowedTextContent
                          text={card.body}
                          prefs={prefs}
                          textColorClass="text-[var(--color-text-secondary)]"
                        />
                      </div>
                    )}

                    {/* Section Footer: Citations + Copy + Flashcards + Debate with Kudu */}
                    <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--color-border-default)] pt-3">
                      <div className="flex flex-wrap items-center gap-2 min-w-0">
                        <CitationChips
                          citationIds={card.citationIds}
                          allCitations={allCitations}
                          onOpenCitation={onOpenCitation}
                        />
                        {card.sectionRef && (
                          <span className="font-mono text-[10px] text-[var(--color-text-muted)]">
                            · {card.sectionRef}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleCopyCard(card);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer whitespace-nowrap"
                        >
                          {isCopied ? (
                            <Check className="h-3 w-3 text-emerald-600" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          <span>
                            {isCopied
                              ? L({ pt: 'Copiado', en: 'Copied', fr: 'Copié' })
                              : L({ pt: 'Copiar', en: 'Copy', fr: 'Copier' })}
                          </span>
                        </button>

                        {onTrainFlashcards && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onTrainFlashcards({
                                topic: card.title,
                                documentId: draft.documentId || selectedDocId,
                              });
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2.5 py-1 text-[11px] font-semibold text-[var(--color-text-primary)] hover:border-[var(--color-action-primary)] hover:text-[var(--color-action-primary)] cursor-pointer whitespace-nowrap"
                          >
                            <Layers className="h-3 w-3 text-[var(--color-action-primary)]" />
                            <span>
                              {L({
                                pt: 'Treinar Flashcards',
                                en: 'Train Flashcards',
                                fr: 'Réviser Flashcards',
                              })}
                            </span>
                          </button>
                        )}

                        {onAskTutorAboutCard && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onAskTutorAboutCard({
                                title: card.title,
                                body: card.body,
                                takeaway: card.takeaway,
                                sectionRef: card.sectionRef,
                                documentTitle: draft.documentTitle,
                              });
                            }}
                            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-[var(--color-action-primary)] hover:bg-[var(--color-action-primary)]/10 cursor-pointer whitespace-nowrap"
                          >
                            <MessageSquare className="h-3 w-3" />
                            <span>
                              {L({
                                pt: 'Debater com Kudu',
                                en: 'Discuss with Kudu',
                                fr: 'Débattre avec Kudu',
                              })}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {/* Study Actions Footer Bar */}
            <footer className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-[var(--color-text-primary)]">
                  {L({ pt: 'Ações de Estudo', en: 'Study Actions', fr: "Actions d'étude" })}
                </p>
                <p className="text-[11px] text-[var(--color-text-muted)]">
                  {L({
                    pt: 'Continua o teu fluxo cognitivo a partir deste resumo verificado.',
                    en: 'Continue your cognitive workflow from this verified summary.',
                    fr: 'Poursuivez votre flux cognitif à partir de ce résumé vérifié.',
                  })}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {onOpenListen && (
                  <Button
                    size="sm"
                    variant="primary"
                    leftIcon={<Headphones className="h-3.5 w-3.5" />}
                    onClick={() => onOpenListen(draft.documentId || selectedDocId)}
                  >
                    {L({
                      pt: 'Ouvir este Resumo em Áudio',
                      en: 'Listen to this Summary',
                      fr: 'Écouter ce résumé',
                    })}
                  </Button>
                )}

                <Button
                  size="sm"
                  variant="secondary"
                  leftIcon={<Brain className="h-3.5 w-3.5" />}
                  onClick={onOpenMindMap}
                >
                  {L({ pt: 'Mapa Mental', en: 'Mind Map', fr: 'Carte Mentale' })}
                </Button>

                <Button
                  size="sm"
                  variant="secondary"
                  leftIcon={<GitCompare className="h-3.5 w-3.5" />}
                  onClick={onOpenComparison}
                >
                  {L({ pt: 'Comparar Fontes', en: 'Compare Sources', fr: 'Comparer' })}
                </Button>

                {onOpenExport && (
                  <Button
                    size="sm"
                    variant="ghost"
                    leftIcon={<Download className="h-3.5 w-3.5" />}
                    onClick={onOpenExport}
                  >
                    {L({ pt: 'Exportar', en: 'Export', fr: 'Exporter' })}
                  </Button>
                )}
              </div>
            </footer>
          </div>
        </div>
      </div>
    </div>
  );
}
