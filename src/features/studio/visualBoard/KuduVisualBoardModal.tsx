import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioLines,
  BookOpen,
  Calculator,
  Compass,
  FileText,
  Lightbulb,
  Loader2,
  Minimize2,
  Pin,
  Presentation,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  Table2,
} from 'lucide-react';
import { KuduCompanion } from '@/src/components/kudu/KuduCompanion';
import { Button } from '@/src/components/ui/Button';
import { RichTutorText } from '@/src/components/ui/RichTutorText';
import { pickLocale } from '@/src/lib/i18n';
import { useKudu } from '@/src/lib/kudu/kuduContext';
import { useApp } from '@/src/stores/appContext';
import type {
  KuduVoiceVisualAid,
  LibraryDocument,
  SocraticIntent,
  StudioChatMessage,
  StudioCitation,
  StudioSession,
  TutorActionKind,
  TutorPedagogicalMode,
  UserProfile,
} from '@/src/types/contracts';
import { VisualAidCard } from './VisualAidCard';

type VisualBoardFilter = 'all' | KuduVoiceVisualAid['kind'];

interface KuduVisualBoardModalProps {
  open: boolean;
  onClose: () => void;
  session: StudioSession;
  linkedDocuments: LibraryDocument[];
  user: UserProfile | null;
  visualAids: KuduVoiceVisualAid[];
  pinnedAidIds: Set<string>;
  onPinMessage: (msg: StudioChatMessage) => void;
  onRemovePinnedAid: (aidId: string) => void;
  draft: string;
  onChangeDraft: (val: string) => void;
  isAsking: boolean;
  streamingUserPrompt?: string | null;
  streamingTutorText?: string;
  streamingStage?: string | null;
  onStopStreaming?: (openEditorAfterStop?: boolean) => void;
  onAsk: (params: {
    message: string;
    actionKind?: TutorActionKind;
    pedagogicalMode?: TutorPedagogicalMode;
    oneOffSocratic?: boolean;
    socraticIntent?: SocraticIntent;
  }) => Promise<void>;
  onChangeTutorMode?: (mode: TutorPedagogicalMode) => Promise<void>;
  isSwitchingTutorMode?: boolean;
  onOpenCitation: (citation: StudioCitation) => void;
  onSwitchToVoice?: () => void;
}

export function KuduVisualBoardModal({
  open,
  onClose,
  session,
  linkedDocuments,
  user,
  visualAids,
  pinnedAidIds,
  onPinMessage,
  onRemovePinnedAid,
  draft,
  onChangeDraft,
  isAsking,
  streamingUserPrompt,
  streamingTutorText = '',
  streamingStage,
  onStopStreaming,
  onAsk,
  onChangeTutorMode,
  isSwitchingTutorMode = false,
  onOpenCitation,
  onSwitchToVoice,
}: KuduVisualBoardModalProps) {
  const { t, locale } = useApp();
  const { activeDefinition: kuduDef, emitEvent: emitKuduEvent } = useKudu();
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  const [activeFilter, setActiveFilter] = useState<VisualBoardFilter>('all');
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const tutorMode: TutorPedagogicalMode = session.socraticState?.mode ?? 'normal';
  const isSocraticMode = tutorMode === 'socratic';

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [open, session.messages.length, isAsking, streamingTutorText]);

  const countsByKind = useMemo(() => {
    const counts = { all: visualAids.length, formula: 0, example: 0, concept: 0, citation: 0 };
    for (const aid of visualAids) {
      counts[aid.kind] += 1;
    }
    return counts;
  }, [visualAids]);

  const filteredAids = useMemo(() => {
    if (activeFilter === 'all') return visualAids;
    return visualAids.filter((aid) => aid.kind === activeFilter);
  }, [activeFilter, visualAids]);

  const quickBoardPrompts = useMemo<
    Array<{
      id: string;
      label: string;
      icon: React.ReactNode;
      prompt: string;
      actionKind: TutorActionKind;
      requiresSources?: boolean;
    }>
  >(
    () => [
      {
        id: 'formula',
        label: L({
          pt: 'Fórmula / Modelo',
          en: 'Formula / Model',
          fr: 'Formule / Modèle',
        }),
        icon: <Calculator className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />,
        prompt: L({
          pt: 'Apresenta a fórmula, relação matemática ou modelo estrutural principal do tema actual passo a passo, explicando cada variável de forma clara para o Quadro Visual.',
          ptPT: 'Apresenta a fórmula, relação matemática ou modelo estrutural principal do tema atual passo a passo, explicando cada variável de forma clara para o Quadro Visual.',
          en: 'Present the core formula, mathematical relationship, or structural model of the current topic step by step, clearly defining each variable for the Visual Board.',
          fr: 'Présente la formule, la relation mathématique ou le modèle structurel principal du sujet actuel étape par étape, en définissant chaque variable pour le Tableau visuel.',
        }),
        actionKind: 'chat',
      },
      {
        id: 'projection',
        label: L({
          pt: 'Tabela / Projecção',
          ptPT: 'Tabela / Projeção',
          en: 'Table / Projection',
          fr: 'Tableau / Projection',
        }),
        icon: <Table2 className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />,
        prompt: L({
          pt: 'Constrói uma tabela comparativa ou projecção de cenários estruturada em Markdown para organizar os dados e variáveis principais deste estudo.',
          ptPT: 'Constrói uma tabela comparativa ou projeção de cenários estruturada em Markdown para organizar os dados e variáveis principais deste estudo.',
          en: 'Build a structured Markdown comparison table or scenario projection organizing the key data and variables of this study.',
          fr: 'Construis un tableau comparatif ou une projection de scénarios structurée en Markdown pour organiser les données et variables clés de cette étude.',
        }),
        actionKind: 'compare',
      },
      {
        id: 'example',
        label: L({
          pt: 'Exemplo Prático',
          en: 'Practical Example',
          fr: 'Exemple pratique',
        }),
        icon: <Lightbulb className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />,
        prompt: L({
          pt: 'Apresenta um exemplo prático aplicado com dados concretos e resolução comentada para ilustrar o conceito no Quadro Visual.',
          en: 'Provide an applied practical example with concrete data and a walkthrough solution to illustrate the concept on the Visual Board.',
          fr: 'Présente un exemple pratique appliqué avec des données concrètes et une résolution commentée pour illustrer le concept sur le Tableau visuel.',
        }),
        actionKind: 'example',
      },
      {
        id: 'citation',
        label: L({
          pt: 'Passagem da Fonte',
          en: 'Source Passage',
          fr: 'Passage de la source',
        }),
        icon: <BookOpen className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />,
        prompt: L({
          pt: 'Identifica as passagens mais relevantes nos documentos vinculados da Smart Library sobre este tema e cita exactamente as secções e páginas.',
          ptPT: 'Identifica as passagens mais relevantes nos documentos vinculados da Smart Library sobre este tema e cita exatamente as secções e páginas.',
          en: 'Identify the most relevant passages in the linked Smart Library documents on this topic and cite the exact sections and pages.',
          fr: 'Identifie les passages les plus pertinents dans les documents liés de la Smart Library sur ce sujet et cite exactement les sections et pages.',
        }),
        actionKind: 'summarize',
        requiresSources: true,
      },
    ],
    [locale],
  );

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned || isAsking) return;
    emitKuduEvent({
      type: 'tutor_question_submitted',
      source: 'KuduVisualBoardModal',
      isSocratic: isSocraticMode,
    });
    onChangeDraft('');
    await onAsk({
      message: cleaned,
      actionKind: 'chat',
    });
  };

  const userFallbackLabel = L({ pt: 'Tu', en: 'You', fr: 'Vous' });
  const pageAbbrev = L({ pt: 'Pág.', en: 'p.', fr: 'p.' });

  const filterItems: Array<{ id: VisualBoardFilter; label: string }> = [
    { id: 'all', label: L({ pt: 'Tudo', en: 'All', fr: 'Tout' }) },
    { id: 'formula', label: L({ pt: 'Fórmulas', en: 'Formulas', fr: 'Formules' }) },
    {
      id: 'example',
      label: L({
        pt: 'Projecções & Exemplos',
        ptPT: 'Projeções & Exemplos',
        en: 'Projections & Examples',
        fr: 'Projections & Exemples',
      }),
    },
    { id: 'concept', label: L({ pt: 'Conceitos', en: 'Concepts', fr: 'Concepts' }) },
    { id: 'citation', label: L({ pt: 'Citações', en: 'Citations', fr: 'Citations' }) },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={L({
        pt: 'Quadro Visual Sincronizado — Tutor Kudu',
        en: 'Synchronized Visual Board — Tutor Kudu',
        fr: 'Tableau visuel synchronisé — Tutor Kudu',
      })}
      className="fixed inset-0 z-50 flex flex-col bg-[var(--color-bg-canvas)] text-[var(--color-text-primary)]"
    >
      {/* Top Deep Navy Bar */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[var(--color-border-default)] bg-[var(--color-bg-navy)] px-4 sm:px-5 text-white">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#006591] text-white">
            <Presentation className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-bold text-white">
              {L({
                pt: 'Quadro Visual Sincronizado · Tutor Kudu',
                en: 'Synchronized Visual Board · Tutor Kudu',
                fr: 'Tableau visuel synchronisé · Tutor Kudu',
              })}
            </h2>
            <p className="truncate text-[11px] text-slate-300">
              {linkedDocuments.length > 0
                ? L({
                    pt: `Chat de texto e Kudu Voice sincronizados · ${linkedDocuments.length} fonte(s) vinculada(s)`,
                    en: `Synced across Text Chat & Kudu Voice · ${linkedDocuments.length} linked source(s)`,
                    fr: `Synchronisé entre Chat texte et Kudu Voice · ${linkedDocuments.length} source(s) liée(s)`,
                  })
                : L({
                    pt: 'Chat de texto e Kudu Voice sincronizados · Fórmulas, tabelas, projecções e citações',
                    ptPT: 'Chat de texto e Kudu Voice sincronizados · Fórmulas, tabelas, projeções e citações',
                    en: 'Synced across Text Chat & Kudu Voice · Formulas, tables, projections & citations',
                    fr: 'Synchronisé entre Chat texte et Kudu Voice · Formules, tableaux, projections et citations',
                  })}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {onSwitchToVoice && (
            <button
              type="button"
              onClick={onSwitchToVoice}
              title={t('voice.openVoice')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-white/20 transition-colors cursor-pointer whitespace-nowrap"
            >
              <AudioLines className="h-3.5 w-3.5 text-[#39B8FD]" />
              <span className="hidden sm:inline">{t('voice.title')}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Minimize2 className="h-3.5 w-3.5" />
            <span>
              {L({
                pt: 'Minimizar',
                en: 'Minimize',
                fr: 'Réduire',
              })}
            </span>
          </button>
        </div>
      </header>

      {/* 2-Zone Body: Left Visual Board (60%) + Right Tutor Kudu Interactive Text Deck (40%) */}
      <div className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12 overflow-hidden">
        {/* Left Zone: Synchronized Visual Board */}
        <section className="lg:col-span-7 flex min-h-0 flex-col border-b lg:border-b-0 lg:border-r border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] overflow-y-auto p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-[var(--color-text-primary)]">
                {L({
                  pt: 'Área de Manipulação e Apoio Visual',
                  en: 'Visual Manipulation & Study Board',
                  fr: 'Espace de manipulation et support visuel',
                })}
              </h3>
              <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
                {L({
                  pt: 'Fórmulas, tabelas, projecções, exemplos e passagens citadas do chat de texto e do Kudu Voice surgem aqui automaticamente.',
                  ptPT: 'Fórmulas, tabelas, projeções, exemplos e passagens citadas do chat de texto e do Kudu Voice surgem aqui automaticamente.',
                  en: 'Formulas, tables, projections, examples, and cited passages from both text chat and Kudu Voice appear here automatically.',
                  fr: 'Les formules, tableaux, projections, exemples et passages cités du chat texte et de Kudu Voice apparaissent ici automatiquement.',
                })}
              </p>
            </div>

            {user?.safetyProfile?.minorSafeMode && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-status-success)]">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>
                  {L({
                    pt: 'Modo Seguro Activo',
                    ptPT: 'Modo Seguro Ativo',
                    en: 'Safe Mode Active',
                    fr: 'Mode sécurisé actif',
                  })}
                </span>
              </span>
            )}
          </div>

          {/* Linked Smart Library Sources Strip */}
          {linkedDocuments.length > 0 && (
            <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[var(--color-text-primary)]">
                <span>
                  {L({
                    pt: `Fontes da Smart Library em contexto (${linkedDocuments.length})`,
                    en: `Smart Library sources in context (${linkedDocuments.length})`,
                    fr: `Sources Smart Library en contexte (${linkedDocuments.length})`,
                  })}
                </span>
                <span className="text-[11px] font-normal text-[var(--color-text-muted)]">
                  {L({
                    pt: 'Citações clicáveis',
                    en: 'Clickable citations',
                    fr: 'Citations cliquables',
                  })}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {linkedDocuments.map((doc) => (
                  <span
                    key={doc.id}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2.5 py-1 text-[11px] text-[var(--color-text-secondary)]"
                  >
                    <FileText className="h-3 w-3 text-[var(--color-action-primary)]" />
                    <span className="truncate max-w-[200px]">{doc.title}</span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Quick Visual Projection Prompts */}
          <div className="space-y-2">
            <p className="text-[11px] font-semibold text-[var(--color-text-secondary)]">
              {L({
                pt: 'Projectar rapidamente com o Tutor Kudu:',
                ptPT: 'Projetar rapidamente com o Tutor Kudu:',
                en: 'Quickly project with Tutor Kudu:',
                fr: 'Projeter rapidement avec Tutor Kudu :',
              })}
            </p>
            <div className="flex flex-wrap gap-2">
              {quickBoardPrompts
                .filter((item) => !item.requiresSources || linkedDocuments.length > 0)
                .map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    disabled={isAsking}
                    onClick={() => void onAsk({ message: item.prompt, actionKind: item.actionKind })}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--color-text-primary)] hover:border-[var(--color-action-primary)] hover:text-[var(--color-action-primary)] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                ))}
            </div>
          </div>

          {/* Filter Bar */}
          {visualAids.length > 0 && (
            <div
              role="tablist"
              aria-label={L({
                pt: 'Filtrar cartões do quadro visual',
                en: 'Filter visual board cards',
                fr: 'Filtrer les cartes du tableau visuel',
              })}
              className="flex flex-wrap items-center gap-1 border-b border-[var(--color-border-default)] pb-2"
            >
              {filterItems.map((tab) => {
                const count = countsByKind[tab.id];
                const isActive = activeFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveFilter(tab.id)}
                    className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      isActive
                        ? 'bg-[var(--color-bg-navy)] text-white'
                        : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)]'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`font-mono text-[10px] tabular-nums ${
                        isActive ? 'text-slate-300' : 'text-[var(--color-text-muted)]'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Live Synchronized Visual Cards Feed */}
          {filteredAids.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)]/50 p-10 text-center">
              <Sparkles className="h-7 w-7 text-[var(--color-action-primary)]" />
              <p className="mt-3 text-sm font-semibold text-[var(--color-text-primary)]">
                {visualAids.length === 0
                  ? L({
                      pt: 'Quadro pronto para fórmulas, projecções e evidências',
                      ptPT: 'Quadro pronto para fórmulas, projeções e evidências',
                      en: 'Board ready for formulas, projections, and evidence',
                      fr: 'Tableau prêt pour les formules, projections et preuves',
                    })
                  : L({
                      pt: 'Ainda não há cartões nesta categoria',
                      en: 'No cards in this category yet',
                      fr: 'Aucune carte dans cette catégorie pour le moment',
                    })}
              </p>
              <p className="mt-1 max-w-md text-xs leading-relaxed text-[var(--color-text-secondary)]">
                {L({
                  pt: 'Escreva ao Tutor Kudu à direita ou use um dos atalhos acima para pedir fórmulas, tabelas comparativas, projecções ou passagens citadas — também pode fixar qualquer resposta do chat no quadro.',
                  ptPT: 'Escreva ao Tutor Kudu à direita ou use um dos atalhos acima para pedir fórmulas, tabelas comparativas, projeções ou passagens citadas — também pode fixar qualquer resposta do chat no quadro.',
                  en: 'Write to Tutor Kudu on the right or use one of the shortcuts above to request formulas, comparison tables, projections, or cited passages — you can also pin any chat reply onto the board.',
                  fr: 'Écrivez à Tutor Kudu à droite ou utilisez l’un des raccourcis ci-dessus pour demander des formules, tableaux comparatifs, projections ou passages cités — vous pouvez aussi épingler toute réponse du chat.',
                })}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredAids.map((aid) => (
                <VisualAidCard
                  key={aid.id}
                  aid={aid}
                  isPinned={pinnedAidIds.has(aid.id)}
                  onRemovePin={onRemovePinnedAid}
                  onOpenCitation={(cit) => {
                    onClose();
                    onOpenCitation(cit);
                  }}
                />
              ))}
            </div>
          )}
        </section>

        {/* Right Zone: Interactive Tutor Kudu Text Chat Deck */}
        <section className="lg:col-span-5 flex min-h-0 flex-col bg-[var(--color-bg-surface)]">
          {/* Tutor Header & Pedagogical Mode Strip */}
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-4 py-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <KuduCompanion size="sm" surface="visual_board_deck" />
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-[var(--color-text-primary)]">
                  {t('tutor.title')}
                </p>
                <p className="truncate text-[11px] text-[var(--color-text-secondary)]">
                  {kuduDef.shortCaption[locale] ?? kuduDef.shortCaption['pt-AO']}
                </p>
              </div>
            </div>

            {onChangeTutorMode && (
              <div className="inline-flex rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] p-0.5">
                <button
                  type="button"
                  disabled={isSwitchingTutorMode || isAsking}
                  onClick={() => void onChangeTutorMode('normal')}
                  className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
                    !isSocraticMode
                      ? 'bg-[var(--color-bg-navy)] text-white'
                      : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                  }`}
                >
                  {t('tutor.modeNormal')}
                </button>
                <button
                  type="button"
                  disabled={isSwitchingTutorMode || isAsking}
                  onClick={() => void onChangeTutorMode('socratic')}
                  className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
                    isSocraticMode
                      ? 'bg-[var(--color-action-primary)] text-white'
                      : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                  }`}
                >
                  <Compass className="h-3 w-3 shrink-0" />
                  <span>{t('tutor.modeSocratic')}</span>
                </button>
              </div>
            )}
          </div>

          {/* Synchronized Text Conversation Stream */}
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 space-y-3.5">
            {session.messages.length === 0 && !isAsking ? (
              <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4 text-xs leading-relaxed text-[var(--color-text-secondary)]">
                <p className="font-semibold text-[var(--color-text-primary)]">
                  {L({
                    pt: 'Conversa de texto sincronizada com o Quadro Visual',
                    en: 'Text conversation synced with the Visual Board',
                    fr: 'Conversation texte synchronisée avec le Tableau visuel',
                  })}
                </p>
                <p className="mt-1">
                  {L({
                    pt: 'Peça ao Tutor Kudu para calcular, comparar cenários, criar tabelas, derivar fórmulas ou explicar passagens das suas fontes.',
                    en: 'Ask Tutor Kudu to calculate, compare scenarios, build tables, derive formulas, or explain passages from your sources.',
                    fr: 'Demandez à Tutor Kudu de calculer, comparer des scénarios, créer des tableaux, dériver des formules ou expliquer des passages de vos sources.',
                  })}
                </p>
              </div>
            ) : (
              session.messages.map((msg) => {
                const isUser = msg.role === 'user';
                const isAlreadyPinned = pinnedAidIds.has(`pinned_${msg.id}`);
                return (
                  <div key={msg.id} className={isUser ? 'flex flex-col items-end' : 'space-y-1.5'}>
                    <div
                      className={`rounded-xl px-3.5 py-2.5 text-xs leading-relaxed break-words ${
                        isUser
                          ? 'max-w-[90%] bg-[var(--color-bg-navy)] text-white whitespace-pre-wrap'
                          : 'w-full border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] text-[var(--color-text-primary)]'
                      }`}
                    >
                      <p className="mb-1 text-[10px] font-semibold opacity-75">
                        {isUser ? user?.name?.split(' ')[0] || userFallbackLabel : t('tutor.title')}
                      </p>
                      {isUser ? msg.content : <RichTutorText text={msg.content} />}
                    </div>

                    {!isUser && (
                      <div className="flex flex-wrap items-center justify-between gap-2 px-0.5">
                        <div className="flex flex-wrap gap-1.5">
                          {msg.citations.slice(0, 3).map((cit, idx) => (
                            <button
                              key={cit.id}
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenCitation(cit);
                              }}
                              className="inline-flex items-center gap-1 rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--color-action-primary)] hover:border-[var(--color-action-primary)] cursor-pointer"
                            >
                              <BookOpen className="h-2.5 w-2.5" />
                              <span className="truncate max-w-[120px]">[C{idx + 1}]</span>
                              <span className="font-mono text-[var(--color-text-muted)]">
                                {pageAbbrev} {cit.pageNumber}
                              </span>
                            </button>
                          ))}
                        </div>

                        <button
                          type="button"
                          onClick={() => onPinMessage(msg)}
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                            isAlreadyPinned
                              ? 'text-[var(--color-action-primary)]'
                              : 'text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-action-primary)]'
                          }`}
                        >
                          <Pin className="h-2.5 w-2.5" />
                          <span>
                            {isAlreadyPinned
                              ? L({ pt: 'No quadro', en: 'On board', fr: 'Sur le tableau' })
                              : L({
                                  pt: 'Fixar no quadro',
                                  en: 'Pin to board',
                                  fr: 'Épingler au tableau',
                                })}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}

            {/* Real-time Streaming Bubble */}
            {isAsking && (
              <div className="space-y-2.5">
                {streamingUserPrompt && (
                  <div className="flex flex-col items-end">
                    <div className="max-w-[90%] rounded-xl bg-[var(--color-bg-navy)] px-3.5 py-2.5 text-xs leading-relaxed text-white whitespace-pre-wrap">
                      {streamingUserPrompt}
                    </div>
                  </div>
                )}

                <div className="rounded-xl border border-[var(--color-action-primary)]/40 bg-[var(--color-bg-subtle)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--color-text-primary)] space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[10px] text-[var(--color-action-primary)]">
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      <span>{streamingStage || `${t('tutor.title')} · ${t('tutor.realtime')}`}</span>
                    </span>
                    {onStopStreaming && (
                      <button
                        type="button"
                        onClick={() => onStopStreaming(false)}
                        className="inline-flex items-center gap-1 rounded border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-status-error)] cursor-pointer"
                      >
                        <Square className="h-2.5 w-2.5 fill-current" />
                        <span>{L({ pt: 'Parar', en: 'Stop', fr: 'Arrêter' })}</span>
                      </button>
                    )}
                  </div>
                  {streamingTutorText ? (
                    <RichTutorText text={streamingTutorText} streaming />
                  ) : (
                    <div className="space-y-1.5 py-1">
                      <div className="h-2.5 w-4/5 animate-pulse rounded bg-[var(--color-bg-container)]" />
                      <div className="h-2.5 w-3/5 animate-pulse rounded bg-[var(--color-bg-container)]" />
                    </div>
                  )}
                </div>
              </div>
            )}

            <div ref={chatEndRef} />
          </div>

          {/* Direct Text Composer */}
          <form
            onSubmit={handleSubmit}
            className="shrink-0 border-t border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-3"
          >
            <label htmlFor="kudu-visual-board-input" className="sr-only">
              {L({
                pt: 'Perguntar ao Tutor Kudu no Quadro Visual',
                en: 'Ask Tutor Kudu on the Visual Board',
                fr: 'Demander à Tutor Kudu sur le Tableau visuel',
              })}
            </label>
            <div className="flex items-end gap-2">
              <textarea
                id="kudu-visual-board-input"
                rows={2}
                value={draft}
                onChange={(e) => onChangeDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    if (draft.trim() && !isAsking) {
                      void handleSubmit(e);
                    }
                  }
                }}
                placeholder={L({
                  pt: 'Peça uma fórmula, tabela, projecção ou explicação com fontes...',
                  ptPT: 'Peça uma fórmula, tabela, projeção ou explicação com fontes...',
                  en: 'Ask for a formula, table, projection, or source-grounded explanation...',
                  fr: 'Demandez une formule, un tableau, une projection ou une explication sourcée...',
                })}
                className="flex-1 resize-none rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 py-2 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
              />
              <Button
                type="submit"
                size="sm"
                variant="primary"
                disabled={!draft.trim() || isAsking}
                aria-label={t('tutor.send')}
                className="h-10 px-3"
              >
                <Send className="h-3.5 w-3.5" />
              </Button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
