import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Brain,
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
  Quote,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { Button } from '@/src/components/ui/Button';
import { ErrorState } from '@/src/components/ui/States';
import { kudulaApi, KudulaApiError } from '@/src/lib/api/client';
import { useApp } from '@/src/stores/appContext';
import type {
  CanonicalStudioTabId,
  DocumentChunk,
  ListenSegment,
  MindMapNode,
  PracticalCaseDifficulty,
  PracticalCaseDomain,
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

type FlowGroupId = 'overview' | 'study' | 'analyze' | 'graphs' | 'program' | 'citations' | 'approvals';

const STUDY_SUBTABS: Array<{ id: CanonicalStudioTabId; label: string; icon: React.ReactNode }> = [
  { id: 'reading', label: 'Leitura Activa', icon: <BookOpen className="h-3.5 w-3.5" /> },
  { id: 'summary', label: 'Resumo 3 Níveis', icon: <Layers className="h-3.5 w-3.5" /> },
  { id: 'listen', label: 'Modo Ouvir', icon: <Headphones className="h-3.5 w-3.5" /> },
];

const ANALYZE_SUBTABS: Array<{ id: CanonicalStudioTabId; label: string; icon: React.ReactNode }> = [
  { id: 'analysis', label: 'Análise & Síntese', icon: <Sparkles className="h-3.5 w-3.5" /> },
  { id: 'comparison', label: 'Matriz Comparativa', icon: <GitCompare className="h-3.5 w-3.5" /> },
  { id: 'examples', label: 'Casos Práticos', icon: <Lightbulb className="h-3.5 w-3.5" /> },
];

const GRAPH_SUBTABS: Array<{ id: CanonicalStudioTabId; label: string; icon: React.ReactNode }> = [
  { id: 'mindmap', label: 'Mapa Mental & Recordação', icon: <Brain className="h-3.5 w-3.5" /> },
  { id: 'semantic', label: 'Proximidade Semântica', icon: <Network className="h-3.5 w-3.5" /> },
  { id: 'ontology', label: 'Grafo Ontológico', icon: <Network className="h-3.5 w-3.5" /> },
];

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
    clearStudioTargetDoc,
    setStudioStatusSummary,
    pushToast,
  } = useApp();

  const activeTab = normalizeStudioTab(studioTab);
  const activeFlow = getFlowGroup(activeTab);

  // Remember last selected sub-tab within each study flow group
  const [lastSubTabByFlow, setLastSubTabByFlow] = useState<{
    study: CanonicalStudioTabId;
    analyze: CanonicalStudioTabId;
    graphs: CanonicalStudioTabId;
  }>({
    study: 'reading',
    analyze: 'analysis',
    graphs: 'mindmap',
  });

  useEffect(() => {
    if (activeFlow === 'study' || activeFlow === 'analyze' || activeFlow === 'graphs') {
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
  const [isGeneratingOverview, setIsGeneratingOverview] = useState(false);
  const [isGeneratingProgram, setIsGeneratingProgram] = useState(false);
  const [decidingProposalId, setDecidingProposalId] = useState<string | null>(null);

  // Phase F3 busy states (keyed by operation to keep UI crisp & localized)
  const [f3Busy, setF3Busy] = useState<string | null>(null);

  const [selectedArtifact, setSelectedArtifact] = useState<StudioArtifact | null>(null);
  const [mobileSourcesOpen, setMobileSourcesOpen] = useState(false);
  const [mobileTutorOpen, setMobileTutorOpen] = useState(false);

  const workspaceId = activeWorkspace?.id ?? null;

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
          : 'Não foi possível carregar a sessão do Learning Studio.',
      );
    } finally {
      setLoadingSession(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    void loadSession();
  }, [loadSession]);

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

  // Handle deep-link from Smart Library ("Estudar no Studio")
  useEffect(() => {
    if (!studioTargetDocId || !session || !workspaceId) return;
    const targetDoc = documents.find((d) => d.id === studioTargetDocId && d.status === 'ready');
    clearStudioTargetDoc();
    if (!targetDoc) return;

    const alreadyLinked = session.linkedDocumentIds.includes(targetDoc.id);
    const nextIds = alreadyLinked
      ? session.linkedDocumentIds
      : [targetDoc.id, ...session.linkedDocumentIds];

    kudulaApi
      .updateStudioSources(workspaceId, {
        linkedDocumentIds: nextIds,
        activeDocumentId: targetDoc.id,
      })
      .then((res) => {
        setSession(res.data);
        setStudioTab('reading');
      })
      .catch(() => {
        // Handled silently if doc became unavailable
      });
  }, [studioTargetDocId, session, workspaceId, documents, clearStudioTargetDoc, setStudioTab]);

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
        if (!cancelled) {
          setChunksByDocId((prev) => ({ ...prev, [activeDocId]: [] }));
        }
      })
      .finally(() => {
        if (!cancelled) setChunksLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeDocId, chunksByDocId]);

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
        title: 'Fontes do Estúdio actualizadas',
        description: `${nextLinkedIds.length} documento${nextLinkedIds.length === 1 ? '' : 's'} vinculado${nextLinkedIds.length === 1 ? '' : 's'} ao workspace.`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Erro ao actualizar fontes',
        description: err instanceof KudulaApiError ? err.problem.detail : 'Tente novamente.',
      });
    } finally {
      setSavingSources(false);
    }
  };

  const handleSelectDocument = async (docId: string) => {
    if (!workspaceId || !session) return;
    setMobileSourcesOpen(false);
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
  }) => {
    if (!workspaceId) return;
    setIsAsking(true);
    try {
      const res = await kudulaApi.askTutorKudu(workspaceId, {
        message: params.message,
        activeDocumentId: activeDocument?.id ?? null,
        focusedChunkId: params.focusedChunkId ?? highlightedChunkId,
        actionKind: params.actionKind,
      });
      setSession(res.data.session);
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Tutor Kudu indisponível',
        description:
          err instanceof KudulaApiError
            ? err.problem.detail
            : 'Não foi possível concluir a resposta do Tutor Kudu.',
      });
    } finally {
      setIsAsking(false);
    }
  };

  const handleAskAboutChunk = (chunk: DocumentChunk) => {
    setHighlightedChunkId(chunk.id);
    openTutorWithDraft(
      `Explica-me melhor a Passagem #${chunk.index} (Pág. ${chunk.pageNumber} — ${chunk.sectionHeading}) de "${chunk.documentTitle}".`,
    );
  };

  const handleSaveMessageArtifact = async (msg: StudioChatMessage) => {
    if (!workspaceId) return;
    const shortTitle =
      msg.content
        .split('\n')[0]
        .replace(/[#*_]/g, '')
        .trim()
        .slice(0, 72) || 'Síntese do Tutor Kudu';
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
        title: 'Artefacto guardado',
        description: `"${shortTitle}" foi adicionado à sessão do workspace.`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Falha ao guardar artefacto',
        description: err instanceof KudulaApiError ? err.problem.detail : 'Tente novamente.',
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
        title: 'Falha ao eliminar artefacto',
        description: err instanceof KudulaApiError ? err.problem.detail : 'Tente novamente.',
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
        title: 'Proposta de Visão Geral pronta (SCR-98)',
        description: 'Reveja o resumo proposto e clique em Aprovar e Aplicar.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Erro ao gerar Visão Geral',
        description: err instanceof KudulaApiError ? err.problem.detail : 'Tente novamente.',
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
        title: 'Proposta de Programa Teórico pronta (SCR-98)',
        description: 'Reveja os módulos sugeridos pelo Tutor Kudu antes de os aplicar.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Erro ao gerar Programa Teórico',
        description: err instanceof KudulaApiError ? err.problem.detail : 'Tente novamente.',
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
        title: decision === 'approve' ? 'Alteração aprovada e aplicada' : 'Proposta rejeitada',
        description:
          decision === 'approve'
            ? 'O workspace foi actualizado e guardado na sua sessão.'
            : 'O estado anterior do workspace foi mantido sem alterações.',
      });
      if (decision === 'approve' && prop) {
        setStudioTab(prop.target === 'program' ? 'program' : 'overview');
      }
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Erro ao registar decisão',
        description: err instanceof KudulaApiError ? err.problem.detail : 'Tente novamente.',
      });
    } finally {
      setDecidingProposalId(null);
    }
  };

  const handleAskProposalRefinement = (proposal: StudioApprovalProposal, note: string) => {
    openTutorWithDraft(
      note.trim()
        ? `Quero ajustar a proposta "${proposal.title}": ${note.trim()}`
        : `Quero refinar a proposta "${proposal.title}". Podes simplificar ou ajustar o foco?`,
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
        title: 'Nota marginal guardada',
        description: `Registada na Página ${input.pageNumber}.`,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Erro ao guardar nota',
        description: err instanceof KudulaApiError ? err.problem.detail : 'Tente novamente.',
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
        title: 'Erro ao eliminar nota',
        description: err instanceof KudulaApiError ? err.problem.detail : 'Tente novamente.',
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
        title: 'Erro ao actualizar Programa Teórico',
        description: err instanceof KudulaApiError ? err.problem.detail : 'Tente novamente.',
      });
    }
  };

  // --- Phase F3 Intelligence Handlers ---
  const runF3Action = async <T,>(
    key: string,
    fn: () => Promise<{ data: T }>,
    onSuccess: (data: T) => void,
    successToast?: { title: string; description?: string },
    errorTitle = 'Não foi possível concluir a operação',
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
        description: err instanceof KudulaApiError ? err.problem.detail : 'Tente novamente.',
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
        title: 'Síntese analítica gerada (Rascunho IA)',
        description: 'Reveja os rótulos epistémicos, edite se necessário e valide o resultado.',
      },
      'Erro ao gerar Análise & Síntese',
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
            ? 'Síntese validada e guardada'
            : 'Alterações à síntese guardadas',
      },
      'Erro ao guardar síntese',
    );
  };

  const handleGenerateSummary = (documentId?: string | null) => {
    if (!workspaceId) return;
    void runF3Action(
      'gen:summary',
      () => kudulaApi.generateLayeredSummary(workspaceId, documentId),
      (updated) => setSession(updated),
      {
        title: 'Resumo em 3 níveis gerado (Rascunho IA)',
        description: 'Alterne entre Em 1 minuto, Essencial e Detalhado.',
      },
      'Erro ao gerar Resumo em 3 Níveis',
    );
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
            ? 'Resumo validado e guardado'
            : 'Resumo guardado',
      },
      'Erro ao guardar resumo',
    );
  };

  const handleGenerateMindMap = (documentId?: string | null) => {
    if (!workspaceId) return;
    void runF3Action(
      'gen:mindmap',
      () => kudulaApi.generateMindMap(workspaceId, documentId),
      (updated) => setSession(updated),
      {
        title: 'Mapa Mental gerado (Rascunho IA)',
        description: 'Este mapa ainda não está validado — edite ramos ou active o Modo Recordação.',
      },
      'Erro ao gerar Mapa Mental',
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
            ? 'Mapa Mental validado e guardado'
            : 'Mapa Mental actualizado',
      },
      'Erro ao guardar Mapa Mental',
    );
  };

  const handleGenerateSemanticGraph = () => {
    if (!workspaceId) return;
    void runF3Action(
      'gen:semantic',
      () => kudulaApi.generateSemanticGraph(workspaceId),
      (updated) => setSession(updated),
      {
        title: 'Grafo de Proximidade Semântica calculado',
        description: 'Inspeccione ligações por similaridade e ajuste ou valide cada relação.',
      },
      'Erro ao calcular Grafo Semântico',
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
            ? 'Grafo Semântico validado'
            : 'Anotações do Grafo Semântico guardadas',
      },
      'Erro ao guardar Grafo Semântico',
    );
  };

  const handleGenerateOntology = () => {
    if (!workspaceId) return;
    void runF3Action(
      'gen:ontology',
      () => kudulaApi.generateOntologyGraph(workspaceId),
      (updated) => setSession(updated),
      {
        title: 'Grafo Ontológico gerado (Rascunho IA)',
        description: 'Adicione, edite ou valide triplas conceptuais antes de as considerar finais.',
      },
      'Erro ao gerar Grafo Ontológico',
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
            ? 'Ontologia validada e guardada'
            : 'Alterações à ontologia guardadas',
      },
      'Erro ao guardar Ontologia',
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
        title: 'Casos práticos e analogias gerados',
        description: 'Registe reflexões no Diário de Bordo e valide os cenários gerados.',
      },
      'Erro ao gerar Casos Práticos',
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
            ? 'Casos práticos validados'
            : 'Casos práticos guardados',
      },
      'Erro ao guardar Casos Práticos',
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
          ? 'Matriz Comparativa sincronizada com a Síntese'
          : 'Matriz Comparativa gerada (Rascunho IA)',
        description: 'Edite células directamente e valide as dimensões comparadas.',
      },
      'Erro ao gerar Matriz Comparativa',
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
            ? 'Matriz Comparativa validada'
            : 'Matriz Comparativa guardada',
      },
      'Erro ao guardar Matriz Comparativa',
    );
  };

  const handlePrepareListen = (input: { documentId?: string | null; mode: 'full' | 'essential' }) => {
    if (!workspaceId) return;
    void runF3Action(
      'gen:listen',
      () => kudulaApi.prepareListenScript(workspaceId, input),
      (updated) => setSession(updated),
      {
        title: 'Guião de áudio síncrono pronto',
        description: 'Clique em "Ouvir bloco actual" para iniciar a audição com pausas socráticas.',
      },
      'Erro ao preparar Modo Ouvir',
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
        title: 'Relatório guardado na Smart Library',
        description: `"${input.title}" já está disponível na sua Biblioteca e pronto para novas sessões.`,
      },
      'Erro ao guardar relatório na Smart Library',
    );
  };

  const handleAskTutorAboutNode = (node: MindMapNode) => {
    openTutorWithDraft(
      `Aprofunda o conceito "${node.label}" do Mapa Mental (${node.summary}) e dá-me um exemplo concreto ancorado nas fontes activas.`,
    );
  };

  const handleAskTutorAboutSegment = (segment: ListenSegment) => {
    openTutorWithDraft(
      `Explica-me de forma clara o bloco "${segment.keyConcept}" (Pág. ${segment.pageNumber} de "${segment.documentTitle}"): "${segment.text.slice(0, 180)}..."`,
    );
  };

  if (loadingSession) {
    return (
      <div className="flex h-full w-full items-center justify-center bg-[var(--color-bg-canvas)]">
        <div className="flex items-center gap-2.5 text-sm text-[var(--color-text-secondary)]">
          <Loader2 className="h-5 w-5 animate-spin text-[var(--color-action-primary)]" />
          <span>A preparar o Estúdio de Aprendizagem...</span>
        </div>
      </div>
    );
  }

  if (sessionError || !session || !activeWorkspace) {
    return (
      <div className="flex h-full w-full items-center justify-center p-6">
        <div className="w-full max-w-md">
          <ErrorState
            title="Não foi possível abrir o Learning Studio"
            description={sessionError || 'Seleccione um workspace válido para continuar.'}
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
      label: 'Visão Geral',
      icon: <LayoutDashboard className="h-3.5 w-3.5" />,
      onSelect: () => setStudioTab('overview'),
    },
    {
      id: 'study',
      label: 'Estudar',
      icon: <BookOpen className="h-3.5 w-3.5" />,
      count: linkedDocuments.length || undefined,
      onSelect: () => setStudioTab(lastSubTabByFlow.study),
    },
    {
      id: 'analyze',
      label: 'Analisar',
      icon: <Sparkles className="h-3.5 w-3.5" />,
      onSelect: () => setStudioTab(lastSubTabByFlow.analyze),
    },
    {
      id: 'graphs',
      label: 'Grafos',
      icon: <Network className="h-3.5 w-3.5" />,
      onSelect: () => setStudioTab(lastSubTabByFlow.graphs),
    },
    {
      id: 'program',
      label: 'Programa',
      icon: <GraduationCap className="h-3.5 w-3.5" />,
      count: session.programModules.length || undefined,
      onSelect: () => setStudioTab('program'),
    },
    {
      id: 'citations',
      label: 'Citações',
      icon: <Quote className="h-3.5 w-3.5" />,
      count: session.citations.length || undefined,
      onSelect: () => setStudioTab('citations'),
    },
    {
      id: 'approvals',
      label: 'Aprovação',
      icon: <ShieldCheck className="h-3.5 w-3.5" />,
      count: pendingApprovalsCount || undefined,
      onSelect: () => setStudioTab('approvals'),
    },
  ];

  const activeSubTabs =
    activeFlow === 'study'
      ? STUDY_SUBTABS
      : activeFlow === 'analyze'
        ? ANALYZE_SUBTABS
        : activeFlow === 'graphs'
          ? GRAPH_SUBTABS
          : null;

  return (
    <div className="flex h-full w-full overflow-hidden bg-[var(--color-bg-canvas)]">
      {/* Desktop Zone 2: Left Sources, F3 Modules & Artifacts Sidebar */}
      <div className="hidden md:block w-64 xl:w-72 shrink-0 h-full overflow-hidden">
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

      {/* Mobile Sources Drawer */}
      {mobileSourcesOpen && (
        <div className="fixed inset-0 z-40 flex md:hidden">
          <div className="w-72 max-w-[85vw] h-full shadow-2xl">
            <StudioLeftSidebar
              workspaceName={activeWorkspace.name}
              session={session}
              linkedDocuments={linkedDocuments}
              user={user}
              activeTab={activeTab}
              onOpenAddSources={() => {
                setMobileSourcesOpen(false);
                setSourcesModalOpen(true);
              }}
              onSelectDocument={handleSelectDocument}
              onSelectArtifact={(art) => {
                setMobileSourcesOpen(false);
                setSelectedArtifact(art);
              }}
              onDeleteArtifact={handleDeleteArtifact}
              onJumpToTab={(tab) => {
                setMobileSourcesOpen(false);
                setStudioTab(tab);
              }}
            />
          </div>
          <div
            className="flex-1 bg-black/50"
            onClick={() => setMobileSourcesOpen(false)}
          />
        </div>
      )}

      {/* Zone 3: Central Tabbed Canvas */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Primary Study-Flow Tabs Header Bar */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 sm:px-4">
          <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setMobileSourcesOpen(true)}
              aria-label="Abrir fontes do workspace"
              className="md:hidden mr-1 rounded-lg p-2 text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer shrink-0"
            >
              <PanelLeft className="h-4 w-4" />
            </button>

            <nav
              aria-label="Fluxos de estudo do Learning Studio"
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
              aria-label="Exportar relatório do Estúdio"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2.5 py-1.5 text-xs font-semibold text-[var(--color-text-primary)] hover:border-[var(--color-action-primary)] hover:text-[var(--color-action-primary)] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Exportar</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileTutorOpen(true)}
              aria-label="Abrir Tutor Kudu"
              className="lg:hidden inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[var(--color-bg-navy)] px-2.5 py-1.5 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
            >
              <PanelRight className="h-3.5 w-3.5 text-[#39B8FD]" />
              <span>Tutor</span>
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
            />
          )}

          {activeTab === 'summary' && (
            <LayeredSummaryTab
              layeredSummary={session.intelligence?.layeredSummary}
              linkedDocuments={linkedDocuments}
              activeDocument={activeDocument}
              allCitations={session.citations}
              isGenerating={f3Busy === 'gen:summary'}
              isSaving={f3Busy === 'save:summary'}
              onGenerate={handleGenerateSummary}
              onSave={handleSaveSummary}
              onOpenCitation={handleOpenCitation}
              onOpenMindMap={() => setStudioTab('mindmap')}
              onOpenComparison={() => setStudioTab('comparison')}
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

      {/* Desktop Zone 4: SCR-26 Split-View Tutor Kudu Dock */}
      <div className="hidden lg:flex h-full shrink-0">
        <TutorKuduPanel
          dockState={tutorDockState}
          onChangeDockState={setTutorDockState}
          session={session}
          linkedDocuments={linkedDocuments}
          user={user}
          draft={tutorDraft}
          onChangeDraft={setTutorDraft}
          isAsking={isAsking}
          isGeneratingProposal={isGeneratingOverview || isGeneratingProgram}
          onAsk={handleAskTutor}
          onOpenCitation={handleOpenCitation}
          onSaveMessageArtifact={handleSaveMessageArtifact}
          onGenerateProgram={() => handleGenerateProgram()}
          onGenerateOverview={handleGenerateOverview}
        />
      </div>

      {/* Mobile Tutor Kudu Drawer */}
      {mobileTutorOpen && (
        <div className="fixed inset-0 z-40 flex justify-end lg:hidden">
          <div
            className="flex-1 bg-black/50"
            onClick={() => setMobileTutorOpen(false)}
          />
          <div className="relative flex h-full w-full max-w-md flex-col bg-[var(--color-bg-surface)] shadow-2xl">
            <button
              type="button"
              onClick={() => setMobileTutorOpen(false)}
              aria-label="Fechar Tutor Kudu"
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
              isGeneratingProposal={isGeneratingOverview || isGeneratingProgram}
              onAsk={handleAskTutor}
              onOpenCitation={handleOpenCitation}
              onSaveMessageArtifact={handleSaveMessageArtifact}
              onGenerateProgram={() => handleGenerateProgram()}
              onGenerateOverview={handleGenerateOverview}
            />
          </div>
        </div>
      )}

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
                aria-label="Fechar artefacto"
                className="rounded-lg p-1 text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-5 py-4">
              <div className="whitespace-pre-wrap text-sm leading-relaxed text-[var(--color-text-primary)]">
                {selectedArtifact.content}
              </div>
            </div>
            <div className="flex items-center justify-between border-t border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-5 py-3">
              <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                Guardado na sessão do workspace
              </span>
              <Button size="sm" variant="secondary" onClick={() => setSelectedArtifact(null)}>
                Fechar
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
