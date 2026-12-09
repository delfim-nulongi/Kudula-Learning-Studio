import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookMarked,
  BookOpen,
  Brain,
  ClipboardCheck,
  Download,
  FileText,
  GitCompare,
  GraduationCap,
  Headphones,
  Layers,
  LayoutDashboard,
  Lightbulb,
  Loader2,
  Network,
  PanelLeft,
  PanelRight,
  Presentation,
  Quote,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { Button } from '@/src/components/ui/Button';
import { RichTutorText } from '@/src/components/ui/RichTutorText';
import { ErrorState } from '@/src/components/ui/States';
import { kudulaApi, KudulaApiError } from '@/src/lib/api/client';
import { pickLocale } from '@/src/lib/i18n';
import { emitKuduEvent } from '@/src/lib/kudu/kuduEventBus';
import { useApp } from '@/src/stores/appContext';
import type {
  CanonicalStudioTabId,
  DocumentChunk,
  KuduVoiceMode,
  KuduVoiceVisualAid,
  LibraryDocument,
  ListenSegment,
  MindMapNode,
  PracticalCaseDifficulty,
  PracticalCaseDomain,
  SocraticIntent,
  StudioAnalysisSynthesis,
  StudioApprovalProposal,
  StudioArtifact,
  StudioChatMessage,
  StudioCitation,
  StudioComparisonMatrix,
  StudioLayeredSummary,
  StudioMindMap,
  StudioOntologyGraph,
  StudioPracticalExamples,
  StudioSemanticGraph,
  StudioSession,
  StudioTabId,
  StudyProgramModule,
  TutorActionKind,
  TutorPedagogicalMode,
} from '@/src/types/contracts';
import { AddSourcesModal } from './AddSourcesModal';
import { HumanApprovalTab } from './HumanApprovalTab';
import { OverviewTab } from './OverviewTab';
import { RagCitationsTab } from './RagCitationsTab';
import { ReadingWorkspaceTab } from './ReadingWorkspaceTab';
import { StudioLeftSidebar } from './StudioLeftSidebar';
import { TheoreticalProgramTab } from './TheoreticalProgramTab';
import { TutorKuduPanel } from './TutorKuduPanel';
import { AnalysisSynthesisTab } from './f3/AnalysisSynthesisTab';
import { ComparisonMatrixTab } from './f3/ComparisonMatrixTab';
import { ExportReportModal } from './f3/ExportReportModal';
import { LayeredSummaryTab } from './f3/LayeredSummaryTab';
import { ListenModeTab } from './f3/ListenModeTab';
import { MindMapTab } from './f3/MindMapTab';
import { OntologyGraphTab } from './f3/OntologyGraphTab';
import { PracticalExamplesTab } from './f3/PracticalExamplesTab';
import { SemanticGraphTab } from './f3/SemanticGraphTab';
import { CourseBuilderTab } from './courses/CourseBuilderTab';
import { FlashcardsView } from './practice/FlashcardsView';
import { QuizEngineView } from './practice/QuizEngineView';
import { KuduVisualBoardModal } from './visualBoard/KuduVisualBoardModal';
import {
  createPinnedVisualAidFromMessage,
  extractVisualAidsFromMessages,
  mergeSynchronizedVisualAids,
} from './visualBoard/kuduVisualBoardUtils';

type FlowGroupId =
  | 'overview'
  | 'study'
  | 'analyze'
  | 'graphs'
  | 'courses'
  | 'practice'
  | 'program'
  | 'citations'
  | 'approvals';

function normalizeStudioTab(tab: StudioTabId): CanonicalStudioTabId {
  switch (tab) {
    case 'documents':
      return 'reading';
    case 'sources':
      return 'citations';
    case 'overview':
    case 'reading':
    case 'summary':
    case 'listen':
    case 'analysis':
    case 'comparison':
    case 'examples':
    case 'mindmap':
    case 'semantic':
    case 'ontology':
    case 'courses':
    case 'flashcards':
    case 'quiz':
    case 'program':
    case 'citations':
    case 'approvals':
      return tab;
    default:
      return 'overview';
  }
}

function getFlowGroup(tab: CanonicalStudioTabId): FlowGroupId {
  if (tab === 'reading' || tab === 'summary' || tab === 'listen') return 'study';
  if (tab === 'analysis' || tab === 'comparison' || tab === 'examples') return 'analyze';
  if (tab === 'mindmap' || tab === 'semantic' || tab === 'ontology') return 'graphs';
  if (tab === 'flashcards' || tab === 'quiz') return 'practice';
  return tab;
}

/**
 * SCR-23 — Learning Studio 1.2 Workspace Desktop (F2 + F3 Complete)
 * Organized by Study Flows:
 * - Visão Geral (SCR-27)
 * - Estudar: Leitura Activa (SCR-12) | Resumo 3 Níveis (SCR-17) | Modo Ouvir (SCR-106)
 * - Analisar: Análise & Síntese (SCR-33) | Matriz Comparativa (SCR-73) | Casos Práticos (SCR-32)
 * - Grafos: Mapa Mental & Recordação (SCR-18/97) | Proximidade Semântica (SCR-114) | Ontologia (SCR-156)
 * - Programa (SCR-28) | Citações (SCR-29) | Aprovação (SCR-98)
 * - Exportar Relatório PDF/Markdown + Guardar na Smart Library (SCR-159)
 */
export function LearningStudioView() {
  const {
    activeWorkspace,
    documents,
    documentsLoading,
    upsertLocalDocument,
    user,
    navigate,
    studioTab,
    setStudioTab,
    tutorDockState,
    setTutorDockState,
    tutorDraft,
    setTutorDraft,
    studioTargetDocId,
    studioOpenTutorSignal,
    pendingVisualBoardOpen,
    consumePendingVisualBoard,
    pendingExamLaunch,
    consumePendingExamLaunch,
    clearStudioTargetDoc,
    setStudioStatusSummary,
    openPracticeTab,
    pushToast,
    locale,
    t,
  } = useApp();

  const L = useCallback(
    <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map),
    [locale],
  );
  const retryText = L({ pt: 'Tente novamente.', en: 'Please try again.', fr: 'Veuillez réessayer.' });

  const activeTab = normalizeStudioTab(studioTab);
  const activeFlow = getFlowGroup(activeTab);

  // Remember last selected sub-tab within each study flow group
  const [lastSubTabByFlow, setLastSubTabByFlow] = useState<{
    study: CanonicalStudioTabId;
    analyze: CanonicalStudioTabId;
    graphs: CanonicalStudioTabId;
    practice: CanonicalStudioTabId;
  }>({
    study: 'reading',
    analyze: 'analysis',
    graphs: 'mindmap',
    practice: 'flashcards',
  });

  useEffect(() => {
    if (
      activeFlow === 'study' ||
      activeFlow === 'analyze' ||
      activeFlow === 'graphs' ||
      activeFlow === 'practice'
    ) {
      setLastSubTabByFlow((prev) =>
        prev[activeFlow] === activeTab ? prev : { ...prev, [activeFlow]: activeTab },
      );
    }
  }, [activeFlow, activeTab]);

  const [session, setSession] = useState<StudioSession | null>(null);
  const [loadingSession, setLoadingSession] = useState(true);
  const [sessionError, setSessionError] = useState<string | null>(null);

  const [chunksByDocId, setChunksByDocId] = useState<Record<string, DocumentChunk[]>>({});
  const [chunksLoading, setChunksLoading] = useState(false);
  const [highlightedChunkId, setHighlightedChunkId] = useState<string | null>(null);

  const [sourcesModalOpen, setSourcesModalOpen] = useState(false);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [savingSources, setSavingSources] = useState(false);
  const [isAsking, setIsAsking] = useState(false);
  const [isSwitchingTutorMode, setIsSwitchingTutorMode] = useState(false);
  const [isCompletingSocratic, setIsCompletingSocratic] = useState(false);
  const [streamingUserPrompt, setStreamingUserPrompt] = useState<string | null>(null);
  const [streamingTutorText, setStreamingTutorText] = useState('');
  const [streamingStage, setStreamingStage] = useState<string | null>(null);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const tutorAbortRef = useRef<AbortController | null>(null);
  const stopEditIntentRef = useRef(false);

  const [isGeneratingOverview, setIsGeneratingOverview] = useState(false);
  const [isGeneratingProgram, setIsGeneratingProgram] = useState(false);
  const [decidingProposalId, setDecidingProposalId] = useState<string | null>(null);

  // Phase F3 busy states (keyed by operation to keep UI crisp & localized)
  const [f3Busy, setF3Busy] = useState<string | null>(null);
  const [summaryStage, setSummaryStage] = useState<string | null>(null);
  const summaryAbortRef = useRef<AbortController | null>(null);

  const [selectedArtifact, setSelectedArtifact] = useState<StudioArtifact | null>(null);
  const [sourcesDrawerOpen, setSourcesDrawerOpen] = useState(false);
  const [desktopSourcesCollapsed, setDesktopSourcesCollapsed] = useState(false);
  const [mobileTutorOpen, setMobileTutorOpen] = useState(
    () => Boolean(pendingExamLaunch) && typeof window !== 'undefined' && window.innerWidth < 1280,
  );
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [voiceLaunchSignal, setVoiceLaunchSignal] = useState(0);
  const [voiceLaunchMode, setVoiceLaunchMode] = useState<KuduVoiceMode | null>(null);
  const [visualBoardOpen, setVisualBoardOpen] = useState(false);
  const [voiceVisualAids, setVoiceVisualAids] = useState<KuduVoiceVisualAid[]>([]);
  const [pinnedVisualAids, setPinnedVisualAids] = useState<KuduVoiceVisualAid[]>([]);
  const [savedCoursesCount, setSavedCoursesCount] = useState<number>(0);

  const handleLaunchVoiceFromDocument = useCallback(() => {
    setVoiceLaunchMode('document_study');
    setVoiceLaunchSignal((n) => n + 1);
    setVoiceOpen(true);
    setTutorDockState('expanded');
    if (typeof window !== 'undefined' && window.innerWidth < 1280) {
      setMobileTutorOpen(true);
    }
  }, [setTutorDockState]);

  const handleOpenVisualBoard = useCallback(() => {
    setMobileTutorOpen(false);
    setVisualBoardOpen(true);
  }, []);

  const handlePinMessageToVisualBoard = useCallback(
    (msg: StudioChatMessage) => {
      const aid = createPinnedVisualAidFromMessage(msg, locale);
      setPinnedVisualAids((prev) => [aid, ...prev.filter((item) => item.id !== aid.id)]);
      setMobileTutorOpen(false);
      setVisualBoardOpen(true);
    },
    [locale],
  );

  const handleRemovePinnedVisualAid = useCallback((aidId: string) => {
    setPinnedVisualAids((prev) => prev.filter((item) => item.id !== aidId));
  }, []);

  const handleSwitchVisualBoardToVoice = useCallback(() => {
    setVisualBoardOpen(false);
    setVoiceOpen(true);
    setTutorDockState('expanded');
    if (typeof window !== 'undefined' && window.innerWidth < 1280) {
      setMobileTutorOpen(true);
    }
  }, [setTutorDockState]);

  // Open Tutor drawer on narrow viewports when explicitly triggered (e.g. Step 4 Tutor Kudu RAG)
  const lastTutorSignalRef = useRef(studioOpenTutorSignal);
  useEffect(() => {
    if (studioOpenTutorSignal > lastTutorSignalRef.current) {
      lastTutorSignalRef.current = studioOpenTutorSignal;
      if (typeof window !== 'undefined' && window.innerWidth < 1280) {
        setMobileTutorOpen(true);
      }
    }
  }, [studioOpenTutorSignal]);

  // Open decoupled Synchronized Visual Board when launched from Tutor Kudu on any other route
  useEffect(() => {
    if (pendingVisualBoardOpen) {
      consumePendingVisualBoard();
      setVisualBoardOpen(true);
    }
  }, [pendingVisualBoardOpen, consumePendingVisualBoard]);

  // Ensure Tutor Kudu drawer opens cleanly on narrow screens when Exam Mode is launched from Dashboard
  useEffect(() => {
    if (!pendingExamLaunch) return;
    setVoiceOpen(false);
    if (typeof window !== 'undefined' && window.innerWidth < 1280) {
      setMobileTutorOpen(true);
    }
  }, [pendingExamLaunch]);

  useEffect(() => {
    return () => {
      tutorAbortRef.current?.abort();
      summaryAbortRef.current?.abort();
    };
  }, []);

  const workspaceId = activeWorkspace?.id ?? null;

  // Emit first meaningful workspace entry (WELCOME once per session, SILENT_MENTOR thereafter)
  useEffect(() => {
    if (!workspaceId) return;
    setVoiceVisualAids([]);
    setPinnedVisualAids([]);
    emitKuduEvent({
      type: 'workspace_entered',
      source: 'LearningStudioView',
    });
  }, [workspaceId]);

  const textExtractedVisualAids = useMemo(
    () => (session ? extractVisualAidsFromMessages(session.messages, locale) : []),
    [session, locale],
  );

  const synchronizedVisualAids = useMemo(
    () => mergeSynchronizedVisualAids(pinnedVisualAids, voiceVisualAids, textExtractedVisualAids),
    [pinnedVisualAids, voiceVisualAids, textExtractedVisualAids],
  );

  const pinnedAidIds = useMemo(
    () => new Set(pinnedVisualAids.map((aid) => aid.id)),
    [pinnedVisualAids],
  );

  const pinnedMessageIds = useMemo(
    () =>
      new Set(
        pinnedVisualAids
          .filter((aid) => aid.id.startsWith('pinned_'))
          .map((aid) => aid.id.slice('pinned_'.length)),
      ),
    [pinnedVisualAids],
  );

  // Phase 2 KUI behavioral micro-telemetry + KUDU contextual study state sync
  const lastTrackedTabRef = useRef<CanonicalStudioTabId>(activeTab);
  useEffect(() => {
    if (!workspaceId || activeTab === lastTrackedTabRef.current) return;
    lastTrackedTabRef.current = activeTab;

    if (activeTab === 'reading') {
      emitKuduEvent({ type: 'document_opened', source: 'LearningStudioView' });
    } else if (activeTab === 'citations' || activeTab === 'comparison') {
      emitKuduEvent({ type: 'source_verification_started', source: 'LearningStudioView' });
    } else if (activeTab === 'analysis') {
      emitKuduEvent({ type: 'document_analysis_started', source: 'LearningStudioView' });
    } else {
      emitKuduEvent({ type: 'studio_activity_started', source: 'LearningStudioView' });
    }

    const formatByTab: Partial<Record<CanonicalStudioTabId, string>> = {
      listen: 'audio_voice',
      mindmap: 'visual_diagrams',
      semantic: 'visual_diagrams',
      ontology: 'visual_diagrams',
      examples: 'practical_examples',
      reading: 'text',
      summary: 'text',
      comparison: 'step_by_step',
      analysis: 'step_by_step',
    };
    const format = formatByTab[activeTab];
    if (!format) return;

    void kudulaApi
      .recordKuiEvent({
        eventType: 'format_selected',
        module: 'studio',
        contextId: workspaceId,
        properties: { format, tab: activeTab },
      })
      .catch(() => {
        // Telemetry is strictly non-blocking and silent on opt-out or transient error
      });
  }, [activeTab, workspaceId]);

  const loadSession = useCallback(async () => {
    if (!workspaceId) return;
    setLoadingSession(true);
    setSessionError(null);
    try {
      const res = await kudulaApi.getStudioSession(workspaceId);
      setSession(res.data);
    } catch (err) {
      setSessionError(
        err instanceof KudulaApiError
          ? err.problem.detail
          : L({
              pt: 'Não foi possível carregar a sessão do Learning Studio.',
              en: 'Could not load the Learning Studio session.',
              fr: 'Impossible de charger la session du Learning Studio.',
            }),
      );
    } finally {
      setLoadingSession(false);
    }
  }, [workspaceId, L]);

  useEffect(() => {
    void loadSession();
  }, [loadSession]);

  useEffect(() => {
    if (!workspaceId) return;
    let cancelled = false;
    kudulaApi
      .listCourses(workspaceId)
      .then((res) => {
        if (!cancelled) setSavedCoursesCount(res.data.length);
      })
      .catch(() => {
        // Non-blocking counter preload
      });
    return () => {
      cancelled = true;
    };
  }, [workspaceId]);

  // Sync real session metrics to ContextualBottomBar
  useEffect(() => {
    if (!session) return;
    setStudioStatusSummary({
      linkedCount: session.linkedDocumentIds.length,
      citationCount: session.citations.length,
      pendingApprovals: session.approvals.filter((a) => a.status === 'pending').length,
      lastSavedAt: session.updatedAt,
    });
  }, [session, setStudioStatusSummary]);

  // Detect optional ?docId=<id> deep-link query param as fallback alongside studioTargetDocId
  const [urlTargetDocId, setUrlTargetDocId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const param = new URLSearchParams(window.location.search).get('docId')?.trim();
      return param || null;
    } catch {
      return null;
    }
  });
  const fetchedMissingTargetRef = useRef<Set<string>>(new Set());
  const linkingTargetDocIdRef = useRef<string | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Handle direct handoff from Smart Library card ("Studio" button), Import Step 4, or ?docId=<id>
  useEffect(() => {
    const requestedDocId = studioTargetDocId || urlTargetDocId;
    if (!requestedDocId || !session || !workspaceId) return;
    if (linkingTargetDocIdRef.current === requestedDocId) return;

    const matchedDoc = documents.find((d) => d.id === requestedDocId);

    // If documents are still loading, wait until hydration completes without dropping the target ID
    if (!matchedDoc && documentsLoading) {
      return;
    }

    // If not in local list yet (e.g. cold deep-link via ?docId=), fetch directly from API once
    if (!matchedDoc) {
      if (!fetchedMissingTargetRef.current.has(requestedDocId)) {
        fetchedMissingTargetRef.current.add(requestedDocId);
        void kudulaApi
          .getDocument(requestedDocId)
          .then((res) => {
            if (isMountedRef.current) {
              upsertLocalDocument(res.data);
            }
          })
          .catch(() => {
            if (isMountedRef.current) {
              setUrlTargetDocId(null);
              clearStudioTargetDoc();
            }
          });
      } else {
        setUrlTargetDocId(null);
        clearStudioTargetDoc();
      }
      return;
    }

    if (matchedDoc.status !== 'ready') {
      setUrlTargetDocId(null);
      clearStudioTargetDoc();
      return;
    }

    const readyIds = new Set(documents.filter((d) => d.status === 'ready').map((d) => d.id));
    const validExistingIds = session.linkedDocumentIds.filter((id) => readyIds.has(id));
    const nextIds = validExistingIds.includes(matchedDoc.id)
      ? validExistingIds
      : [matchedDoc.id, ...validExistingIds];

    linkingTargetDocIdRef.current = matchedDoc.id;

    // Optimistically activate the selected document immediately so Leitor Activo & Tutor Kudu load without flashing empty
    setSession((prev) =>
      prev
        ? {
            ...prev,
            linkedDocumentIds: nextIds,
            activeDocumentId: matchedDoc.id,
          }
        : prev,
    );

    setUrlTargetDocId(null);
    clearStudioTargetDoc();

    void kudulaApi
      .updateStudioSources(workspaceId, {
        linkedDocumentIds: nextIds,
        activeDocumentId: matchedDoc.id,
      })
      .then((res) => {
        if (isMountedRef.current) {
          setSession(res.data);
        }
      })
      .catch((err) => {
        if (isMountedRef.current) {
          pushToast({
            tone: 'warning',
            title: L({
              pt: 'Não foi possível vincular automaticamente a fonte',
              en: 'Could not auto-link the selected source',
              fr: 'Impossible de lier automatiquement la source sélectionnée',
            }),
            description:
              err instanceof KudulaApiError
                ? err.problem.detail
                : L({
                    pt: 'Use "Adicionar Fontes" para vincular o documento manualmente.',
                    en: 'Use "Add Sources" to link the document manually.',
                    fr: 'Utilisez « Ajouter des sources » pour lier le document manuellement.',
                  }),
          });
        }
      })
      .finally(() => {
        if (linkingTargetDocIdRef.current === matchedDoc.id) {
          linkingTargetDocIdRef.current = null;
        }
      });
  }, [
    studioTargetDocId,
    urlTargetDocId,
    session,
    workspaceId,
    documents,
    documentsLoading,
    clearStudioTargetDoc,
    upsertLocalDocument,
    pushToast,
    L,
  ]);

  // Load verified passages (chunks) for the active reading document
  const activeDocId = session?.activeDocumentId ?? null;
  useEffect(() => {
    if (!activeDocId) return;
    if (chunksByDocId[activeDocId]) return;

    let cancelled = false;
    setChunksLoading(true);
    kudulaApi
      .getDocumentChunks(activeDocId)
      .then((res) => {
        if (!cancelled) {
          setChunksByDocId((prev) => ({ ...prev, [activeDocId]: res.data }));
        }
      })
      .catch(() => {
        // Leave uncached on transient failure so subsequent opens re-fetch live chunks
      })
      .finally(() => {
        if (!cancelled) setChunksLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeDocId, chunksByDocId]);

  const handleDocumentUpdated = useCallback(
    (updatedDoc: LibraryDocument) => {
      upsertLocalDocument(updatedDoc);
      setChunksLoading(true);
      kudulaApi
        .getDocumentChunks(updatedDoc.id)
        .then((res) => {
          setChunksByDocId((prev) => ({ ...prev, [updatedDoc.id]: res.data }));
        })
        .catch(() => {
          // Keep existing cached passages if chunk reload fails transiently
        })
        .finally(() => {
          setChunksLoading(false);
        });
    },
    [upsertLocalDocument],
  );

  const linkedDocuments = useMemo(() => {
    if (!session) return [];
    const byId = new Map(documents.map((d) => [d.id, d]));
    return session.linkedDocumentIds
      .map((id) => byId.get(id))
      .filter((d): d is NonNullable<typeof d> => Boolean(d && d.status === 'ready'));
  }, [session, documents]);

  const activeDocument = useMemo(
    () =>
      linkedDocuments.find((d) => d.id === session?.activeDocumentId) ?? linkedDocuments[0] ?? null,
    [linkedDocuments, session?.activeDocumentId],
  );

  const activeChunks = activeDocument ? (chunksByDocId[activeDocument.id] ?? []) : [];

  const handleSaveSources = async (nextLinkedIds: string[]) => {
    if (!workspaceId) return;
    setSavingSources(true);
    try {
      const nextActive =
        session?.activeDocumentId && nextLinkedIds.includes(session.activeDocumentId)
          ? session.activeDocumentId
          : nextLinkedIds[0] ?? null;
      const res = await kudulaApi.updateStudioSources(workspaceId, {
        linkedDocumentIds: nextLinkedIds,
        activeDocumentId: nextActive,
      });
      setSession(res.data);
      setSourcesModalOpen(false);
      pushToast({
        tone: 'success',
        title: L({
          pt: 'Fontes do Estúdio actualizadas',
          en: 'Studio sources updated',
          fr: 'Sources du Studio mises à jour',
        }),
        description: L({
          pt: `${nextLinkedIds.length} ${nextLinkedIds.length === 1 ? 'documento vinculado' : 'documentos vinculados'} ao workspace.`,
          en: `${nextLinkedIds.length} ${nextLinkedIds.length === 1 ? 'document linked' : 'documents linked'} to the workspace.`,
          fr: `${nextLinkedIds.length} ${nextLinkedIds.length === 1 ? 'document lié' : 'documents liés'} à l'espace.`,
        }),
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Erro ao actualizar fontes',
          en: 'Failed to update sources',
          fr: 'Erreur lors de la mise à jour des sources',
        }),
        description: err instanceof KudulaApiError ? err.problem.detail : retryText,
      });
    } finally {
      setSavingSources(false);
    }
  };

  const handleSelectDocument = async (docId: string) => {
    if (!workspaceId || !session) return;
    setSourcesDrawerOpen(false);
    setStudioTab('reading');
    if (session.activeDocumentId === docId) return;

    try {
      const res = await kudulaApi.updateStudioSources(workspaceId, {
        linkedDocumentIds: session.linkedDocumentIds,
        activeDocumentId: docId,
      });
      setSession(res.data);
    } catch {
      setSession((prev) => (prev ? { ...prev, activeDocumentId: docId } : prev));
    }
  };

  const handleOpenCitation = async (citation: StudioCitation) => {
    setHighlightedChunkId(citation.chunkId);
    setStudioTab('reading');
    setMobileTutorOpen(false);

    if (workspaceId && session && session.activeDocumentId !== citation.documentId) {
      const nextLinked = session.linkedDocumentIds.includes(citation.documentId)
        ? session.linkedDocumentIds
        : [citation.documentId, ...session.linkedDocumentIds];
      try {
        const res = await kudulaApi.updateStudioSources(workspaceId, {
          linkedDocumentIds: nextLinked,
          activeDocumentId: citation.documentId,
        });
        setSession(res.data);
      } catch {
        setSession((prev) => (prev ? { ...prev, activeDocumentId: citation.documentId } : prev));
      }
    }
  };

  const openTutorWithDraft = (draft: string) => {
    if (tutorDockState !== 'expanded') {
      setTutorDockState('expanded');
    }
    setMobileTutorOpen(true);
    setTutorDraft(draft);
  };

  const handleAskTutor = async (params: {
    message: string;
    actionKind?: TutorActionKind;
    focusedChunkId?: string | null;
    pedagogicalMode?: TutorPedagogicalMode;
    oneOffSocratic?: boolean;
    socraticIntent?: SocraticIntent;
  }) => {
    if (!workspaceId) return;
    tutorAbortRef.current?.abort();
    const controller = new AbortController();
    tutorAbortRef.current = controller;
    stopEditIntentRef.current = false;

    const effectiveMode: TutorPedagogicalMode = params.oneOffSocratic
      ? 'socratic'
      : params.pedagogicalMode ?? session?.socraticState?.mode ?? 'normal';

    setIsAsking(true);
    setEditingMessageId(null);
    setStreamingUserPrompt(params.message);
    setStreamingTutorText('');
    setStreamingStage(
      effectiveMode === 'socratic'
        ? L({
            pt: 'A analisar o teu raciocínio e preparar orientação socrática...',
            en: 'Analyzing your reasoning and preparing Socratic guidance...',
            fr: 'Analyse de votre raisonnement et préparation de l’orientation socratique...',
          })
        : L({
            pt: 'A consultar fontes ligadas...',
            en: 'Consulting linked sources...',
            fr: 'Consultation des sources liées...',
          }),
    );

    try {
      const res = await kudulaApi.askTutorKuduStream(
        workspaceId,
        {
          message: params.message,
          activeDocumentId: activeDocument?.id ?? null,
          focusedChunkId: params.focusedChunkId ?? highlightedChunkId,
          actionKind: params.actionKind,
          pedagogicalMode: params.pedagogicalMode,
          oneOffSocratic: params.oneOffSocratic,
          socraticIntent: params.socraticIntent,
        },
        {
          onStatus: (stage) => setStreamingStage(stage),
          onDelta: (text) => setStreamingTutorText((prev) => prev + text),
        },
        controller.signal,
      );
      setSession(res.session);
      const latestTutor = [...res.session.messages].reverse().find((m) => m.role === 'tutor');
      const hasCitationGap = Boolean(
        latestTutor &&
          linkedDocuments.length > 0 &&
          latestTutor.citations.length === 0 &&
          effectiveMode !== 'socratic',
      );
      emitKuduEvent({
        type: 'tutor_response_completed',
        source: 'LearningStudioView',
        hasCitationGap,
        contextNote: hasCitationGap
          ? L({
              pt: 'Resposta sem citação directa nas fontes ligadas — recomenda-se verificação.',
              en: 'Response has no direct citation in linked sources — verify carefully.',
              fr: 'Réponse sans citation directe dans les sources liées — vérification recommandée.',
            })
          : undefined,
      });
    } catch (err) {
      emitKuduEvent({
        type: 'operation_failed',
        source: 'LearningStudioView',
      });
      if (err instanceof DOMException && err.name === 'AbortError') {
        const shouldOpenEditor = stopEditIntentRef.current;
        // Allow server close handler a brief moment to persist the partial streamed response
        await new Promise((resolve) => setTimeout(resolve, 350));
        try {
          const fresh = await kudulaApi.getStudioSession(workspaceId);
          setSession(fresh.data);
          if (shouldOpenEditor) {
            const lastTutor = [...fresh.data.messages].reverse().find((m) => m.role === 'tutor');
            if (lastTutor) {
              setEditingMessageId(lastTutor.id);
            }
          }
        } catch {
          // Ignore reload error if user navigated away
        }
      } else {
        pushToast({
          tone: 'error',
          title: L({
            pt: 'Tutor Kudu indisponível',
            en: 'Tutor Kudu unavailable',
            fr: 'Tuteur Kudu indisponible',
          }),
          description:
            err instanceof KudulaApiError
              ? err.problem.detail
              : L({
                  pt: 'Não foi possível concluir a resposta do Tutor Kudu.',
                  en: 'Could not complete the Tutor Kudu response.',
                  fr: 'Impossible de terminer la réponse du Tuteur Kudu.',
                }),
        });
      }
    } finally {
      if (tutorAbortRef.current === controller) {
        tutorAbortRef.current = null;
      }
      setIsAsking(false);
      setStreamingUserPrompt(null);
      setStreamingTutorText('');
      setStreamingStage(null);
    }
  };

  const handleStopStreaming = (openEditorAfterStop = false) => {
    stopEditIntentRef.current = openEditorAfterStop;
    tutorAbortRef.current?.abort();
  };

  const handleChangeTutorMode = async (mode: TutorPedagogicalMode) => {
    if (!workspaceId || isSwitchingTutorMode || isAsking) return;
    const currentMode = session?.socraticState?.mode ?? 'normal';
    if (currentMode === mode) return;
    setIsSwitchingTutorMode(true);
    try {
      const res = await kudulaApi.updateTutorMode(workspaceId, mode);
      setSession(res.data);
      pushToast({
        tone: 'info',
        title:
          mode === 'socratic'
            ? L({
                pt: 'Modo Socrático activado',
                en: 'Socratic Mode enabled',
                fr: 'Mode Socratique activé',
              })
            : L({
                pt: 'Modo Normal activado',
                en: 'Normal Mode enabled',
                fr: 'Mode Normal activé',
              }),
        description:
          mode === 'socratic'
            ? L({
                pt: 'O Tutor Kudu vai orientar o teu raciocínio com perguntas progressivas e pistas.',
                en: 'Tutor Kudu will guide your reasoning with progressive questions and hints.',
                fr: 'Le Tuteur Kudu guidera votre raisonnement avec des questions progressives et des indices.',
              })
            : L({
                pt: 'O histórico foi preservado e o Tutor Kudu voltou às respostas directas.',
                en: 'Your conversation history is preserved and Tutor Kudu returned to direct answers.',
                fr: 'Votre historique est conservé et le Tuteur Kudu est revenu aux réponses directes.',
              }),
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Não foi possível alternar o modo',
          en: 'Could not switch mode',
          fr: 'Impossible de changer de mode',
        }),
        description:
          err instanceof KudulaApiError ? err.problem.detail : retryText,
      });
    } finally {
      setIsSwitchingTutorMode(false);
    }
  };

  const handleCompleteSocraticSession = async (input?: {
    studentConclusion?: string;
    switchToNormal?: boolean;
  }) => {
    if (!workspaceId || isCompletingSocratic || isAsking) return;
    setIsCompletingSocratic(true);
    try {
      const res = await kudulaApi.completeSocraticSession(workspaceId, input);
      setSession(res.data.session);
      pushToast({
        tone: 'success',
        title: L({
          pt: 'Síntese socrática gerada',
          en: 'Socratic synthesis generated',
          fr: 'Synthèse socratique générée',
        }),
        description: L({
          pt: 'A síntese e as evidências observadas foram guardadas na sessão e nos artefactos.',
          en: 'The synthesis and observed learning evidence were saved to your session and artifacts.',
          fr: 'La synthèse et les preuves observées ont été enregistrées dans votre session et artefacts.',
        }),
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Não foi possível gerar a síntese',
          en: 'Could not generate synthesis',
          fr: 'Impossible de générer la synthèse',
        }),
        description:
          err instanceof KudulaApiError ? err.problem.detail : retryText,
      });
    } finally {
      setIsCompletingSocratic(false);
    }
  };

  const handleUpdateTutorMessage = async (messageId: string, content: string) => {
    if (!workspaceId) return;
    try {
      const res = await kudulaApi.updateStudioMessage(workspaceId, messageId, content);
      setSession(res.data);
      pushToast({
        tone: 'success',
        title: L({
          pt: 'Resposta actualizada',
          en: 'Response updated',
          fr: 'Réponse mise à jour',
        }),
        description: L({
          pt: 'As suas alterações à resposta do Tutor Kudu foram guardadas na sessão.',
          en: 'Your edits to the Tutor Kudu response were saved to the session.',
          fr: 'Vos modifications de la réponse du Tuteur Kudu ont été enregistrées dans la session.',
        }),
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Erro ao guardar edição',
          en: 'Failed to save edit',
          fr: "Erreur lors de l'enregistrement de la modification",
        }),
        description: err instanceof KudulaApiError ? err.problem.detail : retryText,
      });
      throw err;
    }
  };

  const handleAskAboutChunk = (chunk: DocumentChunk) => {
    setHighlightedChunkId(chunk.id);
    openTutorWithDraft(
      L({
        pt: `Explica-me melhor a Passagem #${chunk.index} (Pág. ${chunk.pageNumber} — ${chunk.sectionHeading}) de "${chunk.documentTitle}".`,
        en: `Explain Passage #${chunk.index} (p. ${chunk.pageNumber} — ${chunk.sectionHeading}) from "${chunk.documentTitle}" in more detail.`,
        fr: `Explique-moi plus en détail le passage #${chunk.index} (p. ${chunk.pageNumber} — ${chunk.sectionHeading}) de « ${chunk.documentTitle} ».`,
      }),
    );
  };

  const handleSaveMessageArtifact = async (msg: StudioChatMessage) => {
    if (!workspaceId) return;
    const shortTitle =
      msg.content
        .split('\n')[0]
        .replace(/[#*_]/g, '')
        .trim()
        .slice(0, 72) ||
      L({
        pt: 'Síntese do Tutor Kudu',
        en: 'Tutor Kudu Synthesis',
        fr: 'Synthèse du Tuteur Kudu',
      });
    try {
      const res = await kudulaApi.saveStudioArtifact(workspaceId, {
        title: shortTitle,
        content: msg.content,
        kind: 'summary',
        messageId: msg.id,
        citationIds: msg.citations.map((c) => c.id),
      });
      setSession(res.data);
      pushToast({
        tone: 'success',
        title: L({ pt: 'Artefacto guardado', en: 'Artifact saved', fr: 'Artefact enregistré' }),
        description: L({
          pt: `"${shortTitle}" foi adicionado à sessão do workspace.`,
          en: `"${shortTitle}" was added to the workspace session.`,
          fr: `« ${shortTitle} » a été ajouté à la session de l'espace.`,
        }),
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Falha ao guardar artefacto',
          en: 'Failed to save artifact',
          fr: "Échec de l'enregistrement de l'artefact",
        }),
        description: err instanceof KudulaApiError ? err.problem.detail : retryText,
      });
    }
  };

  const handleDeleteArtifact = async (artifactId: string) => {
    if (!workspaceId) return;
    try {
      const res = await kudulaApi.deleteStudioArtifact(workspaceId, artifactId);
      setSession(res.data);
      if (selectedArtifact?.id === artifactId) setSelectedArtifact(null);
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Falha ao eliminar artefacto',
          en: 'Failed to delete artifact',
          fr: "Échec de la suppression de l'artefact",
        }),
        description: err instanceof KudulaApiError ? err.problem.detail : retryText,
      });
    }
  };

  const handleGenerateOverview = async () => {
    if (!workspaceId) return;
    setIsGeneratingOverview(true);
    try {
      const res = await kudulaApi.generateOverviewProposal(workspaceId);
      setSession(res.data.session);
      setStudioTab('approvals');
      pushToast({
        tone: 'info',
        title: L({
          pt: 'Proposta de Visão Geral pronta (SCR-98)',
          en: 'Overview proposal ready (SCR-98)',
          fr: "Proposition de vue d'ensemble prête (SCR-98)",
        }),
        description: L({
          pt: 'Reveja o resumo proposto e clique em Aprovar e Aplicar.',
          en: 'Review the proposed summary and click Approve & Apply.',
          fr: 'Examinez le résumé proposé et cliquez sur Approuver et appliquer.',
        }),
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Erro ao gerar Visão Geral',
          en: 'Failed to generate Overview',
          fr: "Erreur lors de la génération de la vue d'ensemble",
        }),
        description: err instanceof KudulaApiError ? err.problem.detail : retryText,
      });
    } finally {
      setIsGeneratingOverview(false);
    }
  };

  const handleGenerateProgram = async (focusPrompt?: string) => {
    if (!workspaceId) return;
    setIsGeneratingProgram(true);
    try {
      const res = await kudulaApi.generateProgramProposal(workspaceId, focusPrompt);
      setSession(res.data.session);
      setStudioTab('approvals');
      pushToast({
        tone: 'info',
        title: L({
          pt: 'Proposta de Programa Teórico pronta (SCR-98)',
          en: 'Theoretical Program proposal ready (SCR-98)',
          fr: 'Proposition de programme théorique prête (SCR-98)',
        }),
        description: L({
          pt: 'Reveja os módulos sugeridos pelo Tutor Kudu antes de os aplicar.',
          en: 'Review the modules suggested by Tutor Kudu before applying them.',
          fr: 'Examinez les modules suggérés par le Tuteur Kudu avant de les appliquer.',
        }),
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Erro ao gerar Programa Teórico',
          en: 'Failed to generate Theoretical Program',
          fr: 'Erreur lors de la génération du programme théorique',
        }),
        description: err instanceof KudulaApiError ? err.problem.detail : retryText,
      });
    } finally {
      setIsGeneratingProgram(false);
    }
  };

  const handleDecideProposal = async (
    proposalId: string,
    decision: 'approve' | 'reject',
    refinementNote?: string,
  ) => {
    if (!workspaceId) return;
    const prop = session?.approvals.find((a) => a.id === proposalId);
    setDecidingProposalId(proposalId);
    try {
      const res = await kudulaApi.decideStudioProposal(workspaceId, proposalId, {
        decision,
        refinementNote,
      });
      setSession(res.data);
      pushToast({
        tone: decision === 'approve' ? 'success' : 'info',
        title:
          decision === 'approve'
            ? L({
                pt: 'Alteração aprovada e aplicada',
                en: 'Change approved and applied',
                fr: 'Modification approuvée et appliquée',
              })
            : L({ pt: 'Proposta rejeitada', en: 'Proposal rejected', fr: 'Proposition rejetée' }),
        description:
          decision === 'approve'
            ? L({
                pt: 'O workspace foi actualizado e guardado na sua sessão.',
                en: 'The workspace was updated and saved to your session.',
                fr: "L'espace a été mis à jour et enregistré dans votre session.",
              })
            : L({
                pt: 'O estado anterior do workspace foi mantido sem alterações.',
                en: 'The previous workspace state was kept unchanged.',
                fr: "L'état précédent de l'espace a été conservé sans modification.",
              }),
      });
      if (decision === 'approve' && prop) {
        setStudioTab(prop.target === 'program' ? 'program' : 'overview');
      }
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Erro ao registar decisão',
          en: 'Failed to record decision',
          fr: "Erreur lors de l'enregistrement de la décision",
        }),
        description: err instanceof KudulaApiError ? err.problem.detail : retryText,
      });
    } finally {
      setDecidingProposalId(null);
    }
  };

  const handleAskProposalRefinement = (proposal: StudioApprovalProposal, note: string) => {
    openTutorWithDraft(
      note.trim()
        ? L({
            pt: `Quero ajustar a proposta "${proposal.title}": ${note.trim()}`,
            en: `I want to adjust the proposal "${proposal.title}": ${note.trim()}`,
            fr: `Je souhaite ajuster la proposition « ${proposal.title} » : ${note.trim()}`,
          })
        : L({
            pt: `Quero refinar a proposta "${proposal.title}". Podes simplificar ou ajustar o foco?`,
            en: `I want to refine the proposal "${proposal.title}". Can you simplify or adjust its focus?`,
            fr: `Je souhaite affiner la proposition « ${proposal.title} ». Peux-tu simplifier ou ajuster l'orientation ?`,
          }),
    );
  };

  const handleAddNote = async (input: {
    documentId: string;
    chunkId?: string;
    pageNumber: number;
    excerpt: string;
    note: string;
  }) => {
    if (!workspaceId) return;
    try {
      const res = await kudulaApi.addStudioMarginNote(workspaceId, input);
      setSession(res.data);
      pushToast({
        tone: 'success',
        title: L({
          pt: 'Nota marginal guardada',
          en: 'Margin note saved',
          fr: 'Note marginale enregistrée',
        }),
        description: L({
          pt: `Registada na Página ${input.pageNumber}.`,
          en: `Recorded on Page ${input.pageNumber}.`,
          fr: `Enregistrée à la page ${input.pageNumber}.`,
        }),
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Erro ao guardar nota',
          en: 'Failed to save note',
          fr: "Erreur lors de l'enregistrement de la note",
        }),
        description: err instanceof KudulaApiError ? err.problem.detail : retryText,
      });
    }
  };

  const handleDeleteNote = async (noteId: string) => {
    if (!workspaceId) return;
    try {
      const res = await kudulaApi.deleteStudioMarginNote(workspaceId, noteId);
      setSession(res.data);
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Erro ao eliminar nota',
          en: 'Failed to delete note',
          fr: 'Erreur lors de la suppression de la note',
        }),
        description: err instanceof KudulaApiError ? err.problem.detail : retryText,
      });
    }
  };

  const handleUpdateProgramManual = async (modules: StudyProgramModule[]) => {
    if (!workspaceId) return;
    try {
      const res = await kudulaApi.updateStudioProgram(workspaceId, modules);
      setSession(res.data);
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Erro ao actualizar Programa Teórico',
          en: 'Failed to update Theoretical Program',
          fr: 'Erreur lors de la mise à jour du programme théorique',
        }),
        description: err instanceof KudulaApiError ? err.problem.detail : retryText,
      });
    }
  };

  // --- Phase F3 Intelligence Handlers ---
  const runF3Action = async <T,>(
    key: string,
    fn: () => Promise<{ data: T }>,
    onSuccess: (data: T) => void,
    successToast?: { title: string; description?: string },
    errorTitle = L({
      pt: 'Não foi possível concluir a operação',
      en: 'Operation could not be completed',
      fr: "Impossible de terminer l'opération",
    }),
  ) => {
    setF3Busy(key);
    try {
      const res = await fn();
      onSuccess(res.data);
      if (successToast) {
        pushToast({
          tone: 'success',
          title: successToast.title,
          description: successToast.description,
        });
      }
    } catch (err) {
      pushToast({
        tone: 'error',
        title: errorTitle,
        description: err instanceof KudulaApiError ? err.problem.detail : retryText,
      });
    } finally {
      setF3Busy(null);
    }
  };

  const handleGenerateAnalysis = (focusPrompt?: string) => {
    if (!workspaceId) return;
    void runF3Action(
      'gen:analysis',
      () => kudulaApi.generateAnalysisSynthesis(workspaceId, focusPrompt),
      (updated) => setSession(updated),
      {
        title: L({
          pt: 'Síntese analítica gerada (Rascunho IA)',
          en: 'Analytical synthesis generated (AI Draft)',
          fr: 'Synthèse analytique générée (Brouillon IA)',
        }),
        description: L({
          pt: 'Reveja os rótulos epistémicos, edite se necessário e valide o resultado.',
          en: 'Review epistemic labels, edit if needed, and validate the result.',
          fr: 'Examinez les étiquettes épistémiques, modifiez si besoin et validez le résultat.',
        }),
      },
      L({
        pt: 'Erro ao gerar Análise & Síntese',
        en: 'Failed to generate Analysis & Synthesis',
        fr: "Erreur lors de la génération de l'analyse et synthèse",
      }),
    );
  };

  const handleSaveAnalysis = (analysis: StudioAnalysisSynthesis) => {
    if (!workspaceId) return;
    void runF3Action(
      'save:analysis',
      () => kudulaApi.saveAnalysisSynthesis(workspaceId, analysis),
      (updated) => setSession(updated),
      {
        title:
          analysis.validationStatus === 'user_validated'
            ? L({
                pt: 'Síntese validada e guardada',
                en: 'Synthesis validated and saved',
                fr: 'Synthèse validée et enregistrée',
              })
            : L({
                pt: 'Alterações à síntese guardadas',
                en: 'Synthesis changes saved',
                fr: 'Modifications de la synthèse enregistrées',
              }),
      },
      L({
        pt: 'Erro ao guardar síntese',
        en: 'Failed to save synthesis',
        fr: "Erreur lors de l'enregistrement de la synthèse",
      }),
    );
  };

  const handleGenerateSummary = async (documentId?: string | null) => {
    if (!workspaceId) return;
    summaryAbortRef.current?.abort();
    const controller = new AbortController();
    summaryAbortRef.current = controller;

    setF3Busy('gen:summary');
    setSummaryStage(
      L({
        pt: 'A preparar passagens verificadas...',
        en: 'Preparing verified passages...',
        fr: 'Préparation des passages vérifiés...',
      }),
    );
    try {
      const updatedSession = await kudulaApi.generateLayeredSummaryStream(
        workspaceId,
        documentId,
        {
          onStatus: (stage) => setSummaryStage(stage),
        },
        controller.signal,
      );
      setSession(updatedSession);
      pushToast({
        tone: 'success',
        title: L({
          pt: 'Resumo em 3 níveis gerado (Rascunho IA)',
          en: '3-level summary generated (AI Draft)',
          fr: 'Résumé en 3 niveaux généré (Brouillon IA)',
        }),
        description: L({
          pt: 'Alterne entre Em 1 minuto, Essencial e Detalhado.',
          en: 'Switch between 1-Minute, Essential, and Detailed views.',
          fr: 'Basculez entre En 1 minute, Essentiel et Détaillé.',
        }),
      });
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        pushToast({
          tone: 'error',
          title: L({
            pt: 'Erro ao gerar Resumo em 3 Níveis',
            en: 'Failed to generate 3-Level Summary',
            fr: 'Erreur lors de la génération du résumé en 3 niveaux',
          }),
          description: err instanceof KudulaApiError ? err.problem.detail : retryText,
        });
      }
    } finally {
      if (summaryAbortRef.current === controller) {
        summaryAbortRef.current = null;
      }
      setF3Busy(null);
      setSummaryStage(null);
    }
  };

  const handleSaveSummary = (layeredSummary: StudioLayeredSummary) => {
    if (!workspaceId) return;
    void runF3Action(
      'save:summary',
      () => kudulaApi.saveLayeredSummary(workspaceId, layeredSummary),
      (updated) => setSession(updated),
      {
        title:
          layeredSummary.validationStatus === 'user_validated'
            ? L({
                pt: 'Resumo validado e guardado',
                en: 'Summary validated and saved',
                fr: 'Résumé validé et enregistré',
              })
            : L({ pt: 'Resumo guardado', en: 'Summary saved', fr: 'Résumé enregistré' }),
      },
      L({
        pt: 'Erro ao guardar resumo',
        en: 'Failed to save summary',
        fr: "Erreur lors de l'enregistrement du résumé",
      }),
    );
  };

  const handleGenerateMindMap = (documentId?: string | null) => {
    if (!workspaceId) return;
    emitKuduEvent({ type: 'document_analysis_started', source: 'LearningStudioView:mindmap' });
    void runF3Action(
      'gen:mindmap',
      () => kudulaApi.generateMindMap(workspaceId, documentId),
      (updated) => {
        setSession(updated);
        emitKuduEvent({
          type: 'concept_connection_identified',
          source: 'LearningStudioView:mindmap',
          confirmed: true,
        });
      },
      {
        title: L({
          pt: 'Mapa Mental gerado (Rascunho IA)',
          en: 'Mind Map generated (AI Draft)',
          fr: 'Carte mentale générée (Brouillon IA)',
        }),
        description: L({
          pt: 'Este mapa ainda não está validado — edite ramos ou active o Modo Recordação.',
          en: 'This map is not yet validated — edit branches or enable Active Recall Mode.',
          fr: 'Cette carte n’est pas encore validée — modifiez des branches ou activez le mode Rappel actif.',
        }),
      },
      L({
        pt: 'Erro ao gerar Mapa Mental',
        en: 'Failed to generate Mind Map',
        fr: 'Erreur lors de la génération de la carte mentale',
      }),
    );
  };

  const handleSaveMindMap = (mindMap: StudioMindMap) => {
    if (!workspaceId) return;
    void runF3Action(
      'save:mindmap',
      () => kudulaApi.saveMindMap(workspaceId, mindMap),
      (updated) => setSession(updated),
      {
        title:
          mindMap.validationStatus === 'user_validated'
            ? L({
                pt: 'Mapa Mental validado e guardado',
                en: 'Mind Map validated and saved',
                fr: 'Carte mentale validée et enregistrée',
              })
            : L({
                pt: 'Mapa Mental actualizado',
                en: 'Mind Map updated',
                fr: 'Carte mentale mise à jour',
              }),
      },
      L({
        pt: 'Erro ao guardar Mapa Mental',
        en: 'Failed to save Mind Map',
        fr: "Erreur lors de l'enregistrement de la carte mentale",
      }),
    );
  };

  const handleGenerateSemanticGraph = () => {
    if (!workspaceId) return;
    emitKuduEvent({ type: 'document_analysis_started', source: 'LearningStudioView:semantic' });
    void runF3Action(
      'gen:semantic',
      () => kudulaApi.generateSemanticGraph(workspaceId),
      (updated) => {
        setSession(updated);
        emitKuduEvent({
          type: 'concept_connection_identified',
          source: 'LearningStudioView:semantic',
          confirmed: true,
        });
      },
      {
        title: L({
          pt: 'Grafo de Proximidade Semântica calculado',
          en: 'Semantic Proximity Graph computed',
          fr: 'Graphe de proximité sémantique calculé',
        }),
        description: L({
          pt: 'Inspeccione ligações por similaridade e ajuste ou valide cada relação.',
          en: 'Inspect similarity links and adjust or validate each relationship.',
          fr: 'Inspectez les liens de similarité et ajustez ou validez chaque relation.',
        }),
      },
      L({
        pt: 'Erro ao calcular Grafo Semântico',
        en: 'Failed to compute Semantic Graph',
        fr: 'Erreur lors du calcul du graphe sémantique',
      }),
    );
  };

  const handleSaveSemanticGraph = (semanticGraph: StudioSemanticGraph) => {
    if (!workspaceId) return;
    void runF3Action(
      'save:semantic',
      () => kudulaApi.saveSemanticGraph(workspaceId, semanticGraph),
      (updated) => setSession(updated),
      {
        title:
          semanticGraph.validationStatus === 'user_validated'
            ? L({
                pt: 'Grafo Semântico validado',
                en: 'Semantic Graph validated',
                fr: 'Graphe sémantique validé',
              })
            : L({
                pt: 'Anotações do Grafo Semântico guardadas',
                en: 'Semantic Graph annotations saved',
                fr: 'Annotations du graphe sémantique enregistrées',
              }),
      },
      L({
        pt: 'Erro ao guardar Grafo Semântico',
        en: 'Failed to save Semantic Graph',
        fr: "Erreur lors de l'enregistrement du graphe sémantique",
      }),
    );
  };

  const handleGenerateOntology = () => {
    if (!workspaceId) return;
    emitKuduEvent({ type: 'document_analysis_started', source: 'LearningStudioView:ontology' });
    void runF3Action(
      'gen:ontology',
      () => kudulaApi.generateOntologyGraph(workspaceId),
      (updated) => {
        setSession(updated);
        emitKuduEvent({
          type: 'concept_connection_identified',
          source: 'LearningStudioView:ontology',
          confirmed: true,
        });
      },
      {
        title: L({
          pt: 'Grafo Ontológico gerado (Rascunho IA)',
          en: 'Ontology Graph generated (AI Draft)',
          fr: 'Graphe ontologique généré (Brouillon IA)',
        }),
        description: L({
          pt: 'Adicione, edite ou valide triplas conceptuais antes de as considerar finais.',
          en: 'Add, edit, or validate conceptual triples before considering them final.',
          fr: 'Ajoutez, modifiez ou validez des triplets conceptuels avant de les finaliser.',
        }),
      },
      L({
        pt: 'Erro ao gerar Grafo Ontológico',
        en: 'Failed to generate Ontology Graph',
        fr: 'Erreur lors de la génération du graphe ontologique',
      }),
    );
  };

  const handleSaveOntology = (ontologyGraph: StudioOntologyGraph) => {
    if (!workspaceId) return;
    void runF3Action(
      'save:ontology',
      () => kudulaApi.saveOntologyGraph(workspaceId, ontologyGraph),
      (updated) => setSession(updated),
      {
        title:
          ontologyGraph.validationStatus === 'user_validated'
            ? L({
                pt: 'Ontologia validada e guardada',
                en: 'Ontology validated and saved',
                fr: 'Ontologie validée et enregistrée',
              })
            : L({
                pt: 'Alterações à ontologia guardadas',
                en: 'Ontology changes saved',
                fr: "Modifications de l'ontologie enregistrées",
              }),
      },
      L({
        pt: 'Erro ao guardar Ontologia',
        en: 'Failed to save Ontology',
        fr: "Erreur lors de l'enregistrement de l'ontologie",
      }),
    );
  };

  const handleGenerateExamples = (input?: {
    domain?: 'all' | PracticalCaseDomain;
    difficulty?: PracticalCaseDifficulty;
    focusPrompt?: string;
  }) => {
    if (!workspaceId) return;
    void runF3Action(
      'gen:examples',
      () => kudulaApi.generatePracticalExamples(workspaceId, input),
      (updated) => setSession(updated),
      {
        title: L({
          pt: 'Casos práticos e analogias gerados',
          en: 'Practical cases and analogies generated',
          fr: 'Cas pratiques et analogies générés',
        }),
        description: L({
          pt: 'Registe reflexões no Diário de Bordo e valide os cenários gerados.',
          en: 'Record reflections in the Study Log and validate generated scenarios.',
          fr: 'Notez vos réflexions dans le journal de bord et validez les scénarios générés.',
        }),
      },
      L({
        pt: 'Erro ao gerar Casos Práticos',
        en: 'Failed to generate Practical Cases',
        fr: 'Erreur lors de la génération des cas pratiques',
      }),
    );
  };

  const handleSaveExamples = (practicalExamples: StudioPracticalExamples) => {
    if (!workspaceId) return;
    void runF3Action(
      'save:examples',
      () => kudulaApi.savePracticalExamples(workspaceId, practicalExamples),
      (updated) => setSession(updated),
      {
        title:
          practicalExamples.validationStatus === 'user_validated'
            ? L({
                pt: 'Casos práticos validados',
                en: 'Practical cases validated',
                fr: 'Cas pratiques validés',
              })
            : L({
                pt: 'Casos práticos guardados',
                en: 'Practical cases saved',
                fr: 'Cas pratiques enregistrés',
              }),
      },
      L({
        pt: 'Erro ao guardar Casos Práticos',
        en: 'Failed to save Practical Cases',
        fr: "Erreur lors de l'enregistrement des cas pratiques",
      }),
    );
  };

  const handleGenerateComparison = (options?: { syncFromAnalysis?: boolean }) => {
    if (!workspaceId) return;
    void runF3Action(
      'gen:comparison',
      () => kudulaApi.generateComparisonMatrix(workspaceId, options),
      (updated) => {
        setSession(updated);
        if (options?.syncFromAnalysis) {
          setStudioTab('comparison');
        }
      },
      {
        title: options?.syncFromAnalysis
          ? L({
              pt: 'Matriz Comparativa sincronizada com a Síntese',
              en: 'Comparison Matrix synced with Synthesis',
              fr: 'Matrice comparative synchronisée avec la synthèse',
            })
          : L({
              pt: 'Matriz Comparativa gerada (Rascunho IA)',
              en: 'Comparison Matrix generated (AI Draft)',
              fr: 'Matrice comparative générée (Brouillon IA)',
            }),
        description: L({
          pt: 'Edite células directamente e valide as dimensões comparadas.',
          en: 'Edit cells directly and validate compared dimensions.',
          fr: 'Modifiez les cellules directement et validez les dimensions comparées.',
        }),
      },
      L({
        pt: 'Erro ao gerar Matriz Comparativa',
        en: 'Failed to generate Comparison Matrix',
        fr: 'Erreur lors de la génération de la matrice comparative',
      }),
    );
  };

  const handleSaveComparison = (comparisonMatrix: StudioComparisonMatrix) => {
    if (!workspaceId) return;
    void runF3Action(
      'save:comparison',
      () => kudulaApi.saveComparisonMatrix(workspaceId, comparisonMatrix),
      (updated) => setSession(updated),
      {
        title:
          comparisonMatrix.validationStatus === 'user_validated'
            ? L({
                pt: 'Matriz Comparativa validada',
                en: 'Comparison Matrix validated',
                fr: 'Matrice comparative validée',
              })
            : L({
                pt: 'Matriz Comparativa guardada',
                en: 'Comparison Matrix saved',
                fr: 'Matrice comparative enregistrée',
              }),
      },
      L({
        pt: 'Erro ao guardar Matriz Comparativa',
        en: 'Failed to save Comparison Matrix',
        fr: "Erreur lors de l'enregistrement de la matrice comparative",
      }),
    );
  };

  const handlePrepareListen = (input: { documentId?: string | null; mode: 'full' | 'essential' }) => {
    if (!workspaceId) return;
    void runF3Action(
      'gen:listen',
      () => kudulaApi.prepareListenScript(workspaceId, input),
      (updated) => setSession(updated),
      {
        title: L({
          pt: 'Guião de áudio síncrono pronto',
          en: 'Synced audio script ready',
          fr: 'Script audio synchronisé prêt',
        }),
        description: L({
          pt: 'Clique em "Ouvir bloco actual" para iniciar a audição com pausas socráticas.',
          en: 'Click "Listen to current block" to start playback with Socratic pauses.',
          fr: 'Cliquez sur « Écouter le bloc actuel » pour démarrer la lecture avec pauses socratiques.',
        }),
      },
      L({
        pt: 'Erro ao preparar Modo Ouvir',
        en: 'Failed to prepare Listen Mode',
        fr: 'Erreur lors de la préparation du mode Écoute',
      }),
    );
  };

  const handleSaveReportToLibrary = async (input: {
    title: string;
    markdownContent: string;
    discipline?: string;
  }) => {
    if (!workspaceId) return;
    await runF3Action(
      'save:export-library',
      () => kudulaApi.saveExportedReportToLibrary(workspaceId, input),
      (savedDoc) => {
        upsertLocalDocument(savedDoc);
        setExportModalOpen(false);
      },
      {
        title: L({
          pt: 'Relatório guardado na Smart Library',
          en: 'Report saved to Smart Library',
          fr: 'Rapport enregistré dans la Smart Library',
        }),
        description: L({
          pt: `"${input.title}" já está disponível na sua Biblioteca e pronto para novas sessões.`,
          en: `"${input.title}" is now available in your Library and ready for new sessions.`,
          fr: `« ${input.title} » est désormais disponible dans votre bibliothèque et prêt pour de nouvelles sessions.`,
        }),
      },
      L({
        pt: 'Erro ao guardar relatório na Smart Library',
        en: 'Failed to save report to Smart Library',
        fr: "Erreur lors de l'enregistrement du rapport dans la Smart Library",
      }),
    );
  };

  const handleAskTutorAboutNode = (
    node: MindMapNode,
    options?: { socratic?: boolean },
  ) => {
    if (options?.socratic) {
      if (tutorDockState !== 'expanded') {
        setTutorDockState('expanded');
      }
      setMobileTutorOpen(true);
      const socraticPrompt = L({
        pt: `Estou no Modo Recordação do Mapa Mental focado em "${node.label}". ${
          node.recallQuestion
            ? `Guia-me socraticamente com base na questão: "${node.recallQuestion}"`
            : 'Faz-me uma pergunta socrática progressiva para testar a minha compreensão sem revelar logo a resposta.'
        }`,
        en: `I am in Mind Map Recall Mode focusing on "${node.label}". ${
          node.recallQuestion
            ? `Guide me Socratically starting from: "${node.recallQuestion}"`
            : 'Ask me a progressive Socratic question to test my understanding without giving away the answer right away.'
        }`,
        fr: `Je suis en Mode Rappel de la carte mentale sur « ${node.label} ». ${
          node.recallQuestion
            ? `Guide-moi de façon socratique à partir de : « ${node.recallQuestion} »`
            : 'Pose-moi une question socratique progressive pour tester ma compréhension sans donner la réponse immédiatement.'
        }`,
      });
      void handleAskTutor({
        message: socraticPrompt,
        oneOffSocratic: true,
        socraticIntent: 'standard',
      });
      return;
    }

    openTutorWithDraft(
      L({
        pt: `Aprofunda o conceito "${node.label}" do Mapa Mental (${node.summary}) e dá-me um exemplo concreto ancorado nas fontes activas.`,
        en: `Explore the Mind Map concept "${node.label}" (${node.summary}) in depth and give me a concrete example grounded in the active sources.`,
        fr: `Approfondis le concept « ${node.label} » de la carte mentale (${node.summary}) et donne-moi un exemple concret ancré dans les sources actives.`,
      }),
    );
  };

  const handleTrainFlashcardsFromConcept = (input: {
    topic: string;
    documentId?: string | null;
  }) => {
    const targetDocId = input.documentId ?? activeDocument?.id ?? linkedDocuments[0]?.id;
    openPracticeTab('flashcards', targetDocId ? { documentId: targetDocId } : undefined);
    pushToast({
      tone: 'info',
      title: L({
        pt: 'Flashcards prontos para revisão',
        en: 'Flashcards ready for review',
        fr: 'Flashcards prêts pour la révision',
      }),
      description: L({
        pt: `Contexto aberto para "${input.topic}". Podes estudar um deck existente ou gerar novos cartões sobre este documento.`,
        en: `Opened practice context for "${input.topic}". You can study an existing deck or generate new cards from this document.`,
        fr: `Contexte ouvert pour « ${input.topic} ». Vous pouvez étudier un paquet existant ou générer de nouvelles cartes à partir de ce document.`,
      }),
    });
  };

  const handleAskTutorAboutSegment = (segment: ListenSegment) => {
    openTutorWithDraft(
      L({
        pt: `Explica-me de forma clara o bloco "${segment.keyConcept}" (Pág. ${segment.pageNumber} de "${segment.documentTitle}"): "${segment.text.slice(0, 180)}..."`,
        en: `Clearly explain the block "${segment.keyConcept}" (p. ${segment.pageNumber} of "${segment.documentTitle}"): "${segment.text.slice(0, 180)}..."`,
        fr: `Explique-moi clairement le bloc « ${segment.keyConcept} » (p. ${segment.pageNumber} de « ${segment.documentTitle} ») : « ${segment.text.slice(0, 180)}... »`,
      }),
    );
  };

  const handleOpenListenFromSummary = (documentId?: string | null) => {
    const targetDocId = documentId ?? activeDocument?.id ?? linkedDocuments[0]?.id ?? null;
    setStudioTab('listen');
    const existingScript = session?.intelligence?.listenScript;
    if (!existingScript || (targetDocId && existingScript.documentId !== targetDocId)) {
      void handlePrepareListen({ documentId: targetDocId, mode: 'essential' });
    }
  };

  const handleAskTutorAboutSummaryCard = (input: {
    title: string;
    body: string;
    takeaway?: string;
    sectionRef?: string;
    documentTitle: string;
  }) => {
    openTutorWithDraft(
      L({
        pt: `Vamos aprofundar o tópico "${input.title}" do resumo de "${input.documentTitle}"${input.sectionRef ? ` (${input.sectionRef})` : ''}. ${input.takeaway ? `Princípio central: "${input.takeaway}". ` : ''}Dá-me um exemplo aplicado e faz-me uma pergunta de verificação.`,
        en: `Let's explore "${input.title}" from the summary of "${input.documentTitle}"${input.sectionRef ? ` (${input.sectionRef})` : ''}. ${input.takeaway ? `Core principle: "${input.takeaway}". ` : ''}Give me a practical example and a comprehension check question.`,
        fr: `Approfondissons « ${input.title} » du résumé de « ${input.documentTitle} »${input.sectionRef ? ` (${input.sectionRef})` : ''}. ${input.takeaway ? `Principe central : « ${input.takeaway} ». ` : ''}Donne-moi un exemple concret et une question de vérification.`,
      }),
    );
  };

  if (loadingSession) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[var(--color-bg-canvas)]">
        <div className="flex items-center gap-2.5 text-sm text-[var(--color-text-secondary)]">
          <Loader2 className="h-5 w-5 animate-spin text-[var(--color-action-primary)]" />
          <span>
            {L({
              pt: 'A preparar o Estúdio de Aprendizagem...',
              en: 'Preparing Learning Studio...',
              fr: 'Préparation du Learning Studio...',
            })}
          </span>
        </div>
      </div>
    );
  }

  if (sessionError || !session || !activeWorkspace) {
    return (
      <div className="flex h-full w-full items-center justify-center p-6">
        <div className="w-full max-w-md">
          <ErrorState
            title={L({
              pt: 'Não foi possível abrir o Learning Studio',
              en: 'Could not open Learning Studio',
              fr: "Impossible d'ouvrir le Learning Studio",
            })}
            description={
              sessionError ||
              L({
                pt: 'Seleccione um workspace válido para continuar.',
                en: 'Select a valid workspace to continue.',
                fr: 'Sélectionnez un espace de travail valide pour continuer.',
              })
            }
            onRetry={loadSession}
          />
        </div>
      </div>
    );
  }

  const pendingApprovalsCount = session.approvals.filter((a) => a.status === 'pending').length;

  const flowTabs: Array<{
    id: FlowGroupId;
    label: string;
    icon: React.ReactNode;
    count?: number;
    onSelect: () => void;
  }> = [
    {
      id: 'overview',
      label: t('studio.tab.overview'),
      icon: <LayoutDashboard className="h-3.5 w-3.5" />,
      onSelect: () => setStudioTab('overview'),
    },
    {
      id: 'study',
      label: t('studio.tab.study'),
      icon: <BookOpen className="h-3.5 w-3.5" />,
      count: linkedDocuments.length || undefined,
      onSelect: () => setStudioTab(lastSubTabByFlow.study),
    },
    {
      id: 'analyze',
      label: t('studio.tab.analyze'),
      icon: <Sparkles className="h-3.5 w-3.5" />,
      onSelect: () => setStudioTab(lastSubTabByFlow.analyze),
    },
    {
      id: 'graphs',
      label: t('studio.tab.graphs'),
      icon: <Network className="h-3.5 w-3.5" />,
      onSelect: () => setStudioTab(lastSubTabByFlow.graphs),
    },
    {
      id: 'courses',
      label: t('studio.tab.courses'),
      icon: <BookMarked className="h-3.5 w-3.5" />,
      count: savedCoursesCount || undefined,
      onSelect: () => setStudioTab('courses'),
    },
    {
      id: 'practice',
      label: t('studio.tab.practice'),
      icon: <ClipboardCheck className="h-3.5 w-3.5" />,
      onSelect: () => setStudioTab(lastSubTabByFlow.practice),
    },
    {
      id: 'program',
      label: t('studio.tab.program'),
      icon: <GraduationCap className="h-3.5 w-3.5" />,
      count: session.programModules.length || undefined,
      onSelect: () => setStudioTab('program'),
    },
    {
      id: 'citations',
      label: t('studio.tab.citations'),
      icon: <Quote className="h-3.5 w-3.5" />,
      count: session.citations.length || undefined,
      onSelect: () => setStudioTab('citations'),
    },
    {
      id: 'approvals',
      label: t('studio.tab.approvals'),
      icon: <ShieldCheck className="h-3.5 w-3.5" />,
      count: pendingApprovalsCount || undefined,
      onSelect: () => setStudioTab('approvals'),
    },
  ];

  const translatedStudySubtabs: Array<{ id: CanonicalStudioTabId; label: string; icon: React.ReactNode }> = [
    { id: 'reading', label: t('studio.sub.reading'), icon: <BookOpen className="h-3.5 w-3.5" /> },
    { id: 'summary', label: t('studio.sub.summary'), icon: <Layers className="h-3.5 w-3.5" /> },
    { id: 'listen', label: t('studio.sub.listen'), icon: <Headphones className="h-3.5 w-3.5" /> },
  ];

  const translatedAnalyzeSubtabs: Array<{ id: CanonicalStudioTabId; label: string; icon: React.ReactNode }> = [
    { id: 'analysis', label: t('studio.sub.analysis'), icon: <Sparkles className="h-3.5 w-3.5" /> },
    { id: 'comparison', label: t('studio.sub.comparison'), icon: <GitCompare className="h-3.5 w-3.5" /> },
    { id: 'examples', label: t('studio.sub.examples'), icon: <Lightbulb className="h-3.5 w-3.5" /> },
  ];

  const translatedGraphSubtabs: Array<{ id: CanonicalStudioTabId; label: string; icon: React.ReactNode }> = [
    { id: 'mindmap', label: t('studio.sub.mindmap'), icon: <Brain className="h-3.5 w-3.5" /> },
    { id: 'semantic', label: t('studio.sub.semantic'), icon: <Network className="h-3.5 w-3.5" /> },
    { id: 'ontology', label: t('studio.sub.ontology'), icon: <Network className="h-3.5 w-3.5" /> },
  ];

  const translatedPracticeSubtabs: Array<{ id: CanonicalStudioTabId; label: string; icon: React.ReactNode }> = [
    { id: 'flashcards', label: t('studio.sub.flashcards'), icon: <Layers className="h-3.5 w-3.5" /> },
    { id: 'quiz', label: t('studio.sub.quiz'), icon: <ClipboardCheck className="h-3.5 w-3.5" /> },
  ];

  const activeSubTabs =
    activeFlow === 'study'
      ? translatedStudySubtabs
      : activeFlow === 'analyze'
        ? translatedAnalyzeSubtabs
        : activeFlow === 'graphs'
          ? translatedGraphSubtabs
          : activeFlow === 'practice'
            ? translatedPracticeSubtabs
            : null;

  return (
    <div className="flex h-full w-full overflow-hidden bg-[var(--color-bg-canvas)]">
      {/* Wide-Desktop Zone 2: Left Sources, F3 Modules & Artifacts Sidebar (inline at 2xl unless collapsed) */}
      {!desktopSourcesCollapsed && (
        <div className="hidden 2xl:block w-64 shrink-0 h-full overflow-hidden">
          <StudioLeftSidebar
            workspaceName={activeWorkspace.name}
            session={session}
            linkedDocuments={linkedDocuments}
            user={user}
            activeTab={activeTab}
            onOpenAddSources={() => setSourcesModalOpen(true)}
            onSelectDocument={handleSelectDocument}
            onSelectArtifact={setSelectedArtifact}
            onDeleteArtifact={handleDeleteArtifact}
            onJumpToTab={(tab) => setStudioTab(tab)}
          />
        </div>
      )}

      {/* Slide-Over Sources Drawer (available on all viewports < 2xl, or when desktop sidebar is collapsed) */}
      {sourcesDrawerOpen && (
        <div className="fixed inset-0 z-40 flex">
          <div className="relative w-72 max-w-[85vw] h-full shadow-2xl bg-[var(--color-bg-subtle)]">
            <button
              type="button"
              onClick={() => setSourcesDrawerOpen(false)}
              aria-label={L({
                pt: 'Fechar painel de fontes',
                en: 'Close sources panel',
                fr: 'Fermer le panneau des sources',
              })}
              className="absolute right-2.5 top-3 z-10 rounded-lg p-1.5 text-[var(--color-text-muted)] hover:bg-[var(--color-bg-surface)] hover:text-[var(--color-text-primary)] cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
            <StudioLeftSidebar
              workspaceName={activeWorkspace.name}
              session={session}
              linkedDocuments={linkedDocuments}
              user={user}
              activeTab={activeTab}
              onOpenAddSources={() => {
                setSourcesDrawerOpen(false);
                setSourcesModalOpen(true);
              }}
              onSelectDocument={handleSelectDocument}
              onSelectArtifact={(art) => {
                setSourcesDrawerOpen(false);
                setSelectedArtifact(art);
              }}
              onDeleteArtifact={handleDeleteArtifact}
              onJumpToTab={(tab) => {
                setSourcesDrawerOpen(false);
                setStudioTab(tab);
              }}
            />
          </div>
          <div
            className="flex-1 bg-black/50"
            onClick={() => setSourcesDrawerOpen(false)}
          />
        </div>
      )}

      {/* Zone 3: Central Tabbed Canvas — Guaranteed comfortable reading width */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Primary Study-Flow Tabs Header Bar */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 sm:px-4">
          <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto no-scrollbar">
            {/* Drawer trigger below 2xl */}
            <button
              type="button"
              onClick={() => setSourcesDrawerOpen(true)}
              aria-label={L({
                pt: 'Abrir fontes do workspace',
                en: 'Open workspace sources',
                fr: "Ouvrir les sources de l'espace",
              })}
              title={L({
                pt: 'Fontes e artefactos do workspace',
                en: 'Workspace sources and artifacts',
                fr: "Sources et artefacts de l'espace",
              })}
              className="2xl:hidden mr-1 inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2 py-1.5 text-xs font-semibold text-[var(--color-text-secondary)] hover:border-[var(--color-action-primary)] hover:text-[var(--color-action-primary)] cursor-pointer"
            >
              <PanelLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t('studio.sourcesBtn')}</span>
              {linkedDocuments.length > 0 && (
                <span className="font-mono text-[10px] tabular-nums text-[var(--color-action-primary)]">
                  ({linkedDocuments.length})
                </span>
              )}
            </button>

            {/* Collapse/expand toggle on 2xl */}
            <button
              type="button"
              onClick={() => setDesktopSourcesCollapsed((v) => !v)}
              aria-label={
                desktopSourcesCollapsed
                  ? L({
                      pt: 'Mostrar painel de fontes',
                      en: 'Show sources panel',
                      fr: 'Afficher le panneau des sources',
                    })
                  : L({
                      pt: 'Ocultar painel de fontes',
                      en: 'Hide sources panel',
                      fr: 'Masquer le panneau des sources',
                    })
              }
              title={
                desktopSourcesCollapsed
                  ? L({
                      pt: 'Mostrar painel de fontes',
                      en: 'Show sources panel',
                      fr: 'Afficher le panneau des sources',
                    })
                  : L({
                      pt: 'Ocultar painel de fontes',
                      en: 'Hide sources panel',
                      fr: 'Masquer le panneau des sources',
                    })
              }
              className="hidden 2xl:inline-flex mr-1 shrink-0 items-center gap-1 rounded-lg p-1.5 text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] cursor-pointer"
            >
              <PanelLeft className="h-4 w-4" />
            </button>

            <nav
              aria-label={L({
                pt: 'Fluxos de estudo do Learning Studio',
                en: 'Learning Studio study flows',
                fr: "Flux d'étude du Learning Studio",
              })}
              role="tablist"
              className="flex items-center gap-0.5 sm:gap-1"
            >
              {flowTabs.map((tab) => {
                const isActive = activeFlow === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={tab.onSelect}
                    className={`relative inline-flex h-12 shrink-0 items-center gap-1.5 px-2.5 sm:px-3 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      isActive
                        ? 'text-[var(--color-action-primary)]'
                        : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                    }`}
                  >
                    {tab.icon}
                    <span>{tab.label}</span>
                    {tab.count !== undefined && (
                      <span
                        className={`font-mono text-[10px] tabular-nums ${
                          tab.id === 'approvals' && pendingApprovalsCount > 0
                            ? 'font-bold text-[var(--color-status-warning)]'
                            : 'text-[var(--color-text-muted)]'
                        }`}
                      >
                        ({tab.count})
                      </span>
                    )}
                    {isActive && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-[var(--color-action-primary)]"
                      />
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setExportModalOpen(true)}
              aria-label={L({
                pt: 'Exportar relatório do Estúdio',
                en: 'Export Studio report',
                fr: 'Exporter le rapport du Studio',
              })}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2.5 py-1.5 text-xs font-semibold text-[var(--color-text-primary)] hover:border-[var(--color-action-primary)] hover:text-[var(--color-action-primary)] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t('studio.exportBtn')}</span>
            </button>

            <button
              type="button"
              onClick={handleOpenVisualBoard}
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
              className="xl:hidden relative inline-flex shrink-0 items-center justify-center rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-1.5 text-[var(--color-text-secondary)] hover:border-[var(--color-action-primary)] hover:text-[var(--color-action-primary)] transition-colors cursor-pointer"
            >
              <Presentation className="h-3.5 w-3.5" />
              {synchronizedVisualAids.length > 0 && (
                <span
                  aria-hidden="true"
                  className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-[var(--color-action-primary)]"
                />
              )}
            </button>

            <button
              type="button"
              onClick={() => setMobileTutorOpen(true)}
              aria-label={L({
                pt: 'Abrir Tutor Kudu',
                en: 'Open Tutor Kudu',
                fr: 'Ouvrir le Tuteur Kudu',
              })}
              className="xl:hidden inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[var(--color-bg-navy)] px-2.5 py-1.5 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
            >
              <PanelRight className="h-3.5 w-3.5 text-[#39B8FD]" />
              <span>{t('studio.tutorBtn')}</span>
            </button>
          </div>
        </div>

        {/* Contextual Sub-Mode Bar for Estudar / Analisar / Grafos */}
        {activeSubTabs && (
          <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto no-scrollbar border-b border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3 sm:px-5 py-2">
            {activeSubTabs.map((sub) => {
              const isSubActive = activeTab === sub.id;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setStudioTab(sub.id)}
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    isSubActive
                      ? 'bg-[var(--color-bg-surface)] text-[var(--color-action-primary)] shadow-2xs ring-1 ring-[var(--color-border-default)]'
                      : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-surface)]/60 hover:text-[var(--color-text-primary)]'
                  }`}
                >
                  {sub.icon}
                  <span>{sub.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Active Tab Viewport */}
        <div className="min-h-0 flex-1 overflow-hidden">
          {activeTab === 'overview' && (
            <OverviewTab
              workspaceName={activeWorkspace.name}
              session={session}
              linkedDocuments={linkedDocuments}
              user={user}
              isGeneratingOverview={isGeneratingOverview}
              onGenerateOverview={handleGenerateOverview}
              onOpenAddSources={() => setSourcesModalOpen(true)}
              onOpenDocumentInReader={handleSelectDocument}
              onOpenApprovals={() => setStudioTab('approvals')}
              onSelectArtifact={setSelectedArtifact}
            />
          )}

          {activeTab === 'reading' && (
            <ReadingWorkspaceTab
              linkedDocuments={linkedDocuments}
              activeDocument={activeDocument}
              chunks={activeChunks}
              chunksLoading={chunksLoading}
              highlightedChunkId={highlightedChunkId}
              notes={session.notes}
              onSelectDocument={handleSelectDocument}
              onOpenAddSources={() => setSourcesModalOpen(true)}
              onAskAboutChunk={handleAskAboutChunk}
              onAddNote={handleAddNote}
              onDeleteNote={handleDeleteNote}
              onClearHighlight={() => setHighlightedChunkId(null)}
              onLaunchVoice={handleLaunchVoiceFromDocument}
              onDocumentUpdated={handleDocumentUpdated}
            />
          )}

          {activeTab === 'summary' && (
            <LayeredSummaryTab
              layeredSummary={session.intelligence?.layeredSummary}
              linkedDocuments={linkedDocuments}
              activeDocument={activeDocument}
              allCitations={session.citations}
              isGenerating={f3Busy === 'gen:summary'}
              generatingStage={summaryStage}
              isSaving={f3Busy === 'save:summary'}
              onGenerate={handleGenerateSummary}
              onSave={handleSaveSummary}
              onOpenCitation={handleOpenCitation}
              onOpenMindMap={() => setStudioTab('mindmap')}
              onOpenComparison={() => setStudioTab('comparison')}
              onOpenListen={handleOpenListenFromSummary}
              onOpenExport={() => setExportModalOpen(true)}
              onAskTutorAboutCard={handleAskTutorAboutSummaryCard}
              onTrainFlashcards={handleTrainFlashcardsFromConcept}
              onOpenAddSources={() => setSourcesModalOpen(true)}
            />
          )}

          {activeTab === 'listen' && (
            <ListenModeTab
              workspaceId={activeWorkspace.id}
              listenScript={session.intelligence?.listenScript}
              linkedDocuments={linkedDocuments}
              activeDocument={activeDocument}
              isPreparing={f3Busy === 'gen:listen'}
              onPrepare={handlePrepareListen}
              onOpenCitation={handleOpenCitation}
              onAskTutorAboutSegment={handleAskTutorAboutSegment}
              onTrainFlashcards={handleTrainFlashcardsFromConcept}
              onOpenAddSources={() => setSourcesModalOpen(true)}
            />
          )}

          {activeTab === 'analysis' && (
            <AnalysisSynthesisTab
              analysis={session.intelligence?.analysis}
              linkedDocuments={linkedDocuments}
              allCitations={session.citations}
              isGenerating={f3Busy === 'gen:analysis'}
              isSaving={f3Busy === 'save:analysis'}
              onGenerate={handleGenerateAnalysis}
              onSave={handleSaveAnalysis}
              onOpenCitation={handleOpenCitation}
              onSyncToComparison={() => handleGenerateComparison({ syncFromAnalysis: true })}
              onOpenOntology={() => setStudioTab('ontology')}
              onOpenExport={() => setExportModalOpen(true)}
              onOpenAddSources={() => setSourcesModalOpen(true)}
            />
          )}

          {activeTab === 'comparison' && (
            <ComparisonMatrixTab
              matrix={session.intelligence?.comparisonMatrix}
              hasAnalysis={Boolean(session.intelligence?.analysis)}
              linkedDocuments={linkedDocuments}
              allCitations={session.citations}
              isGenerating={f3Busy === 'gen:comparison'}
              isSaving={f3Busy === 'save:comparison'}
              onGenerate={handleGenerateComparison}
              onSave={handleSaveComparison}
              onOpenCitation={handleOpenCitation}
              onOpenExport={() => setExportModalOpen(true)}
              onOpenAddSources={() => setSourcesModalOpen(true)}
            />
          )}

          {activeTab === 'examples' && (
            <PracticalExamplesTab
              examples={session.intelligence?.practicalExamples}
              linkedDocuments={linkedDocuments}
              allCitations={session.citations}
              isGenerating={f3Busy === 'gen:examples'}
              isSaving={f3Busy === 'save:examples'}
              onGenerate={handleGenerateExamples}
              onSave={handleSaveExamples}
              onOpenCitation={handleOpenCitation}
              onOpenExport={() => setExportModalOpen(true)}
              onOpenAddSources={() => setSourcesModalOpen(true)}
            />
          )}

          {activeTab === 'mindmap' && (
            <MindMapTab
              mindMap={session.intelligence?.mindMap}
              linkedDocuments={linkedDocuments}
              activeDocument={activeDocument}
              allCitations={session.citations}
              isGenerating={f3Busy === 'gen:mindmap'}
              isSaving={f3Busy === 'save:mindmap'}
              onGenerate={handleGenerateMindMap}
              onSave={handleSaveMindMap}
              onOpenCitation={handleOpenCitation}
              onAskTutorAboutNode={handleAskTutorAboutNode}
              onTrainFlashcards={handleTrainFlashcardsFromConcept}
              onOpenAddSources={() => setSourcesModalOpen(true)}
            />
          )}

          {activeTab === 'semantic' && (
            <SemanticGraphTab
              semanticGraph={session.intelligence?.semanticGraph}
              linkedDocuments={linkedDocuments}
              allCitations={session.citations}
              isGenerating={f3Busy === 'gen:semantic'}
              isSaving={f3Busy === 'save:semantic'}
              onGenerate={handleGenerateSemanticGraph}
              onSave={handleSaveSemanticGraph}
              onOpenCitation={handleOpenCitation}
              onOpenAddSources={() => setSourcesModalOpen(true)}
            />
          )}

          {activeTab === 'ontology' && (
            <OntologyGraphTab
              ontologyGraph={session.intelligence?.ontologyGraph}
              linkedDocuments={linkedDocuments}
              allCitations={session.citations}
              isGenerating={f3Busy === 'gen:ontology'}
              isSaving={f3Busy === 'save:ontology'}
              onGenerate={handleGenerateOntology}
              onSave={handleSaveOntology}
              onOpenCitation={handleOpenCitation}
              onAskTutorAboutTriple={openTutorWithDraft}
              onOpenAddSources={() => setSourcesModalOpen(true)}
            />
          )}

          {activeTab === 'courses' && (
            <CourseBuilderTab
              workspaceId={activeWorkspace.id}
              availableDocuments={documents}
              linkedDocumentIds={session.linkedDocumentIds}
              user={user}
              onOpenSourceDocument={handleSelectDocument}
              onRefineWithTutor={openTutorWithDraft}
              onNavigateImport={() => navigate('import')}
              onCourseListChanged={setSavedCoursesCount}
            />
          )}

          {activeTab === 'flashcards' && (
            <FlashcardsView
              workspaceId={activeWorkspace.id}
              availableDocuments={documents}
              linkedDocumentIds={session.linkedDocumentIds}
              onOpenSourceDocument={handleSelectDocument}
              onAskTutor={openTutorWithDraft}
            />
          )}

          {activeTab === 'quiz' && (
            <QuizEngineView
              workspaceId={activeWorkspace.id}
              availableDocuments={documents}
              linkedDocumentIds={session.linkedDocumentIds}
              onOpenSourceDocument={handleSelectDocument}
              onAskTutor={openTutorWithDraft}
            />
          )}

          {activeTab === 'program' && (
            <TheoreticalProgramTab
              session={session}
              linkedDocuments={linkedDocuments}
              isGeneratingProgram={isGeneratingProgram}
              onGenerateProgram={handleGenerateProgram}
              onUpdateProgram={handleUpdateProgramManual}
              onOpenCitation={handleOpenCitation}
              onOpenApprovals={() => setStudioTab('approvals')}
              onOpenAddSources={() => setSourcesModalOpen(true)}
            />
          )}

          {activeTab === 'citations' && (
            <RagCitationsTab
              citations={session.citations}
              linkedDocuments={linkedDocuments}
              onOpenCitation={handleOpenCitation}
            />
          )}

          {activeTab === 'approvals' && (
            <HumanApprovalTab
              approvals={session.approvals}
              decidingId={decidingProposalId}
              onDecide={handleDecideProposal}
              onOpenCitation={handleOpenCitation}
              onAskRefinement={handleAskProposalRefinement}
            />
          )}
        </div>
      </div>

      {/* Desktop Zone 4: SCR-26 Split-View Tutor Kudu Dock (inline on xl+) */}
      <div className="hidden xl:flex h-full min-h-0 shrink-0 overflow-hidden">
        <TutorKuduPanel
          dockState={tutorDockState}
          onChangeDockState={setTutorDockState}
          session={session}
          linkedDocuments={linkedDocuments}
          user={user}
          draft={tutorDraft}
          onChangeDraft={setTutorDraft}
          isAsking={isAsking}
          streamingUserPrompt={streamingUserPrompt}
          streamingTutorText={streamingTutorText}
          streamingStage={streamingStage}
          onStopStreaming={handleStopStreaming}
          editingMessageId={editingMessageId}
          onChangeEditingMessageId={setEditingMessageId}
          onUpdateMessage={handleUpdateTutorMessage}
          isGeneratingProposal={isGeneratingOverview || isGeneratingProgram}
          onAsk={handleAskTutor}
          onChangeTutorMode={handleChangeTutorMode}
          isSwitchingTutorMode={isSwitchingTutorMode}
          onCompleteSocraticSession={handleCompleteSocraticSession}
          isCompletingSocratic={isCompletingSocratic}
          onOpenCitation={handleOpenCitation}
          onSaveMessageArtifact={handleSaveMessageArtifact}
          onGenerateProgram={() => handleGenerateProgram()}
          onGenerateOverview={handleGenerateOverview}
          workspaceId={activeWorkspace.id}
          activeTab={activeTab}
          activeDocument={activeDocument}
          voiceOpen={voiceOpen && !mobileTutorOpen}
          voiceLaunchSignal={voiceLaunchSignal}
          voiceLaunchMode={voiceLaunchMode}
          onToggleVoice={setVoiceOpen}
          onSessionSynced={setSession}
          visualAidsCount={synchronizedVisualAids.length}
          sharedVisualAids={synchronizedVisualAids}
          pinnedMessageIds={pinnedMessageIds}
          onOpenVisualBoard={handleOpenVisualBoard}
          onPinMessageToVisualBoard={handlePinMessageToVisualBoard}
          onVoiceVisualAidsChange={setVoiceVisualAids}
          allReadyDocuments={documents.filter((d) => d.status === 'ready')}
          pendingExamLaunch={
            typeof window === 'undefined' || window.innerWidth >= 1280 ? pendingExamLaunch : null
          }
          onConsumePendingExamLaunch={consumePendingExamLaunch}
        />
      </div>

      {/* Tablet / Mobile Tutor Kudu Drawer (< xl) */}
      {mobileTutorOpen && (
        <div className="fixed inset-0 z-40 flex justify-end xl:hidden">
          <div
            className="flex-1 bg-black/50"
            onClick={() => setMobileTutorOpen(false)}
          />
          <div className="relative flex h-full min-h-0 w-full max-w-md flex-col overflow-hidden bg-[var(--color-bg-surface)] shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileTutorOpen(false)}
              aria-label={L({
                pt: 'Fechar Tutor Kudu',
                en: 'Close Tutor Kudu',
                fr: 'Fermer le Tuteur Kudu',
              })}
              className="absolute right-3 top-3.5 z-10 rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
            <TutorKuduPanel
              dockState="expanded"
              onChangeDockState={() => setMobileTutorOpen(false)}
              session={session}
              linkedDocuments={linkedDocuments}
              user={user}
              draft={tutorDraft}
              onChangeDraft={setTutorDraft}
              isAsking={isAsking}
              streamingUserPrompt={streamingUserPrompt}
              streamingTutorText={streamingTutorText}
              streamingStage={streamingStage}
              onStopStreaming={handleStopStreaming}
              editingMessageId={editingMessageId}
              onChangeEditingMessageId={setEditingMessageId}
              onUpdateMessage={handleUpdateTutorMessage}
              isGeneratingProposal={isGeneratingOverview || isGeneratingProgram}
              onAsk={handleAskTutor}
              onChangeTutorMode={handleChangeTutorMode}
              isSwitchingTutorMode={isSwitchingTutorMode}
              onCompleteSocraticSession={handleCompleteSocraticSession}
              isCompletingSocratic={isCompletingSocratic}
              onOpenCitation={handleOpenCitation}
              onSaveMessageArtifact={handleSaveMessageArtifact}
              onGenerateProgram={() => handleGenerateProgram()}
              onGenerateOverview={handleGenerateOverview}
              workspaceId={activeWorkspace.id}
              activeTab={activeTab}
              activeDocument={activeDocument}
              voiceOpen={voiceOpen}
              voiceLaunchSignal={voiceLaunchSignal}
              voiceLaunchMode={voiceLaunchMode}
              onToggleVoice={setVoiceOpen}
              onSessionSynced={setSession}
              visualAidsCount={synchronizedVisualAids.length}
              sharedVisualAids={synchronizedVisualAids}
              pinnedMessageIds={pinnedMessageIds}
              onOpenVisualBoard={handleOpenVisualBoard}
              onPinMessageToVisualBoard={handlePinMessageToVisualBoard}
              onVoiceVisualAidsChange={setVoiceVisualAids}
              allReadyDocuments={documents.filter((d) => d.status === 'ready')}
              pendingExamLaunch={mobileTutorOpen ? pendingExamLaunch : null}
              onConsumePendingExamLaunch={consumePendingExamLaunch}
            />
          </div>
        </div>
      )}

      {/* Decoupled Synchronized Visual Board (shared by Tutor Kudu Text Chat & Kudu Voice) */}
      <KuduVisualBoardModal
        open={visualBoardOpen}
        onClose={() => setVisualBoardOpen(false)}
        session={session}
        linkedDocuments={linkedDocuments}
        user={user}
        visualAids={synchronizedVisualAids}
        pinnedAidIds={pinnedAidIds}
        onPinMessage={handlePinMessageToVisualBoard}
        onRemovePinnedAid={handleRemovePinnedVisualAid}
        draft={tutorDraft}
        onChangeDraft={setTutorDraft}
        isAsking={isAsking}
        streamingUserPrompt={streamingUserPrompt}
        streamingTutorText={streamingTutorText}
        streamingStage={streamingStage}
        onStopStreaming={handleStopStreaming}
        onAsk={handleAskTutor}
        onChangeTutorMode={handleChangeTutorMode}
        isSwitchingTutorMode={isSwitchingTutorMode}
        onOpenCitation={handleOpenCitation}
        onSwitchToVoice={handleSwitchVisualBoardToVoice}
      />

      {/* SCR-46 Modal Adicionar Fontes da Smart Library */}
      <AddSourcesModal
        open={sourcesModalOpen}
        documents={documents}
        linkedDocumentIds={session.linkedDocumentIds}
        workspaceName={activeWorkspace.name}
        isSaving={savingSources}
        onClose={() => setSourcesModalOpen(false)}
        onSaveSources={handleSaveSources}
        onNavigateImport={() => navigate('import')}
      />

      {/* SCR-159 Modal Exportação PDF / Markdown / Smart Library */}
      <ExportReportModal
        open={exportModalOpen}
        workspaceName={activeWorkspace.name}
        session={session}
        linkedDocuments={linkedDocuments}
        isSavingToLibrary={f3Busy === 'save:export-library'}
        onClose={() => setExportModalOpen(false)}
        onSaveToLibrary={handleSaveReportToLibrary}
      />

      {/* Saved Artifact Viewer Modal */}
      {selectedArtifact && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={selectedArtifact.title}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => setSelectedArtifact(null)}
        >
          <div
            className="flex max-h-[82vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-[var(--color-border-default)] px-5 py-4">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="h-4 w-4 shrink-0 text-[var(--color-action-primary)]" />
                <h3 className="truncate text-sm font-bold text-[var(--color-text-primary)]">
                  {selectedArtifact.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedArtifact(null)}
                aria-label={L({
                  pt: 'Fechar artefacto',
                  en: 'Close artifact',
                  fr: "Fermer l'artefact",
                })}
                className="rounded-lg p-1 text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-4">
              <div className="text-sm leading-relaxed text-[var(--color-text-primary)]">
                <RichTutorText text={selectedArtifact.content} />
              </div>
            </div>
            <div className="flex items-center justify-between border-t border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-5 py-3">
              <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                {L({
                  pt: 'Guardado na sessão do workspace',
                  en: 'Saved in workspace session',
                  fr: "Enregistré dans la session de l'espace",
                })}
              </span>
              <Button size="sm" variant="secondary" onClick={() => setSelectedArtifact(null)}>
                {L({ pt: 'Fechar', en: 'Close', fr: 'Fermer' })}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
