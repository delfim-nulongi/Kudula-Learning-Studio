import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AudioLines,
  BookmarkPlus,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  Coffee,
  Compass,
  Edit3,
  FileCheck2,
  HelpCircle,
  Lightbulb,
  Loader2,
  Maximize2,
  MessageSquare,
  Mic,
  Minimize2,
  PanelRightClose,
  Presentation,
  Save,
  ScrollText,
  Send,
  ShieldCheck,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import { KuduCompanion } from '@/src/components/kudu/KuduCompanion';
import { Button } from '@/src/components/ui/Button';
import { RichTutorText } from '@/src/components/ui/RichTutorText';
import { kudulaApi, KudulaApiError } from '@/src/lib/api/client';
import { useCommercial } from '@/src/lib/commercial/commercialContext';
import { pickLocale } from '@/src/lib/i18n';
import { useKudu } from '@/src/lib/kudu/kuduContext';
import { useApp } from '@/src/stores/appContext';
import type {
  ExamModeKind,
  ExamModeLaunchPayload,
  KuduVoiceMode,
  KuduVoiceVisualAid,
  LibraryDocument,
  SocraticIntent,
  SocraticLearningSynthesis,
  SocraticObservedEvidence,
  StudioChatMessage,
  StudioCitation,
  StudioSession,
  TutorActionKind,
  TutorDockState,
  TutorPedagogicalMode,
  UserProfile,
} from '@/src/types/contracts';
import { ExamGeneratedMaterialView } from './examMode/ExamGeneratedMaterialView';
import {
  loadExamMaterialsForDocument,
  saveExamMaterialToLocalCache,
  type ExamModeDocCache,
} from './examMode/examModeStorage';
import { KuduVoiceExperience } from './voice/KuduVoiceExperience';

interface TutorKuduPanelProps {
  dockState: TutorDockState;
  onChangeDockState: (state: TutorDockState) => void;
  session: StudioSession;
  linkedDocuments: LibraryDocument[];
  user: UserProfile | null;
  draft: string;
  onChangeDraft: (val: string) => void;
  isAsking: boolean;
  streamingUserPrompt?: string | null;
  streamingTutorText?: string;
  streamingStage?: string | null;
  onStopStreaming?: (openEditorAfterStop?: boolean) => void;
  editingMessageId?: string | null;
  onChangeEditingMessageId?: (msgId: string | null) => void;
  onUpdateMessage?: (messageId: string, content: string) => Promise<void>;
  isGeneratingProposal: boolean;
  onAsk: (params: {
    message: string;
    actionKind?: TutorActionKind;
    pedagogicalMode?: TutorPedagogicalMode;
    oneOffSocratic?: boolean;
    socraticIntent?: SocraticIntent;
  }) => Promise<void>;
  onChangeTutorMode?: (mode: TutorPedagogicalMode) => Promise<void>;
  isSwitchingTutorMode?: boolean;
  onCompleteSocraticSession?: (input?: {
    studentConclusion?: string;
    switchToNormal?: boolean;
  }) => Promise<void>;
  isCompletingSocratic?: boolean;
  onOpenCitation: (citation: StudioCitation) => void;
  onSaveMessageArtifact: (message: StudioChatMessage) => Promise<void>;
  onGenerateProgram: () => Promise<void>;
  onGenerateOverview: () => Promise<void>;
  workspaceId?: string;
  activeTab?: string;
  activeDocument?: LibraryDocument | null;
  voiceOpen?: boolean;
  voiceLaunchSignal?: number;
  voiceLaunchMode?: KuduVoiceMode | null;
  onToggleVoice?: (open: boolean) => void;
  onSessionSynced?: (session: StudioSession) => void;
  visualAidsCount?: number;
  sharedVisualAids?: KuduVoiceVisualAid[];
  pinnedMessageIds?: Set<string>;
  onOpenVisualBoard?: () => void;
  onPinMessageToVisualBoard?: (message: StudioChatMessage) => void;
  onVoiceVisualAidsChange?: (aids: KuduVoiceVisualAid[]) => void;
  allReadyDocuments?: LibraryDocument[];
  pendingExamLaunch?: ExamModeLaunchPayload | null;
  onConsumePendingExamLaunch?: () => void;
}

function formatMessageTime(iso: string, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale, {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

/**
 * SCR-26 — Split-View Tutor Kudu Dock (Expanded / Compact / Collapsed)
 * Supports real-time token-by-token SSE streaming, Stop / Take-Over-to-Edit while streaming,
 * live inline editing of any Tutor Kudu answer, clickable Citation Badges jumping straight
 * into SCR-12 Reading Workspace, artifact saving, and pedagogical quick actions.
 */
export function TutorKuduPanel({
  dockState,
  onChangeDockState,
  session,
  linkedDocuments,
  user,
  draft,
  onChangeDraft,
  isAsking,
  streamingUserPrompt,
  streamingTutorText = '',
  streamingStage,
  onStopStreaming,
  editingMessageId,
  onChangeEditingMessageId,
  onUpdateMessage,
  isGeneratingProposal,
  onAsk,
  onChangeTutorMode,
  isSwitchingTutorMode = false,
  onCompleteSocraticSession,
  isCompletingSocratic = false,
  onOpenCitation,
  onSaveMessageArtifact,
  onGenerateProgram,
  onGenerateOverview,
  workspaceId,
  activeTab = 'overview',
  activeDocument = null,
  voiceOpen = false,
  voiceLaunchSignal = 0,
  voiceLaunchMode = null,
  onToggleVoice,
  onSessionSynced,
  visualAidsCount = 0,
  sharedVisualAids,
  pinnedMessageIds,
  onOpenVisualBoard,
  onPinMessageToVisualBoard,
  onVoiceVisualAidsChange,
  allReadyDocuments = [],
  pendingExamLaunch = null,
  onConsumePendingExamLaunch,
}: TutorKuduPanelProps) {
  const { t, locale, pushToast } = useApp();
  const { openCheckoutModal, refreshBillingStatus } = useCommercial();
  const { snapshot: kuduSnapshot, activeDefinition: kuduDef, emitEvent: emitKuduEvent } = useKudu();
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const [localEditId, setLocalEditId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [oneOffSocraticArmed, setOneOffSocraticArmed] = useState(false);
  const [finishPanelOpen, setFinishPanelOpen] = useState(false);
  const [studentConclusionDraft, setStudentConclusionDraft] = useState('');
  const [switchToNormalOnFinish, setSwitchToNormalOnFinish] = useState(false);
  const [localVoiceLaunchMode, setLocalVoiceLaunchMode] = useState<KuduVoiceMode | null>(null);
  const [localVoiceLaunchSignal, setLocalVoiceLaunchSignal] = useState(0);

  // Exam Mode ("Material Gerado") sub-tab state — preserves Chat history intact
  const [panelSubTab, setPanelSubTab] = useState<'chat' | 'generated'>('chat');
  const [examMode, setExamMode] = useState<ExamModeKind>('qa_20');
  const [materialsByMode, setMaterialsByMode] = useState<ExamModeDocCache>(() =>
    loadExamMaterialsForDocument(activeDocument?.id),
  );
  const [examLoadingMode, setExamLoadingMode] = useState<ExamModeKind | null>(null);
  const [examError, setExamError] = useState<string | null>(null);
  const [examDraftText, setExamDraftText] = useState('');
  const [examDraftDocId, setExamDraftDocId] = useState('');
  const [examInputMethod, setExamInputMethod] = useState<'paste' | 'pdf'>('paste');

  const resolvedExamDoc = activeDocument ?? linkedDocuments[0] ?? null;
  const examCachedCount = Object.keys(materialsByMode).length;

  useEffect(() => {
    setMaterialsByMode(loadExamMaterialsForDocument(resolvedExamDoc?.id));
    setExamError(null);
  }, [resolvedExamDoc?.id]);

  const handleGenerateExamMode = useCallback(
    async (
      mode: ExamModeKind,
      overrides?: {
        documentId?: string;
        examQuestionsText?: string;
        examDocumentId?: string;
      },
    ) => {
      const targetDocId = overrides?.documentId ?? resolvedExamDoc?.id;
      if (!workspaceId || !targetDocId) {
        setExamError('Seleciona primeiro um documento pronto na tua sessão.');
        return;
      }

      setPanelSubTab('generated');
      setExamMode(mode);
      setExamError(null);
      setExamLoadingMode(mode);

      try {
        const res = await kudulaApi.generateExamMode(workspaceId, {
          mode,
          documentId: targetDocId,
          examQuestionsText: overrides?.examQuestionsText,
          examDocumentId: overrides?.examDocumentId,
        });
        const generated = res.data;
        const updatedCache = saveExamMaterialToLocalCache(generated);
        setMaterialsByMode(updatedCache);
        void refreshBillingStatus();
        pushToast({
          tone: 'success',
          title: 'Material de exame gerado',
          description: 'Guardado offline neste dispositivo com citações [C1] verificadas.',
        });
      } catch (err) {
        if (err instanceof KudulaApiError && err.problem.status === 402) {
          openCheckoutModal({
            planId: 'exam_pass_7d',
            reason: err.problem.detail,
          });
        }
        const msg =
          err instanceof Error
            ? err.message
            : 'Não foi possível concluir a geração do Modo Exame. Tenta novamente.';
        setExamError(msg);
      } finally {
        setExamLoadingMode(null);
      }
    },
    [openCheckoutModal, pushToast, refreshBillingStatus, resolvedExamDoc?.id, workspaceId],
  );

  // Auto-trigger Exam Mode when launched from Dashboard Quick Action Cards
  useEffect(() => {
    if (!pendingExamLaunch || !workspaceId) return;
    const payload = pendingExamLaunch;
    onConsumePendingExamLaunch?.();
    if (onToggleVoice && voiceOpen) {
      onToggleVoice(false);
    }
    setPanelSubTab('generated');
    setExamMode(payload.mode);
    if (payload.examQuestionsText) {
      setExamInputMethod('paste');
      setExamDraftText(payload.examQuestionsText);
    }
    if (payload.examDocumentId) {
      setExamInputMethod('pdf');
      setExamDraftDocId(payload.examDocumentId);
    }
    void handleGenerateExamMode(payload.mode, {
      documentId: payload.documentId,
      examQuestionsText: payload.examQuestionsText,
      examDocumentId: payload.examDocumentId,
    });
  }, [
    handleGenerateExamMode,
    onConsumePendingExamLaunch,
    onToggleVoice,
    pendingExamLaunch,
    voiceOpen,
    workspaceId,
  ]);

  const handleQuickExamChip = (mode: ExamModeKind) => {
    setPanelSubTab('generated');
    setExamMode(mode);
    setExamError(null);

    if (mode === 'solve_exam') {
      const trimmedDraft = draft.trim();
      if (trimmedDraft.length >= 12) {
        setExamInputMethod('paste');
        setExamDraftText(trimmedDraft);
        onChangeDraft('');
        void handleGenerateExamMode('solve_exam', { examQuestionsText: trimmedDraft });
      }
      return;
    }

    void handleGenerateExamMode(mode);
  };

  const tutorMode: TutorPedagogicalMode = session.socraticState?.mode ?? 'normal';
  const isSocraticMode = tutorMode === 'socratic';
  const isKuduResting = kuduSnapshot.currentState === 'RESTING_ZEN';
  const currentHintLevel = session.socraticState?.currentHintLevel ?? 0;
  const maxHintLevels = 4;
  const hasSocraticActivity =
    (session.socraticState?.turnCount ?? 0) > 0 ||
    session.messages.some((m) => m.socraticMeta?.mode === 'socratic' && !m.socraticMeta?.summaryId);

  const summaryById = useMemo(() => {
    const map = new Map<string, SocraticLearningSynthesis>();
    for (const item of session.socraticSummaries ?? []) {
      map.set(item.id, item);
    }
    return map;
  }, [session.socraticSummaries]);

  useEffect(() => {
    if (isSocraticMode) {
      setOneOffSocraticArmed(false);
      emitKuduEvent({
        type: 'tutor_socratic_activated',
        source: 'TutorKuduPanel',
        isSocratic: true,
      });
    } else {
      setFinishPanelOpen(false);
    }
  }, [emitKuduEvent, isSocraticMode]);

  const pedagogicalPrompts = useMemo<
    Array<{ id: string; label: string; prompt: string; actionKind: TutorActionKind }>
  >(
    () => [
      {
        id: 'summarize',
        label: pickLocale(locale, {
          pt: 'Resumir fonte',
          en: 'Summarize source',
          fr: 'Résumer la source',
        }),
        prompt: pickLocale(locale, {
          pt: 'Faz um resumo estruturado dos principais conceitos das fontes ligadas.',
          en: 'Create a structured summary of the core concepts from the linked sources.',
          fr: 'Fais un résumé structuré des concepts principaux des sources liées.',
        }),
        actionKind: 'summarize',
      },
      {
        id: 'simplify',
        label: pickLocale(locale, {
          pt: 'Explicar mais simples',
          en: 'Explain simpler',
          fr: 'Expliquer plus simplement',
        }),
        prompt: pickLocale(locale, {
          pt: 'Explica o conceito central deste material de forma mais simples e passo a passo.',
          en: 'Explain the central concept of this material more simply and step by step.',
          fr: 'Explique le concept central de ce support plus simplement et étape par étape.',
        }),
        actionKind: 'simplify',
      },
      {
        id: 'example',
        label: pickLocale(locale, {
          pt: 'Dar exemplos',
          en: 'Give examples',
          fr: 'Donner des exemples',
        }),
        prompt: pickLocale(locale, {
          pt: 'Apresenta exemplos práticos para ilustrar as ideias principais da fonte activa.',
          en: 'Provide practical examples to illustrate the main ideas from the active source.',
          fr: 'Présente des exemples pratiques pour illustrer les idées principales de la source active.',
        }),
        actionKind: 'example',
      },
      {
        id: 'exercise',
        label: pickLocale(locale, {
          pt: 'Criar exercícios',
          en: 'Create exercises',
          fr: 'Créer des exercices',
        }),
        prompt: pickLocale(locale, {
          pt: 'Cria 3 exercícios práticos baseados nos documentos ligados para testar o que aprendi.',
          en: 'Create 3 practical exercises based on the linked documents to test what I learned.',
          fr: 'Crée 3 exercices pratiques basés sur les documents liés pour tester ce que j’ai appris.',
        }),
        actionKind: 'exercise',
      },
    ],
    [locale],
  );

  const activeEditId = editingMessageId !== undefined ? editingMessageId : localEditId;
  const setActiveEditId = (id: string | null) => {
    if (onChangeEditingMessageId) {
      onChangeEditingMessageId(id);
    } else {
      setLocalEditId(id);
    }
  };

  // Populate edit draft automatically when editingMessageId switches to a message
  useEffect(() => {
    if (!activeEditId) {
      setEditDraft('');
      return;
    }
    const target = session.messages.find((m) => m.id === activeEditId);
    if (target) {
      setEditDraft(target.content);
    }
  }, [activeEditId, session.messages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [session.messages.length, isAsking, streamingTutorText]);

  const latestTutorMsg = [...session.messages].reverse().find((m) => m.role === 'tutor');

  if (dockState === 'collapsed') {
    return (
      <div className="hidden xl:flex shrink-0 flex-col items-center gap-1.5 border-l border-[var(--color-border-default)] bg-[var(--color-bg-surface)] py-3 px-1.5">
        <button
          type="button"
          onClick={() => onChangeDockState('expanded')}
          title={t('tutor.title')}
          aria-label={t('tutor.title')}
          className="flex h-9 w-9 items-center justify-center rounded-lg hover:bg-[var(--color-bg-subtle)] cursor-pointer"
        >
          <KuduCompanion size="xs" surface="tutor_panel_collapsed" />
        </button>
        {onOpenVisualBoard && (
          <button
            type="button"
            onClick={onOpenVisualBoard}
            title={L({
              pt: 'Quadro Visual Sincronizado',
              en: 'Synchronized Visual Board',
              fr: 'Tableau visuel synchronisé',
            })}
            aria-label={L({
              pt: 'Abrir Quadro Visual Sincronizado',
              en: 'Open Synchronized Visual Board',
              fr: 'Ouvrir le Tableau visuel synchronisé',
            })}
            className="relative flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-action-primary)] transition-colors cursor-pointer"
          >
            <Presentation className="h-3.5 w-3.5" />
            {visualAidsCount > 0 && (
              <span
                aria-hidden="true"
                className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[var(--color-action-primary)]"
              />
            )}
          </button>
        )}
      </div>
    );
  }

  if (dockState === 'compact') {
    return (
      <aside
        aria-label={L({
          pt: 'Tutor Kudu (compacto)',
          en: 'Tutor Kudu (compact)',
          fr: 'Tuteur Kudu (compact)',
        })}
        className="hidden xl:flex w-16 shrink-0 flex-col items-center justify-between border-l border-[var(--color-border-default)] bg-[var(--color-bg-surface)] py-3"
      >
        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={() => onChangeDockState('expanded')}
            title={`${t('tutor.title')} · ${kuduDef.displayName[locale] ?? kuduDef.displayName['pt-AO']}`}
            aria-label={t('tutor.title')}
            className="flex h-11 w-11 items-center justify-center rounded-xl hover:bg-[var(--color-bg-subtle)] transition-colors cursor-pointer"
          >
            <KuduCompanion size="sm" surface="tutor_panel_compact" />
          </button>
          <span className="text-[10px] font-semibold text-[var(--color-text-muted)]">Kudu</span>
          {onOpenVisualBoard && (
            <button
              type="button"
              onClick={onOpenVisualBoard}
              title={L({
                pt: 'Quadro Visual Sincronizado',
                en: 'Synchronized Visual Board',
                fr: 'Tableau visuel synchronisé',
              })}
              aria-label={L({
                pt: 'Abrir Quadro Visual Sincronizado',
                en: 'Open Synchronized Visual Board',
                fr: 'Ouvrir le Tableau visuel synchronisé',
              })}
              className="relative mt-1 flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] hover:border-[var(--color-action-primary)] hover:text-[var(--color-action-primary)] transition-colors cursor-pointer"
            >
              <Presentation className="h-4 w-4" />
              {visualAidsCount > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-[var(--color-action-primary)]"
                />
              )}
            </button>
          )}
          {onToggleVoice && (
            <button
              type="button"
              onClick={() => {
                onChangeDockState('expanded');
                onToggleVoice(true);
              }}
              title={t('voice.title')}
              aria-label={t('voice.openVoice')}
              className="mt-0.5 flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] text-[var(--color-action-primary)] hover:border-[var(--color-action-primary)] cursor-pointer"
            >
              <Mic className="h-4 w-4" />
            </button>
          )}
        </div>

        <div className="flex flex-col items-center gap-1.5">
          <button
            type="button"
            onClick={() => onChangeDockState('expanded')}
            title={L({ pt: 'Expandir painel', en: 'Expand panel', fr: 'Développer le panneau' })}
            aria-label={L({
              pt: 'Expandir painel',
              en: 'Expand panel',
              fr: 'Développer le panneau',
            })}
            className="rounded-lg p-2 text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] cursor-pointer"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onChangeDockState('collapsed')}
            title={L({ pt: 'Recolher painel', en: 'Collapse panel', fr: 'Réduire le panneau' })}
            aria-label={L({
              pt: 'Recolher painel',
              en: 'Collapse panel',
              fr: 'Réduire le panneau',
            })}
            className="rounded-lg p-2 text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] cursor-pointer"
          >
            <PanelRightClose className="h-3.5 w-3.5" />
          </button>
        </div>
      </aside>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned || isAsking) return;
    const useOneOff = !isSocraticMode && oneOffSocraticArmed;
    const isDialecticalPrompt =
      /\b(desafia|contra-argument|debate|critica|questiona|challenge|counterargument|critique|défi|contre-argument)\b/i.test(
        cleaned,
      );
    emitKuduEvent({
      type: isDialecticalPrompt ? 'tutor_dialectical_challenge' : 'tutor_question_submitted',
      source: 'TutorKuduPanel',
      isSocratic: isSocraticMode || useOneOff,
      isDialectical: isDialecticalPrompt,
    });
    onChangeDraft('');
    if (useOneOff) {
      setOneOffSocraticArmed(false);
    }
    await onAsk({
      message: cleaned,
      actionKind: 'chat',
      oneOffSocratic: useOneOff || undefined,
    });
  };

  const handleRequestSocraticHint = async () => {
    if (isAsking || isCompletingSocratic) return;
    emitKuduEvent({
      type: 'tutor_hint_requested',
      source: 'TutorKuduPanel',
    });
    await onAsk({
      message: L({
        pt: 'Podes dar-me uma pista para continuar o meu raciocínio?',
        en: 'Can you give me a hint to continue my reasoning?',
        fr: 'Peux-tu me donner un indice pour poursuivre mon raisonnement ?',
      }),
      actionKind: 'chat',
      pedagogicalMode: 'socratic',
      socraticIntent: 'request_hint',
    });
  };

  const handleRequestDirectExplanation = async () => {
    if (isAsking || isCompletingSocratic) return;
    emitKuduEvent({
      type: 'tutor_explanation_requested',
      source: 'TutorKuduPanel',
    });
    await onAsk({
      message: L({
        pt: 'Podes dar-me agora uma explicação directa e clara sobre este conceito?',
        en: 'Can you give me a clear direct explanation of this concept now?',
        fr: 'Peux-tu me donner maintenant une explication directe et claire de ce concept ?',
      }),
      actionKind: 'chat',
      pedagogicalMode: 'socratic',
      socraticIntent: 'request_direct_answer',
    });
  };

  const handleTriggerOneOffSocratic = async () => {
    if (isAsking || isSocraticMode) return;
    const cleaned = draft.trim();
    if (cleaned.length >= 2) {
      emitKuduEvent({
        type: 'tutor_socratic_activated',
        source: 'TutorKuduPanel',
        isSocratic: true,
      });
      onChangeDraft('');
      setOneOffSocraticArmed(false);
      await onAsk({
        message: cleaned,
        actionKind: 'chat',
        oneOffSocratic: true,
      });
    } else {
      setOneOffSocraticArmed((prev) => !prev);
    }
  };

  const handleSubmitSocraticFinish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCompleteSocraticSession || isCompletingSocratic || isAsking) return;
    const conclusion = studentConclusionDraft.trim();
    await onCompleteSocraticSession({
      studentConclusion: conclusion.length > 0 ? conclusion : undefined,
      switchToNormal: switchToNormalOnFinish,
    });
    emitKuduEvent({
      type: 'tutor_synthesis_completed',
      source: 'TutorKuduPanel',
      confirmed: true,
    });
    setStudentConclusionDraft('');
    setFinishPanelOpen(false);
  };

  const getEvidenceStatusLabel = (status: SocraticObservedEvidence['status']): { text: string; cls: string } => {
    if (status === 'demonstrated_understanding') {
      return {
        text: L({
          pt: 'Compreensão demonstrada',
          en: 'Demonstrated understanding',
          fr: 'Compréhension démontrée',
        }),
        cls: 'text-[var(--color-status-success)]',
      };
    }
    if (status === 'difficulty_observed') {
      return {
        text: L({
          pt: 'Dificuldade observada',
          en: 'Difficulty observed',
          fr: 'Difficulté observée',
        }),
        cls: 'text-amber-700 dark:text-amber-300',
      };
    }
    return {
      text: L({ pt: 'Exposição', en: 'Exposure', fr: 'Exposition' }),
      cls: 'text-[var(--color-text-secondary)]',
    };
  };

  const handleSaveInlineEdit = async (messageId: string) => {
    if (!onUpdateMessage || !editDraft.trim()) return;
    setSavingEdit(true);
    try {
      await onUpdateMessage(messageId, editDraft.trim());
      setActiveEditId(null);
    } finally {
      setSavingEdit(false);
    }
  };

  const userFallbackLabel = L({ pt: 'Tu', en: 'You', fr: 'Vous' });
  const pageAbbrev = L({ pt: 'Pág.', en: 'p.', fr: 'p.' });

  const isVoicePanelActive = Boolean(voiceOpen && workspaceId && onToggleVoice && onSessionSynced);

  return (
    <aside
      aria-label={L({
        pt: 'Tutor Kudu Split-View',
        en: 'Tutor Kudu Split-View',
        fr: 'Tuteur Kudu (Vue partagée)',
      })}
      className="flex h-full min-h-0 w-full xl:w-[360px] 2xl:w-[400px] shrink-0 flex-col overflow-hidden border-l border-[var(--color-border-default)] bg-[var(--color-bg-surface)]"
    >
      {/* Deep Navy Header matching SCR-26 */}
      <div className="flex h-14 shrink-0 items-center justify-between bg-[var(--color-bg-navy)] px-4 text-white">
        <div className="flex items-center gap-2.5 min-w-0">
          <KuduCompanion size="sm" surface="tutor_panel_header" />
          <div className="min-w-0">
            <h2 className="truncate text-sm font-bold text-white">{t('tutor.title')}</h2>
            <p className="truncate text-[11px] text-slate-300">
              {kuduDef.shortCaption[locale] ?? kuduDef.shortCaption['pt-AO']}
              {linkedDocuments.length > 0 ? ` · ${linkedDocuments.length} ${t('tutor.sourcesSuffix')}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          {onOpenVisualBoard && (
            <button
              type="button"
              onClick={onOpenVisualBoard}
              title={L({
                pt: 'Quadro Visual Sincronizado',
                en: 'Synchronized Visual Board',
                fr: 'Tableau visuel synchronisé',
              })}
              aria-label={L({
                pt: 'Abrir Quadro Visual Sincronizado',
                en: 'Open Synchronized Visual Board',
                fr: 'Ouvrir le Tableau visuel synchronisé',
              })}
              className="relative rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
            >
              <Presentation className="h-3.5 w-3.5" />
              {visualAidsCount > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-[#39B8FD]"
                />
              )}
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              emitKuduEvent({
                type: isKuduResting ? 'cognitive_rest_ended' : 'cognitive_rest_started',
                source: 'TutorKuduPanel',
              })
            }
            title={
              isKuduResting
                ? L({ pt: 'Retomar acompanhamento', en: 'Resume study presence', fr: 'Reprendre l’étude' })
                : L({ pt: 'Pausa cognitiva (Zen)', en: 'Cognitive rest (Zen)', fr: 'Pause cognitive (Zen)' })
            }
            aria-label={
              isKuduResting
                ? L({ pt: 'Retomar acompanhamento', en: 'Resume study presence', fr: 'Reprendre l’étude' })
                : L({ pt: 'Pausa cognitiva (Zen)', en: 'Cognitive rest (Zen)', fr: 'Pause cognitive (Zen)' })
            }
            className={`rounded-lg p-1.5 transition-colors cursor-pointer ${
              isKuduResting
                ? 'bg-white/20 text-[#7DD3FC]'
                : 'text-slate-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Coffee className="h-3.5 w-3.5" />
          </button>
          {onToggleVoice && (
            <button
              type="button"
              onClick={() => onToggleVoice(!voiceOpen)}
              title={voiceOpen ? t('voice.backToText') : t('voice.openVoice')}
              aria-label={voiceOpen ? t('voice.backToText') : t('voice.openVoice')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                voiceOpen
                  ? 'bg-[#39B8FD] text-[#051B2C]'
                  : 'bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              <AudioLines className="h-3.5 w-3.5" />
              <span>{t('voice.title')}</span>
            </button>
          )}
          <div className="hidden xl:flex items-center gap-1">
            <button
              type="button"
              onClick={() => onChangeDockState('compact')}
              title={L({ pt: 'Modo compacto', en: 'Compact mode', fr: 'Mode compact' })}
              aria-label={L({
                pt: 'Reduzir para modo compacto',
                en: 'Switch to compact mode',
                fr: 'Passer en mode compact',
              })}
              className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <Minimize2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onChangeDockState('collapsed')}
              title={L({
                pt: 'Recolher Tutor Kudu',
                en: 'Collapse Tutor Kudu',
                fr: 'Réduire le Tuteur Kudu',
              })}
              aria-label={L({
                pt: 'Recolher Tutor Kudu',
                en: 'Collapse Tutor Kudu',
                fr: 'Réduire le Tuteur Kudu',
              })}
              className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Kudu Voice Real-Time Experience (V1 + V2 + V3 Learning Voice inside Tutor Kudu) */}
      {workspaceId && onToggleVoice && onSessionSynced && (
        <KuduVoiceExperience
          workspaceId={workspaceId}
          activeTab={activeTab}
          activeDocument={activeDocument}
          linkedDocuments={linkedDocuments}
          user={user}
          open={voiceOpen}
          launchSignal={voiceLaunchSignal + localVoiceLaunchSignal}
          launchMode={localVoiceLaunchMode ?? voiceLaunchMode}
          tutorSocraticActive={isSocraticMode}
          sharedVisualAids={sharedVisualAids}
          onVoiceVisualAidsChange={onVoiceVisualAidsChange}
          onOpenVisualBoard={onOpenVisualBoard}
          onClose={() => {
            setLocalVoiceLaunchMode(null);
            onToggleVoice(false);
          }}
          onOpenCitation={onOpenCitation}
          onSessionSynced={onSessionSynced}
        />
      )}

      {/* Text Chat & Exam Mode Material View (hidden while Voice/Learning Voice occupies the full dock height) */}
      {!isVoicePanelActive && (
        <>
          {/* Clean Side-Panel Sub-Tab Switcher: Chat | Material Gerado */}
          <div className="shrink-0 flex items-center gap-1 border-b border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 py-1.5">
            <button
              type="button"
              onClick={() => setPanelSubTab('chat')}
              className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                panelSubTab === 'chat'
                  ? 'bg-[var(--color-bg-navy)] text-white'
                  : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)]'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5 shrink-0" />
              <span>Chat</span>
            </button>
            <button
              type="button"
              onClick={() => setPanelSubTab('generated')}
              className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                panelSubTab === 'generated'
                  ? 'bg-[var(--color-action-primary)] text-white'
                  : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)]'
              }`}
            >
              {examLoadingMode ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
              ) : (
                <ScrollText className="h-3.5 w-3.5 shrink-0" />
              )}
              <span>Material Gerado</span>
              {examCachedCount > 0 && !examLoadingMode && (
                <span
                  className={`rounded-full px-1.5 py-0.2 text-[10px] font-bold ${
                    panelSubTab === 'generated'
                      ? 'bg-white/20 text-white'
                      : 'bg-[var(--color-bg-container)] text-[var(--color-action-primary)]'
                  }`}
                >
                  {examCachedCount}
                </span>
              )}
            </button>
          </div>

          {panelSubTab === 'generated' ? (
            <ExamGeneratedMaterialView
              activeDocument={resolvedExamDoc}
              allReadyDocuments={allReadyDocuments.length > 0 ? allReadyDocuments : linkedDocuments}
              activeMode={examMode}
              onChangeMode={(mode) => {
                setExamMode(mode);
                setExamError(null);
              }}
              materialsByMode={materialsByMode}
              loadingMode={examLoadingMode}
              errorMessage={examError}
              examDraftText={examDraftText}
              onChangeExamDraftText={setExamDraftText}
              examDraftDocId={examDraftDocId}
              onChangeExamDraftDocId={setExamDraftDocId}
              examInputMethod={examInputMethod}
              onChangeExamInputMethod={setExamInputMethod}
              onGenerate={(mode, overrides) => handleGenerateExamMode(mode, overrides)}
              onOpenCitation={onOpenCitation}
              onNotify={pushToast}
            />
          ) : (
            <>
              {/* Pedagogical Mode Switcher + Live Execution Tracker Strip */}
              <div className="shrink-0 border-b border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-4 py-2.5 space-y-2">
        {onChangeTutorMode && (
          <div className="space-y-1">
            <div className="flex items-center justify-between gap-2">
              <div
                role="group"
                aria-label={L({
                  pt: 'Modo pedagógico do Tutor Kudu',
                  en: 'Tutor Kudu pedagogical mode',
                  fr: 'Mode pédagogique du Tuteur Kudu',
                })}
                className="inline-flex rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] p-0.5"
              >
                <button
                  type="button"
                  disabled={isSwitchingTutorMode || isAsking || isCompletingSocratic}
                  aria-pressed={!isSocraticMode}
                  onClick={() => void onChangeTutorMode('normal')}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 ${
                    !isSocraticMode
                      ? 'bg-[var(--color-bg-navy)] text-white'
                      : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                  }`}
                >
                  <span>{t('tutor.modeNormal')}</span>
                </button>
                <button
                  type="button"
                  disabled={isSwitchingTutorMode || isAsking || isCompletingSocratic}
                  aria-pressed={isSocraticMode}
                  onClick={() => void onChangeTutorMode('socratic')}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 ${
                    isSocraticMode
                      ? 'bg-[var(--color-action-primary)] text-white'
                      : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                  }`}
                >
                  <Compass className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{t('tutor.modeSocratic')}</span>
                </button>
              </div>

              {isSwitchingTutorMode ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--color-action-primary)] shrink-0" />
              ) : onToggleVoice && !voiceOpen ? (
                <button
                  type="button"
                  onClick={() => {
                    setLocalVoiceLaunchMode('oral_assessment');
                    setLocalVoiceLaunchSignal((n) => n + 1);
                    onToggleVoice(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--color-action-primary)]/40 bg-[var(--color-bg-surface)] px-2 py-1 text-[10px] font-semibold text-[var(--color-action-primary)] hover:bg-[var(--color-action-primary)]/10 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Mic className="h-3 w-3 shrink-0" />
                  <span>Learning Voice</span>
                </button>
              ) : user?.safetyProfile?.minorSafeMode ? (
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--color-status-success)] whitespace-nowrap">
                  <ShieldCheck className="h-3 w-3" />
                  <span>{L({ pt: 'Modo Seguro', en: 'Safe Mode', fr: 'Mode sécurisé' })}</span>
                </span>
              ) : null}
            </div>

            {isSocraticMode && (
              <p className="text-[11px] leading-snug text-[var(--color-text-secondary)]">
                {t('tutor.socraticActiveHint')}
              </p>
            )}
          </div>
        )}

        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-[var(--color-text-primary)]">
            {isAsking
              ? L({
                  pt: 'A responder em tempo real...',
                  en: 'Responding in real time...',
                  fr: 'Réponse en temps réel...',
                })
              : isCompletingSocratic
                ? L({
                    pt: 'A gerar síntese socrática...',
                    en: 'Generating Socratic synthesis...',
                    fr: 'Génération de la synthèse socratique...',
                  })
                : isGeneratingProposal
                  ? L({
                      pt: 'A preparar proposta para aprovação...',
                      en: 'Preparing proposal for approval...',
                      fr: "Préparation de la proposition pour approbation...",
                    })
                  : L({
                      pt: 'Rastreio de Execução',
                      en: 'Execution Tracker',
                      fr: "Suivi d'exécution",
                    })}
          </span>
          {!onChangeTutorMode && user?.safetyProfile?.minorSafeMode && (
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[var(--color-status-success)]">
              <ShieldCheck className="h-3 w-3" />
              <span>{L({ pt: 'Modo Seguro', en: 'Safe Mode', fr: 'Mode sécurisé' })}</span>
            </span>
          )}
        </div>

        {isAsking || isCompletingSocratic ? (
          <div className="flex items-center gap-2 text-[11px] text-[var(--color-action-primary)]">
            <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
            <span className="truncate">
              {streamingStage ||
                (isCompletingSocratic
                  ? L({
                      pt: 'A consolidar pontos compreendidos, dificuldades e próximo passo...',
                      en: 'Consolidating demonstrated understanding, difficulties, and next step...',
                      fr: 'Consolidation de la compréhension, des difficultés et de la suite...',
                    })
                  : L({
                      pt: 'A consultar fontes ligadas e redigir resposta em tempo real...',
                      en: 'Consulting linked sources and drafting response in real time...',
                      fr: 'Consultation des sources liées et rédaction de la réponse en temps réel...',
                    }))}
            </span>
          </div>
        ) : latestTutorMsg?.executionSteps && latestTutorMsg.executionSteps.length > 0 ? (
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-[var(--color-text-secondary)]">
            {latestTutorMsg.executionSteps.map((step, i) => (
              <span key={step.id} className="inline-flex items-center gap-1">
                <CheckCircle2 className="h-3 w-3 text-[var(--color-status-success)] shrink-0" />
                <span>{step.label.split(' ')[0]}</span>
                {i < latestTutorMsg.executionSteps!.length - 1 && (
                  <span className="text-[var(--color-text-muted)]" aria-hidden="true">
                    →
                  </span>
                )}
              </span>
            ))}
          </div>
        ) : !isSocraticMode ? (
          <p className="text-[11px] text-[var(--color-text-secondary)]">
            {linkedDocuments.length > 0
              ? L({
                  pt: 'Pergunte sobre os documentos ligados — as respostas surgem em tempo real e podem ser editadas.',
                  en: 'Ask about your linked documents — answers stream in real time and can be edited.',
                  fr: 'Posez des questions sur vos documents liés — les réponses s’affichent en temps réel et peuvent être modifiées.',
                })
              : L({
                  pt: 'Pode conversar em modo geral ou ligar PDFs/TXTs da Smart Library à esquerda.',
                  en: 'You can chat in general mode or link PDF/TXT files from Smart Library on the left.',
                  fr: 'Vous pouvez discuter en mode général ou lier des PDF/TXT de la Smart Library à gauche.',
                })}
          </p>
        ) : null}
      </div>

      {/* Conversation History */}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 space-y-4">
        {session.messages.length === 0 && !isAsking ? (
          <div className="space-y-3">
            <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-3.5">
              <p className="text-xs font-semibold text-[var(--color-text-primary)]">
                {L({
                  pt: `Olá${user?.name ? `, ${user.name.split(' ')[0]}` : ''}! Estou pronto para estudar contigo.`,
                  en: `Hello${user?.name ? `, ${user.name.split(' ')[0]}` : ''}! I'm ready to study with you.`,
                  fr: `Bonjour${user?.name ? `, ${user.name.split(' ')[0]}` : ''} ! Je suis prêt à étudier avec vous.`,
                })}
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-text-secondary)]">
                {linkedDocuments.length > 0
                  ? L({
                      pt: `Tenho acesso a ${linkedDocuments.length} ${linkedDocuments.length === 1 ? 'documento vinculado' : 'documentos vinculados'} neste workspace. Respondo em tempo real com citações clicáveis e edição directa.`,
                      en: `I have access to ${linkedDocuments.length} linked ${linkedDocuments.length === 1 ? 'document' : 'documents'} in this workspace. I stream answers in real time with clickable citations and direct editing.`,
                      fr: `J’ai accès à ${linkedDocuments.length} ${linkedDocuments.length === 1 ? 'document lié' : 'documents liés'} dans cet espace. Je réponds en temps réel avec citations cliquables et édition directe.`,
                    })
                  : L({
                      pt: 'Ainda não há documentos ligados a este workspace. Podes fazer qualquer pergunta de estudo agora ou adicionar PDFs/TXTs da tua Smart Library.',
                      en: 'No documents are linked to this workspace yet. You can ask any study question now or add PDF/TXT files from your Smart Library.',
                      fr: 'Aucun document n’est encore lié à cet espace. Vous pouvez poser n’importe quelle question d’étude ou ajouter des PDF/TXT depuis votre Smart Library.',
                    })}
              </p>
            </div>

            {linkedDocuments.length > 0 && (
              <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] p-3 space-y-2">
                <p className="text-[11px] font-semibold text-[var(--color-text-primary)]">
                  {L({
                    pt: 'Acções rápidas no workspace',
                    en: 'Quick workspace actions',
                    fr: "Actions rapides de l'espace",
                  })}
                </p>
                <button
                  type="button"
                  disabled={isGeneratingProposal || isAsking}
                  onClick={onGenerateOverview}
                  className="flex w-full items-center justify-between rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 py-2 text-left text-xs font-medium text-[var(--color-text-primary)] hover:border-[var(--color-action-primary)] disabled:opacity-50 cursor-pointer"
                >
                  <span>
                    {L({
                      pt: 'Gerar Visão Geral das fontes (SCR-27)',
                      en: 'Generate Source Overview (SCR-27)',
                      fr: "Générer la vue d'ensemble des sources (SCR-27)",
                    })}
                  </span>
                  <Sparkles className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
                </button>
                <button
                  type="button"
                  disabled={isGeneratingProposal || isAsking}
                  onClick={onGenerateProgram}
                  className="flex w-full items-center justify-between rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 py-2 text-left text-xs font-medium text-[var(--color-text-primary)] hover:border-[var(--color-action-primary)] disabled:opacity-50 cursor-pointer"
                >
                  <span>
                    {L({
                      pt: 'Propor Programa Teórico (SCR-28 + SCR-98)',
                      en: 'Propose Study Program (SCR-28 + SCR-98)',
                      fr: 'Proposer un programme théorique (SCR-28 + SCR-98)',
                    })}
                  </span>
                  <BookOpen className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
                </button>
              </div>
            )}
          </div>
        ) : (
          session.messages.map((msg) => {
            const isUser = msg.role === 'user';
            const isEditing = !isUser && activeEditId === msg.id;
            const socraticSummary =
              !isUser && msg.socraticMeta?.summaryId
                ? summaryById.get(msg.socraticMeta.summaryId)
                : undefined;

            return (
              <div key={msg.id} className={isUser ? 'flex flex-col items-end' : 'space-y-2'}>
                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] text-[var(--color-text-muted)]">
                  <span className="font-semibold text-[var(--color-text-secondary)]">
                    {isUser ? user?.name?.split(' ')[0] || userFallbackLabel : t('tutor.title')}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {formatMessageTime(msg.createdAt, locale)}
                  </span>
                  {msg.socraticMeta?.mode === 'socratic' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-[var(--color-action-primary)]">
                        {t('tutor.socraticLabel')}
                      </span>
                    </>
                  )}
                  {!isUser && msg.socraticMeta?.hintLevel ? (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-[var(--color-text-secondary)]">
                        {t('tutor.socraticHintLabel')} {msg.socraticMeta.hintLevel}/{maxHintLevels}
                      </span>
                    </>
                  ) : null}
                  {!isUser && msg.socraticMeta?.isDirectExplanation && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-[var(--color-text-secondary)]">
                        {t('tutor.socraticDirectLabel')}
                      </span>
                    </>
                  )}
                  {!isUser && msg.groundingMode === 'grounded' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-[var(--color-action-primary)]">
                        {L({
                          pt: 'Ancorado nas fontes',
                          en: 'Source-grounded',
                          fr: 'Ancré dans les sources',
                        })}
                      </span>
                    </>
                  )}
                  {!isUser && msg.groundingMode === 'general' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>
                        {L({
                          pt: 'Conhecimento geral',
                          en: 'General knowledge',
                          fr: 'Connaissances générales',
                        })}
                      </span>
                    </>
                  )}
                </div>

                {isEditing ? (
                  <div className="w-full rounded-xl border border-[var(--color-action-primary)] bg-[var(--color-bg-canvas)] p-2.5 space-y-2">
                    <textarea
                      rows={6}
                      value={editDraft}
                      onChange={(e) => setEditDraft(e.target.value)}
                      aria-label={L({
                        pt: 'Editar resposta do Tutor Kudu',
                        en: 'Edit Tutor Kudu response',
                        fr: 'Modifier la réponse du Tuteur Kudu',
                      })}
                      className="w-full resize-y rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-2.5 py-2 text-xs leading-relaxed text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                    />
                    <div className="flex items-center justify-end gap-2">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setActiveEditId(null)}
                        leftIcon={<X className="h-3 w-3" />}
                      >
                        {L({ pt: 'Cancelar', en: 'Cancel', fr: 'Annuler' })}
                      </Button>
                      <Button
                        size="sm"
                        loading={savingEdit}
                        onClick={() => void handleSaveInlineEdit(msg.id)}
                        leftIcon={<Save className="h-3 w-3" />}
                      >
                        {L({ pt: 'Guardar edição', en: 'Save edit', fr: 'Enregistrer' })}
                      </Button>
                    </div>
                  </div>
                ) : socraticSummary ? (
                  <div className="w-full rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] p-3.5 text-xs leading-relaxed text-[var(--color-text-primary)] space-y-3">
                    <div className="flex items-start justify-between gap-2 border-b border-[var(--color-border-default)] pb-2">
                      <div className="min-w-0">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--color-action-primary)]">
                          {t('tutor.socraticSummaryTitle')}
                        </p>
                        <h3 className="mt-0.5 text-xs font-bold text-[var(--color-text-primary)]">
                          {socraticSummary.mainConcept}
                        </h3>
                      </div>
                      <FileCheck2 className="h-4 w-4 shrink-0 text-[var(--color-action-primary)]" aria-hidden="true" />
                    </div>

                    {socraticSummary.demonstratedUnderstanding.length > 0 && (
                      <div className="space-y-1">
                        <p className="text-[11px] font-semibold text-[var(--color-text-primary)]">
                          {L({
                            pt: 'O que demonstraste compreender',
                            en: 'What you demonstrated understanding',
                            fr: 'Ce que vous avez démontré comprendre',
                          })}
                        </p>
                        <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-[var(--color-text-secondary)]">
                          {socraticSummary.demonstratedUnderstanding.map((item, i) => (
                            <li key={i}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {socraticSummary.identifiedDifficulties.length > 0 && (
                      <div className="space-y-1">
                        <p className="text-[11px] font-semibold text-[var(--color-text-primary)]">
                          {L({
                            pt: 'Dúvidas ou pontos a reforçar',
                            en: 'Doubts or points to reinforce',
                            fr: 'Doutes ou points à renforcer',
                          })}
                        </p>
                        <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-[var(--color-text-secondary)]">
                          {socraticSummary.identifiedDifficulties.map((item, i) => (
                            <li key={i}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {socraticSummary.reasoningEvolution && (
                      <div className="space-y-1">
                        <p className="text-[11px] font-semibold text-[var(--color-text-primary)]">
                          {L({
                            pt: 'Evolução do raciocínio',
                            en: 'Reasoning progression',
                            fr: 'Évolution du raisonnement',
                          })}
                        </p>
                        <p className="text-[11px] text-[var(--color-text-secondary)]">
                          {socraticSummary.reasoningEvolution}
                        </p>
                      </div>
                    )}

                    {socraticSummary.observedEvidence.length > 0 && (
                      <div className="space-y-1.5 border-t border-[var(--color-border-default)] pt-2">
                        <p className="text-[11px] font-semibold text-[var(--color-text-primary)]">
                          {L({
                            pt: 'Evidência observada',
                            en: 'Observed evidence',
                            fr: 'Preuves observées',
                          })}
                        </p>
                        <div className="space-y-1">
                          {socraticSummary.observedEvidence.map((ev, i) => {
                            const statusInfo = getEvidenceStatusLabel(ev.status);
                            return (
                              <div key={i} className="text-[11px]">
                                <span className="font-medium text-[var(--color-text-primary)]">
                                  {ev.concept}
                                </span>
                                <span className="mx-1.5 text-[var(--color-text-muted)]" aria-hidden="true">
                                  ·
                                </span>
                                <span className={`font-semibold ${statusInfo.cls}`}>
                                  {statusInfo.text}
                                </span>
                                {ev.evidenceExcerpt && (
                                  <span className="text-[var(--color-text-secondary)]">
                                    {' '}— {ev.evidenceExcerpt}
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="rounded-lg bg-[var(--color-bg-subtle)] p-2.5 space-y-1">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
                        {L({
                          pt: 'Próximo passo recomendado',
                          en: 'Recommended next step',
                          fr: 'Prochaine étape recommandée',
                        })}
                      </p>
                      <p className="text-[11px] text-[var(--color-text-primary)]">
                        {socraticSummary.recommendedNextStep}
                      </p>
                    </div>

                    <p className="text-[10px] leading-relaxed text-[var(--color-text-muted)]">
                      {socraticSummary.masteryNote || t('tutor.socraticMasteryNote')}
                    </p>
                  </div>
                ) : (
                  <div
                    className={`rounded-xl px-3.5 py-2.5 text-xs leading-relaxed break-words ${
                      isUser
                        ? 'max-w-[92%] bg-[var(--color-bg-navy)] text-white whitespace-pre-wrap'
                        : 'w-full border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] text-[var(--color-text-primary)]'
                    }`}
                  >
                    {isUser ? msg.content : <RichTutorText text={msg.content} />}
                  </div>
                )}

                {/* Verified Clickable Citation Badges */}
                {!isUser && msg.citations.length > 0 && (
                  <div className="space-y-1.5 pt-0.5">
                    <p className="text-[10px] font-semibold text-[var(--color-text-muted)]">
                      {L({
                        pt: 'Fontes verificadas — clique para abrir a passagem no leitor:',
                        en: 'Verified sources — click to open the passage in the reader:',
                        fr: 'Sources vérifiées — cliquez pour ouvrir le passage dans le lecteur :',
                      })}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {msg.citations.map((cit, idx) => (
                        <button
                          key={cit.id}
                          type="button"
                          onClick={() => onOpenCitation(cit)}
                          className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-2 py-1 text-left text-[11px] font-medium text-[var(--color-action-primary)] hover:border-[var(--color-action-primary)] hover:bg-[var(--color-bg-container)] transition-colors cursor-pointer"
                        >
                          <BookOpen className="h-3 w-3 shrink-0" />
                          <span className="truncate max-w-[170px]">
                            [C{idx + 1}] {cit.documentTitle}
                          </span>
                          <span className="shrink-0 font-mono text-[10px] tabular-nums text-[var(--color-text-muted)]">
                            {pageAbbrev} {cit.pageNumber}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Live Edit & Save Response as Persistent Artifact */}
                {!isUser && !isEditing && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <span className="text-[10px] text-[var(--color-text-muted)] truncate max-w-[140px]">
                      {msg.profileContextLabel || ''}
                    </span>
                    <div className="flex items-center gap-1">
                      {onPinMessageToVisualBoard && (
                        <button
                          type="button"
                          onClick={() => onPinMessageToVisualBoard(msg)}
                          title={L({
                            pt: 'Abrir no Quadro Visual Sincronizado',
                            en: 'Open on Synchronized Visual Board',
                            fr: 'Ouvrir sur le Tableau visuel synchronisé',
                          })}
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                            pinnedMessageIds?.has(msg.id)
                              ? 'text-[var(--color-action-primary)] hover:bg-[var(--color-bg-subtle)]'
                              : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-action-primary)]'
                          }`}
                        >
                          <Presentation className="h-3 w-3" />
                          <span>{L({ pt: 'Quadro', en: 'Board', fr: 'Tableau' })}</span>
                        </button>
                      )}
                      {onUpdateMessage && (
                        <button
                          type="button"
                          onClick={() => {
                            setActiveEditId(msg.id);
                            setEditDraft(msg.content);
                          }}
                          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-action-primary)] transition-colors cursor-pointer"
                        >
                          <Edit3 className="h-3 w-3" />
                          <span>{L({ pt: 'Editar', en: 'Edit', fr: 'Modifier' })}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={Boolean(msg.savedArtifactId)}
                        onClick={() => onSaveMessageArtifact(msg)}
                        className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                          msg.savedArtifactId
                            ? 'text-[var(--color-status-success)] cursor-default'
                            : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-action-primary)] cursor-pointer'
                        }`}
                      >
                        {msg.savedArtifactId ? (
                          <>
                            <Check className="h-3 w-3" />
                            <span>{L({ pt: 'Guardado', en: 'Saved', fr: 'Enregistré' })}</span>
                          </>
                        ) : (
                          <>
                            <BookmarkPlus className="h-3 w-3" />
                            <span>
                              {L({
                                pt: 'Guardar artefacto',
                                en: 'Save artifact',
                                fr: "Enregistrer l'artefact",
                              })}
                            </span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}

        {/* Optimistic User Prompt + Real-Time Streaming Tutor Kudu Bubble */}
        {isAsking && (
          <div className="space-y-3">
            {streamingUserPrompt && (
              <div className="flex flex-col items-end">
                <div className="flex items-center gap-2 text-[10px] text-[var(--color-text-muted)] mb-1">
                  <span className="font-semibold text-[var(--color-text-secondary)]">
                    {user?.name?.split(' ')[0] || userFallbackLabel}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{L({ pt: 'agora', en: 'now', fr: 'maintenant' })}</span>
                </div>
                <div className="max-w-[92%] rounded-xl bg-[var(--color-bg-navy)] px-3.5 py-2.5 text-xs leading-relaxed text-white whitespace-pre-wrap">
                  {streamingUserPrompt}
                </div>
              </div>
            )}

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-[10px] text-[var(--color-text-muted)]">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--color-action-primary)]">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  <span>
                    {t('tutor.title')} · {t('tutor.realtime')}
                  </span>
                </span>
                {onStopStreaming && (
                  <div className="flex items-center gap-1.5">
                    {streamingTutorText.trim().length > 0 && (
                      <button
                        type="button"
                        onClick={() => onStopStreaming(true)}
                        className="inline-flex items-center gap-1 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-2 py-0.5 text-[10px] font-semibold text-[var(--color-action-primary)] hover:border-[var(--color-action-primary)] cursor-pointer"
                      >
                        <Edit3 className="h-2.5 w-2.5" />
                        <span>
                          {L({
                            pt: 'Parar e editar',
                            en: 'Stop & edit',
                            fr: 'Arrêter et modifier',
                          })}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onStopStreaming(false)}
                      className="inline-flex items-center gap-1 rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-2 py-0.5 text-[10px] font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-status-error)] cursor-pointer"
                    >
                      <Square className="h-2.5 w-2.5 fill-current" />
                      <span>{L({ pt: 'Parar', en: 'Stop', fr: 'Arrêter' })}</span>
                    </button>
                  </div>
                )}
              </div>

              <div className="w-full rounded-xl border border-[var(--color-action-primary)]/40 bg-[var(--color-bg-subtle)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--color-text-primary)] break-words">
                {streamingTutorText ? (
                  <div className="space-y-1">
                    <RichTutorText text={streamingTutorText} streaming />
                    <span
                      aria-hidden="true"
                      className="inline-block h-3.5 w-1.5 animate-pulse bg-[var(--color-action-primary)] align-middle"
                    />
                  </div>
                ) : (
                  <div className="space-y-2 py-0.5">
                    <p className="text-[11px] font-medium text-[var(--color-action-primary)]">
                      {streamingStage || t('tutor.responding')}
                    </p>
                    <div className="h-2.5 w-4/5 animate-pulse rounded bg-[var(--color-bg-container)]" />
                    <div className="h-2.5 w-3/5 animate-pulse rounded bg-[var(--color-bg-container)]" />
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Pedagogical Quick Actions & Composer */}
      <div className="shrink-0 border-t border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-3 space-y-2.5">
        {isSocraticMode ? (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                disabled={isAsking || isCompletingSocratic}
                onClick={() => void handleRequestSocraticHint()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--color-text-secondary)] hover:border-[var(--color-action-primary)] hover:text-[var(--color-action-primary)] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Lightbulb className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>{t('tutor.socraticHintBtn')}</span>
                {currentHintLevel > 0 && (
                  <span className="font-mono text-[10px] text-[var(--color-text-muted)] tabular-nums">
                    {currentHintLevel}/{maxHintLevels}
                  </span>
                )}
              </button>
              <button
                type="button"
                disabled={isAsking || isCompletingSocratic}
                onClick={() => void handleRequestDirectExplanation()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--color-text-secondary)] hover:border-[var(--color-action-primary)] hover:text-[var(--color-action-primary)] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                <HelpCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>{t('tutor.socraticDirectBtn')}</span>
              </button>
              {onCompleteSocraticSession && hasSocraticActivity && (
                <button
                  type="button"
                  disabled={isAsking || isCompletingSocratic}
                  onClick={() => setFinishPanelOpen((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 ${
                    finishPanelOpen
                      ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-container)] text-[var(--color-action-primary)]'
                      : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] hover:border-[var(--color-action-primary)] hover:text-[var(--color-action-primary)]'
                  }`}
                >
                  <FileCheck2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{t('tutor.socraticFinishBtn')}</span>
                </button>
              )}
            </div>

            {finishPanelOpen && onCompleteSocraticSession && (
              <form
                onSubmit={handleSubmitSocraticFinish}
                className="rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] p-2.5 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-[var(--color-text-primary)]">
                    {t('tutor.socraticFinishTitle')}
                  </span>
                  <button
                    type="button"
                    onClick={() => setFinishPanelOpen(false)}
                    aria-label={t('tutor.cancel')}
                    className="rounded p-0.5 text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <textarea
                  rows={2}
                  value={studentConclusionDraft}
                  onChange={(e) => setStudentConclusionDraft(e.target.value)}
                  placeholder={t('tutor.socraticConclusionPlaceholder')}
                  className="w-full resize-none rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-2.5 py-1.5 text-[11px] text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
                />
                <div className="flex items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-[var(--color-text-secondary)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={switchToNormalOnFinish}
                      onChange={(e) => setSwitchToNormalOnFinish(e.target.checked)}
                      className="rounded border-[var(--color-border-strong)]"
                    />
                    <span>
                      {L({
                        pt: 'Voltar ao modo Normal',
                        en: 'Return to Normal mode',
                        fr: 'Revenir au mode Normal',
                      })}
                    </span>
                  </label>
                  <Button
                    type="submit"
                    size="sm"
                    variant="primary"
                    loading={isCompletingSocratic}
                    disabled={isAsking}
                  >
                    {t('tutor.socraticGenerateSynthesis')}
                  </Button>
                </div>
              </form>
            )}
          </div>
        ) : (
          <div className="space-y-1.5">
            <div className="flex flex-wrap gap-1.5">
              {pedagogicalPrompts.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  disabled={isAsking}
                  onClick={() => onAsk({ message: item.prompt, actionKind: item.actionKind })}
                  className="rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2 py-1 text-[11px] font-medium text-[var(--color-text-secondary)] hover:border-[var(--color-action-primary)] hover:text-[var(--color-action-primary)] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={isAsking}
                onClick={() => void handleTriggerOneOffSocratic()}
                className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-50 ${
                  oneOffSocraticArmed
                    ? 'bg-[var(--color-bg-container)] text-[var(--color-action-primary)]'
                    : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-action-primary)]'
                }`}
              >
                <Compass className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>{t('tutor.socraticOneOff')}</span>
              </button>
              {oneOffSocraticArmed && (
                <span className="text-[10px] font-medium text-[var(--color-action-primary)]">
                  {L({ pt: 'Próximo envio', en: 'Next message', fr: 'Prochain envoi' })}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Discreet Exam Mode Quick Action Chips directly above chat input */}
        <div
          aria-label="Atalhos Modo Exame"
          className="flex items-center gap-1.5 overflow-x-auto pb-0.5 pt-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <button
            type="button"
            disabled={examLoadingMode !== null || !resolvedExamDoc}
            onClick={() => handleQuickExamChip('solve_exam')}
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--color-action-primary)]/35 bg-[var(--color-bg-container)]/65 px-2.5 py-1 text-[11px] font-semibold text-[var(--color-action-primary)] hover:border-[var(--color-action-primary)] hover:bg-[var(--color-bg-container)] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <span aria-hidden="true">📝</span>
            <span>Resolver Enunciado</span>
          </button>
          <button
            type="button"
            disabled={examLoadingMode !== null || !resolvedExamDoc}
            onClick={() => handleQuickExamChip('qa_20')}
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--color-action-primary)]/35 bg-[var(--color-bg-container)]/65 px-2.5 py-1 text-[11px] font-semibold text-[var(--color-action-primary)] hover:border-[var(--color-action-primary)] hover:bg-[var(--color-bg-container)] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <span aria-hidden="true">❓</span>
            <span>Gerar 20 P&amp;R</span>
          </button>
          <button
            type="button"
            disabled={examLoadingMode !== null || !resolvedExamDoc}
            onClick={() => handleQuickExamChip('revision_sheet')}
            className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--color-action-primary)]/35 bg-[var(--color-bg-container)]/65 px-2.5 py-1 text-[11px] font-semibold text-[var(--color-action-primary)] hover:border-[var(--color-action-primary)] hover:bg-[var(--color-bg-container)] disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            <span aria-hidden="true">⚡</span>
            <span>Resumo de Véspera</span>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex items-end gap-2">
          <label htmlFor="studio-tutor-input" className="sr-only">
            {L({
              pt: 'Perguntar ao Tutor Kudu',
              en: 'Ask Tutor Kudu',
              fr: 'Demander au Tuteur Kudu',
            })}
          </label>
          <textarea
            id="studio-tutor-input"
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
            placeholder={
              isSocraticMode || oneOffSocraticArmed
                ? t('tutor.socraticPlaceholder')
                : linkedDocuments.length > 0
                  ? t('tutor.placeholderGrounded')
                  : t('tutor.placeholderGeneral')
            }
            data-locale={locale}
            className="flex-1 resize-none rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 py-2 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
          />
          {onToggleVoice && !voiceOpen && (
            <button
              type="button"
              onClick={() => onToggleVoice(true)}
              title={t('voice.startBtn')}
              aria-label={t('voice.startBtn')}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] text-[var(--color-action-primary)] hover:border-[var(--color-action-primary)] hover:bg-[var(--color-bg-container)] transition-colors cursor-pointer"
            >
              <Mic className="h-4 w-4" />
            </button>
          )}
          <Button
            type="submit"
            size="sm"
            variant="primary"
            disabled={!draft.trim() || isAsking || isCompletingSocratic}
            aria-label={L({
              pt: 'Enviar pergunta ao Tutor Kudu',
              en: 'Send question to Tutor Kudu',
              fr: 'Envoyer la question au Tuteur Kudu',
            })}
            className="h-10 px-3"
          >
            <Send className="h-3.5 w-3.5" />
          </Button>
        </form>
        <p className="mt-1.5 text-center text-[10px] leading-tight text-[var(--color-text-muted)]">
          {L({
            pt: 'O Tutor Kudu baseia-se nas tuas fontes, mas pode cometer erros. Confirma sempre informações críticas.',
            en: 'Tutor Kudu is grounded in your sources, but can make mistakes. Always verify critical information.',
            fr: 'Le Tuteur Kudu s’appuie sur vos sources, mais peut commettre des erreurs. Vérifiez toujours les informations critiques.',
          })}
        </p>
      </div>
            </>
          )}
        </>
      )}
    </aside>
  );
}
