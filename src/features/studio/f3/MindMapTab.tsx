import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Brain,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Circle,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Focus,
  Image as ImageIcon,
  Layers,
  MessageSquare,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Button } from '@/src/components/ui/Button';
import { pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
import type {
  EpistemicStatus,
  LibraryDocument,
  MindMapNode,
  StudioCitation,
  StudioMindMap,
} from '@/src/types/contracts';
import { CitationChips, EpistemicBadge, ValidationStatusBanner } from './EpistemicBadge';

interface MindMapTabProps {
  mindMap?: StudioMindMap;
  linkedDocuments: LibraryDocument[];
  activeDocument: LibraryDocument | null;
  allCitations: StudioCitation[];
  isGenerating: boolean;
  isSaving: boolean;
  onGenerate: (documentId?: string | null) => void;
  onSave: (updated: StudioMindMap) => void;
  onOpenCitation: (citation: StudioCitation) => void;
  onAskTutorAboutNode: (node: MindMapNode, options?: { socratic?: boolean }) => void;
  onTrainFlashcards?: (input: { topic: string; documentId?: string | null }) => void;
  onOpenAddSources: () => void;
}

function wrapSvgLines(text: string, maxChars: number, maxLines = 2): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [''];
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines) {
    const joined = lines.join(' ');
    if (joined.length < text.trim().length) {
      const last = lines[maxLines - 1];
      lines[maxLines - 1] =
        last.length > maxChars - 1 ? `${last.slice(0, maxChars - 1)}…` : `${last}…`;
    }
  }
  return lines;
}

/**
 * SCR-18 (Modo Mapa Mental) & SCR-97 (Modo Mapa Mental com Recordação)
 * Two-zone editorial cognitive workspace:
 *  - Left Internal Rail: Active Ontology tree, connected Smart Library sources, and real Graph Mastery.
 *  - Right Main Stage: Dot-grid interactive Bézier SVG graph, Active Recall mode synced with Tutor Kudu,
 *    SVG/PNG export, inline node editing, and a docked bottom Node Inspector with real Flashcards & Citation bridges.
 */
export function MindMapTab({
  mindMap,
  linkedDocuments,
  activeDocument,
  allCitations,
  isGenerating,
  isSaving,
  onGenerate,
  onSave,
  onOpenCitation,
  onAskTutorAboutNode,
  onTrainFlashcards,
  onOpenAddSources,
}: MindMapTabProps) {
  const { locale, resolvedTheme } = useApp();
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);
  const isDark = resolvedTheme === 'dark';

  const [draft, setDraft] = useState<StudioMindMap | null>(mindMap ?? null);
  const [dirty, setDirty] = useState(false);
  const [recallMode, setRecallMode] = useState(false);
  const [collapsedBranches, setCollapsedBranches] = useState<Set<string>>(new Set());
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [editingNode, setEditingNode] = useState(false);
  const [newNodeLabel, setNewNodeLabel] = useState('');
  const [newNodeSummary, setNewNodeSummary] = useState('');
  const [addingToParentId, setAddingToParentId] = useState<string | null | undefined>(undefined);
  const [selectedDocId, setSelectedDocId] = useState<string>(
    activeDocument?.id ?? linkedDocuments[0]?.id ?? '',
  );
  const [zoom, setZoom] = useState<number>(1);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setDraft(mindMap ?? null);
    setDirty(false);
    setEditingNode(false);
    setSelectedNodeId(mindMap?.nodes[0]?.id ?? null);
  }, [mindMap]);

  useEffect(() => {
    if (activeDocument?.id && !selectedDocId) {
      setSelectedDocId(activeDocument.id);
    }
  }, [activeDocument?.id, selectedDocId]);

  useEffect(() => {
    if (!exportMenuOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [exportMenuOpen]);

  const primaryBranches = useMemo(
    () => (draft?.nodes ?? []).filter((n) => n.parentId === null),
    [draft],
  );

  const childrenByParent = useMemo(() => {
    const map = new Map<string, MindMapNode[]>();
    for (const node of draft?.nodes ?? []) {
      if (node.parentId) {
        const list = map.get(node.parentId) ?? [];
        list.push(node);
        map.set(node.parentId, list);
      }
    }
    return map;
  }, [draft]);

  const selectedNode = useMemo(
    () => (draft?.nodes ?? []).find((n) => n.id === selectedNodeId) ?? primaryBranches[0] ?? null,
    [draft, selectedNodeId, primaryBranches],
  );

  const activeBranchId = useMemo(() => {
    if (!selectedNode) return primaryBranches[0]?.id ?? null;
    return selectedNode.parentId ?? selectedNode.id;
  }, [selectedNode, primaryBranches]);

  const citationsCountByDoc = useMemo(() => {
    const counts = new Map<string, number>();
    for (const cit of allCitations) {
      counts.set(cit.documentId, (counts.get(cit.documentId) ?? 0) + 1);
    }
    return counts;
  }, [allCitations]);

  if (linkedDocuments.length === 0) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="max-w-md rounded-2xl border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] p-6 text-center">
          <Brain className="mx-auto h-8 w-8 text-[var(--color-action-primary)]" />
          <h3 className="mt-3 text-base font-bold text-[var(--color-text-primary)]">
            {L({
              pt: 'Vincule fontes para construir o Mapa Mental',
              en: 'Link sources to build the Mind Map',
              fr: 'Liez des sources pour construire la Carte Mentale',
            })}
          </h3>
          <p className="mt-1.5 text-xs text-[var(--color-text-secondary)]">
            {L({
              pt: 'Adicione um documento da Smart Library para extrair ramos conceptuais interactivos com Modo de Recordação Activa.',
              ptPT: 'Adicione um documento da Smart Library para extrair ramos conceptuais interativos com Modo de Recordação Ativa.',
              en: 'Add a Smart Library document to extract interactive conceptual branches with Active Recall Mode.',
              fr: 'Ajoutez un document de la Smart Library pour extraire des branches conceptuelles interactives avec le mode Rappel actif.',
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
        <div className="mx-auto max-w-2xl rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-4 shadow-xs">
          <div className="flex items-center gap-2 text-[11px] font-mono font-semibold uppercase tracking-wider text-[var(--color-action-primary)]">
            <Brain className="h-4 w-4" />
            <span>
              {L({
                pt: 'Mapa Mental Dinâmico · Modo Recordação',
                en: 'Dynamic Mind Map · Active Recall',
                fr: 'Carte Mentale Dynamique · Rappel actif',
              })}
            </span>
          </div>
          <h2 className="text-xl font-bold tracking-tight text-[var(--color-text-primary)]">
            {L({
              pt: 'Vê como as ideias se ligam — e testa a tua memória.',
              en: 'See how ideas connect — and test your memory.',
              fr: 'Voyez comment les idées se relient — et testez votre mémoire.',
            })}
          </h2>
          <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
            {L({
              pt: (
                <>
                  A Kudula extrai a ontologia conceptual do documento seleccionado, cria um grafo
                  interactivo com citações verificáveis e activa o <strong>Modo Recordação</strong>{' '}
                  ligado aos Flashcards e ao Tutor Kudu.
                </>
              ),
              en: (
                <>
                  Kudula extracts the conceptual ontology from the selected document, creates an
                  interactive graph with verifiable citations, and enables{' '}
                  <strong>Recall Mode</strong> connected to Flashcards and Tutor Kudu.
                </>
              ),
              fr: (
                <>
                  Kudula extrait l’ontologie conceptuelle du document sélectionné, crée un graphe
                  interactif avec citations vérifiables et active le <strong>Mode Rappel</strong>{' '}
                  relié aux Flashcards et au Tuteur Kudu.
                </>
              ),
            })}
          </p>
          <select
            aria-label={L({
              pt: 'Documento para mapa mental',
              en: 'Document for mind map',
              fr: 'Document pour la carte mentale',
            })}
            value={selectedDocId}
            onChange={(e) => setSelectedDocId(e.target.value)}
            className="w-full rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 py-2 text-sm text-[var(--color-text-primary)]"
          >
            {linkedDocuments.map((doc) => (
              <option key={doc.id} value={doc.id}>
                {doc.title}
              </option>
            ))}
          </select>
          <Button
            variant="primary"
            loading={isGenerating}
            leftIcon={<Sparkles className="h-4 w-4" />}
            onClick={() => onGenerate(selectedDocId || activeDocument?.id)}
          >
            {isGenerating
              ? L({
                  pt: 'A mapear ramos conceptuais...',
                  en: 'Mapping conceptual branches...',
                  fr: 'Cartographie des branches conceptuelles...',
                })
              : L({
                  pt: 'Gerar Mapa Mental',
                  en: 'Generate Mind Map',
                  fr: 'Générer la carte mentale',
                })}
          </Button>
        </div>
      </div>
    );
  }

  const revealedSet = new Set(draft.recallStats.revealedNodeIds);
  const totalLeaves = draft.nodes.filter((n) => n.parentId !== null).length;
  const totalNodes = draft.nodes.length;
  const masteredNodeCount = draft.nodes.filter(
    (n) => n.validatedByUser || revealedSet.has(n.id),
  ).length;
  const masteryPct = totalNodes > 0 ? Math.round((masteredNodeCount / totalNodes) * 100) : 0;

  const updateNode = (nodeId: string, patch: Partial<MindMapNode>) => {
    setDraft({
      ...draft,
      validationStatus: 'user_edited',
      nodes: draft.nodes.map((n) => (n.id === nodeId ? { ...n, ...patch } : n)),
    });
    setDirty(true);
  };

  const deleteNode = (nodeId: string) => {
    const remaining = draft.nodes.filter((n) => n.id !== nodeId && n.parentId !== nodeId);
    setDraft({
      ...draft,
      validationStatus: 'user_edited',
      nodes: remaining,
    });
    if (selectedNodeId === nodeId) {
      setSelectedNodeId(remaining[0]?.id ?? null);
    }
    setDirty(true);
  };

  const handleAddNode = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNodeLabel.trim()) return;
    const node: MindMapNode = {
      id: `mm_usr_${Date.now().toString(36)}`,
      parentId: addingToParentId ?? null,
      label: newNodeLabel.trim().slice(0, 48),
      summary:
        newNodeSummary.trim() ||
        L({
          pt: 'Nota conceptual adicionada manualmente pelo utilizador.',
          en: 'Conceptual note manually added by the user.',
          fr: 'Note conceptuelle ajoutée manuellement par l’utilisateur.',
        }),
      recallQuestion: L({
        pt: `Como explicas "${newNodeLabel.trim()}"?`,
        en: `How would you explain "${newNodeLabel.trim()}"?`,
        fr: `Comment expliques-tu « ${newNodeLabel.trim()} » ?`,
      }),
      epistemicStatus: 'ai_interpretation',
      citationIds: [],
      validatedByUser: true,
    };
    setDraft({
      ...draft,
      validationStatus: 'user_edited',
      nodes: [...draft.nodes, node],
    });
    setSelectedNodeId(node.id);
    setNewNodeLabel('');
    setNewNodeSummary('');
    setAddingToParentId(undefined);
    setDirty(true);
  };

  const handleRevealNode = (nodeId: string, remembered?: boolean) => {
    const nextRevealed = Array.from(new Set([...draft.recallStats.revealedNodeIds, nodeId]));
    const nextStats = {
      revealedNodeIds: nextRevealed,
      attempted: draft.recallStats.attempted + (remembered !== undefined ? 1 : 0),
      remembered: draft.recallStats.remembered + (remembered ? 1 : 0),
    };
    const nextDraft: StudioMindMap = {
      ...draft,
      recallStats: nextStats,
    };
    setDraft(nextDraft);
    setDirty(true);
  };

  const handleSave = (validateAll = false) => {
    const next: StudioMindMap = {
      ...draft,
      validationStatus: validateAll ? 'user_validated' : 'user_edited',
      nodes: validateAll
        ? draft.nodes.map((n) => ({ ...n, validatedByUser: true }))
        : draft.nodes,
    };
    onSave(next);
    setDirty(false);
    setEditingNode(false);
  };

  const buildSerializedSvg = (width = 960, height = 540) => {
    if (!svgRef.current) return null;
    const clone = svgRef.current.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', String(width));
    clone.setAttribute('height', String(height));
    const bgRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    bgRect.setAttribute('width', '100%');
    bgRect.setAttribute('height', '100%');
    bgRect.setAttribute('fill', isDark ? '#0B1220' : '#F8F9FF');
    clone.insertBefore(bgRect, clone.firstChild);
    const serializer = new XMLSerializer();
    return serializer.serializeToString(clone);
  };

  const handleExportSvg = () => {
    const source = buildSerializedSvg(1200, 675);
    if (!source) return;
    const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${L({ pt: 'kudula-mapa-mental', en: 'kudula-mind-map', fr: 'kudula-carte-mentale' })}-${Date.now()}.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setExportMenuOpen(false);
  };

  const handleExportPng = () => {
    const source = buildSerializedSvg(1920, 1080);
    if (!source) return;
    const img = new Image();
    const svgUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`;
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 1920;
      canvas.height = 1080;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = isDark ? '#0B1220' : '#F8F9FF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const pngUrl = canvas.toDataURL('image/png');
        const a = document.createElement('a');
        a.href = pngUrl;
        a.download = `${L({ pt: 'kudula-mapa-mental', en: 'kudula-mind-map', fr: 'kudula-carte-mentale' })}-${Date.now()}.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
    };
    img.src = svgUrl;
    setExportMenuOpen(false);
  };

  const toggleBranchCollapse = (branchId: string) => {
    setCollapsedBranches((prev) => {
      const next = new Set(prev);
      if (next.has(branchId)) next.delete(branchId);
      else next.add(branchId);
      return next;
    });
  };

  const focusBranch = (branchId: string) => {
    setSelectedNodeId(branchId);
    setEditingNode(false);
    setCollapsedBranches((prev) => {
      if (!prev.has(branchId)) return prev;
      const next = new Set(prev);
      next.delete(branchId);
      return next;
    });
  };

  // Compute balanced left/right SVG positions for branches and leaves
  const leftBranches = primaryBranches.filter((_, idx) => idx % 2 === 0);
  const rightBranches = primaryBranches.filter((_, idx) => idx % 2 === 1);

  const layoutSide = (branches: MindMapNode[], side: 'left' | 'right') => {
    const items: Array<{
      node: MindMapNode;
      x: number;
      y: number;
      children: Array<{ node: MindMapNode; x: number; y: number }>;
    }> = [];
    const total = Math.max(1, branches.length);
    branches.forEach((b, idx) => {
      const y = 96 + (idx + 0.5) * (348 / total);
      const x = side === 'right' ? 680 : 280;
      const kids = collapsedBranches.has(b.id) ? [] : (childrenByParent.get(b.id) ?? []);
      const kidLayout = kids.map((k, kIdx) => {
        const spacing = kids.length > 3 ? 48 : 58;
        const offset = (kIdx - (kids.length - 1) / 2) * spacing;
        return {
          node: k,
          x: side === 'right' ? 865 : 95,
          y: Math.max(36, Math.min(504, y + offset)),
        };
      });
      items.push({ node: b, x, y, children: kidLayout });
    });
    return items;
  };

  const leftLayout = layoutSide(leftBranches, 'left');
  const rightLayout = layoutSide(rightBranches, 'right');
  const allLayout = [...leftLayout, ...rightLayout];

  const isSelectedHiddenByRecall =
    recallMode && selectedNode && !revealedSet.has(selectedNode.id);

  const selectedCitations = useMemo(() => {
    if (!selectedNode) return [];
    const ids = new Set(selectedNode.citationIds);
    return allCitations.filter((c) => ids.has(c.id));
  }, [selectedNode, allCitations]);

  const primaryCitation = selectedCitations[0] ?? null;

  const rootTitleLines = wrapSvgLines(draft.rootTitle, 22, 2);

  // Theme-aware editorial canvas tokens
  const svgPalette = isDark
    ? {
        edgeInactive: '#334155',
        edgeActive: '#39B8FD',
        edgeLeafInactive: '#253349',
        rootFill: '#131B2E',
        rootStroke: '#39B8FD',
        rootTitle: '#F8FAFC',
        rootSub: '#94A3B8',
        branchFill: '#162033',
        branchStroke: '#334155',
        branchText: '#F1F5F9',
        branchSub: '#94A3B8',
        branchActiveFill: '#006591',
        branchActiveStroke: '#39B8FD',
        branchActiveHalo: 'rgba(57, 184, 253, 0.22)',
        leafFill: '#11192A',
        leafStroke: '#2E3E59',
        leafText: '#E2E8F0',
        leafSelectedFill: '#0C354D',
        leafSelectedStroke: '#39B8FD',
        leafRecallFill: '#0F273B',
        leafRecallStroke: '#39B8FD',
        leafRecallText: '#7DD3FC',
      }
    : {
        edgeInactive: '#CBD5E1',
        edgeActive: '#006591',
        edgeLeafInactive: '#DCE5F2',
        rootFill: '#131B2E',
        rootStroke: '#1E293B',
        rootTitle: '#FFFFFF',
        rootSub: '#94A3B8',
        branchFill: '#FFFFFF',
        branchStroke: '#D6DFEC',
        branchText: '#0F172A',
        branchSub: '#64748B',
        branchActiveFill: '#006591',
        branchActiveStroke: '#005176',
        branchActiveHalo: 'rgba(0, 101, 145, 0.16)',
        leafFill: '#FFFFFF',
        leafStroke: '#D6DFEC',
        leafText: '#1E293B',
        leafSelectedFill: '#E0F2FE',
        leafSelectedStroke: '#006591',
        leafRecallFill: '#EFF6FF',
        leafRecallStroke: '#39B8FD',
        leafRecallText: '#006591',
      };

  const dotGridStyle: React.CSSProperties = {
    backgroundImage: isDark
      ? 'radial-gradient(circle, rgba(148, 163, 184, 0.16) 1px, transparent 1px)'
      : 'radial-gradient(circle, rgba(19, 27, 46, 0.13) 1px, transparent 1px)',
    backgroundSize: '20px 20px',
  };

  return (
    <div className="flex h-full flex-col lg:flex-row overflow-hidden bg-[var(--color-bg-canvas)]">
      {/* Left Internal Rail: Active Ontology, Connected Smart Library Sources & Real Graph Mastery */}
      <aside className="flex w-full shrink-0 flex-col border-b lg:w-[258px] lg:border-b-0 lg:border-r border-[var(--color-border-default)] bg-[var(--color-bg-surface)] max-h-[260px] lg:max-h-none overflow-hidden">
        <div className="flex items-center justify-between border-b border-[var(--color-border-default)] px-4 py-3">
          <div>
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
              {L({
                pt: 'Estrutura Canónica',
                en: 'Canonical Structure',
                fr: 'Structure canonique',
              })}
            </p>
            <h2 className="text-sm font-bold text-[var(--color-text-primary)]">
              {L({
                pt: 'Ontologia Activa',
                ptPT: 'Ontologia Ativa',
                en: 'Active Ontology',
                fr: 'Ontologie active',
              })}
            </h2>
          </div>
          <span className="font-mono text-[11px] font-semibold tabular-nums text-[var(--color-action-primary)]">
            {L({
              pt: `${primaryBranches.length} ramos`,
              en: `${primaryBranches.length} branches`,
              fr: `${primaryBranches.length} branches`,
            })}
          </span>
        </div>

        {/* Scrollable Branches + Connected Sources */}
        <div className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
          {/* Primary Branches List */}
          <div className="space-y-1.5" role="list">
            {primaryBranches.map((branch, idx) => {
              const kids = childrenByParent.get(branch.id) ?? [];
              const branchNodes = [branch, ...kids];
              const doneInBranch = branchNodes.filter(
                (n) => n.validatedByUser || revealedSet.has(n.id),
              ).length;
              const isBranchComplete = branchNodes.length > 0 && doneInBranch === branchNodes.length;
              const isActive = activeBranchId === branch.id;
              const isCollapsed = collapsedBranches.has(branch.id);

              return (
                <div
                  key={branch.id}
                  role="listitem"
                  className={`rounded-xl border transition-colors ${
                    isActive
                      ? 'border-[var(--color-action-primary)] bg-[var(--color-action-primary)]/8'
                      : 'border-[var(--color-border-default)] bg-[var(--color-bg-canvas)]/55 hover:border-[var(--color-border-strong)]'
                  }`}
                >
                  <div className="flex items-center gap-2 px-2.5 py-2">
                    <button
                      type="button"
                      onClick={() => focusBranch(branch.id)}
                      className="flex min-w-0 flex-1 items-start gap-2 text-left cursor-pointer"
                    >
                      <span className="mt-0.5 shrink-0">
                        {isActive ? (
                          <Focus className="h-4 w-4 text-[var(--color-action-primary)]" />
                        ) : isBranchComplete ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <Circle className="h-4 w-4 text-[var(--color-text-muted)]" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="truncate text-xs font-semibold text-[var(--color-text-primary)]">
                            {idx + 1}. {branch.label}
                          </span>
                          {isActive && (
                            <span className="shrink-0 font-mono text-[9px] font-bold uppercase tracking-wider text-[var(--color-action-primary)]">
                              {L({ pt: 'Foco', en: 'Focus', fr: 'Focus' })}
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] tabular-nums text-[var(--color-text-muted)]">
                          {isActive
                            ? L({
                                pt: `Em foco · ${kids.length} conceitos`,
                                en: `In focus · ${kids.length} concepts`,
                                fr: `En focus · ${kids.length} concepts`,
                              })
                            : L({
                                pt: `${doneInBranch}/${branchNodes.length} dominados · ${kids.length} nós`,
                                en: `${doneInBranch}/${branchNodes.length} mastered · ${kids.length} nodes`,
                                fr: `${doneInBranch}/${branchNodes.length} maîtrisés · ${kids.length} nœuds`,
                              })}
                        </p>
                      </div>
                    </button>

                    {kids.length > 0 && (
                      <button
                        type="button"
                        onClick={() => toggleBranchCollapse(branch.id)}
                        aria-label={
                          isCollapsed
                            ? L({ pt: 'Expandir ramo', en: 'Expand branch', fr: 'Déplier la branche' })
                            : L({ pt: 'Recolher ramo', en: 'Collapse branch', fr: 'Replier la branche' })
                        }
                        className="rounded-md p-1 text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] cursor-pointer"
                      >
                        {isCollapsed ? (
                          <ChevronRight className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Connected Real Smart Library Sources */}
          <div className="space-y-2 border-t border-[var(--color-border-default)] pt-3">
            <div className="flex items-center justify-between">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                {L({
                  pt: 'Fontes Conectadas',
                  en: 'Connected Sources',
                  fr: 'Sources connectées',
                })}
              </p>
              <span className="font-mono text-[10px] tabular-nums text-[var(--color-text-secondary)]">
                {linkedDocuments.length}
              </span>
            </div>

            <div className="space-y-1.5">
              {linkedDocuments.slice(0, 4).map((doc) => {
                const citCount = citationsCountByDoc.get(doc.id) ?? 0;
                const isSelectedSource = doc.id === (selectedDocId || activeDocument?.id);
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => setSelectedDocId(doc.id)}
                    className={`flex w-full items-start gap-2 rounded-xl border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                      isSelectedSource
                        ? 'border-[var(--color-action-primary)]/40 bg-[var(--color-bg-subtle)]'
                        : 'border-[var(--color-border-default)] bg-[var(--color-bg-canvas)]/40 hover:border-[var(--color-border-strong)]'
                    }`}
                  >
                    <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--color-action-primary)]" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium text-[var(--color-text-primary)]">
                        {doc.title}
                      </p>
                      <p className="mt-0.5 font-mono text-[10px] tabular-nums text-[var(--color-text-muted)]">
                        {L({
                          pt: `${doc.pageCount} pág. · ${citCount} citações`,
                          en: `${doc.pageCount} pp. · ${citCount} citations`,
                          fr: `${doc.pageCount} p. · ${citCount} citations`,
                        })}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Sticky Bottom: Real Graph Mastery Card */}
        <div className="shrink-0 border-t border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/70 p-3.5 space-y-2">
          <div className="flex items-baseline justify-between">
            <span className="text-xs font-semibold text-[var(--color-text-primary)]">
              {L({
                pt: 'Domínio do Grafo',
                en: 'Graph Mastery',
                fr: 'Maîtrise du graphe',
              })}
            </span>
            <span className="font-mono text-sm font-bold tabular-nums text-[var(--color-action-primary)]">
              {masteryPct}%
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-border-default)]">
            <div
              className="h-full rounded-full bg-[var(--color-action-primary)] transition-all duration-300"
              style={{ width: `${masteryPct}%` }}
            />
          </div>
          <p className="text-[11px] tabular-nums text-[var(--color-text-muted)]">
            {L({
              pt: `${masteredNodeCount} de ${totalNodes} conceitos-chave dominados`,
              en: `${masteredNodeCount} of ${totalNodes} key concepts mastered`,
              fr: `${masteredNodeCount} sur ${totalNodes} concepts clés maîtrisés`,
            })}
          </p>
        </div>
      </aside>

      {/* Right Main Interactive Stage: Toolbar + Dot-Grid SVG Canvas + Docked Node Inspector */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Validation Banner (compact when needed) */}
        {(dirty || draft.validationStatus === 'ai_draft') && (
          <div className="shrink-0 border-b border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-4 py-2">
            <ValidationStatusBanner
              status={draft.validationStatus}
              dirty={dirty}
              saving={isSaving}
              artifactLabel={L({ pt: 'Mapa Mental', en: 'Mind Map', fr: 'Carte Mentale' })}
              onSave={() => handleSave(false)}
              onMarkValidated={() => handleSave(true)}
            />
          </div>
        )}

        {/* Top Graph Toolbar */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-4 py-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--color-text-primary)] whitespace-nowrap">
              <Brain className="h-4 w-4 text-[var(--color-action-primary)]" />
              {L({ pt: 'Grafo Dinâmico', en: 'Dynamic Graph', fr: 'Graphe dynamique' })}
            </span>
            <span className="hidden sm:inline font-mono text-[11px] tabular-nums text-[var(--color-text-muted)] whitespace-nowrap">
              {L({
                pt: `${primaryBranches.length} ramos · ${totalLeaves} folhas`,
                en: `${primaryBranches.length} branches · ${totalLeaves} leaves`,
                fr: `${primaryBranches.length} branches · ${totalLeaves} feuilles`,
              })}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                setCollapsedBranches(
                  collapsedBranches.size > 0
                    ? new Set()
                    : new Set(primaryBranches.map((b) => b.id)),
                )
              }
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--color-text-secondary)] hover:border-[var(--color-border-strong)] hover:text-[var(--color-text-primary)] cursor-pointer whitespace-nowrap"
            >
              {collapsedBranches.size > 0 ? (
                <>
                  <ChevronDown className="h-3.5 w-3.5" />
                  <span>{L({ pt: 'Expandir tudo', en: 'Expand all', fr: 'Tout déplier' })}</span>
                </>
              ) : (
                <>
                  <ChevronUp className="h-3.5 w-3.5" />
                  <span>{L({ pt: 'Fechar ramos', en: 'Collapse branches', fr: 'Replier' })}</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setRecallMode((r) => !r)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                recallMode
                  ? 'border-[var(--color-action-primary)] bg-[var(--color-action-primary)] text-white shadow-2xs'
                  : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] text-[var(--color-text-primary)] hover:border-[var(--color-action-primary)]'
              }`}
            >
              {recallMode ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
              <span>
                {recallMode
                  ? L({
                      pt: 'Modo Recordação: Activo',
                      ptPT: 'Modo Recordação: Ativo',
                      en: 'Recall Mode: On',
                      fr: 'Mode Rappel : Actif',
                    })
                  : L({
                      pt: 'Modo Recordação',
                      en: 'Recall Mode',
                      fr: 'Mode Rappel',
                    })}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setAddingToParentId(null)}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--color-text-secondary)] hover:border-[var(--color-border-strong)] hover:text-[var(--color-text-primary)] cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {L({ pt: 'Novo Ramo', en: 'New Branch', fr: 'Branche' })}
              </span>
            </button>

            {/* Zoom Controls */}
            <div className="hidden md:inline-flex items-center rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-0.5">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.15).toFixed(2))))}
                aria-label={L({ pt: 'Reduzir zoom', en: 'Zoom out', fr: 'Dézoomer' })}
                className="rounded-md p-1 text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-surface)] hover:text-[var(--color-text-primary)] cursor-pointer"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                className="px-1.5 font-mono text-[10px] font-semibold tabular-nums text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(1.45, Number((z + 0.15).toFixed(2))))}
                aria-label={L({ pt: 'Aumentar zoom', en: 'Zoom in', fr: 'Zoomer' })}
                className="rounded-md p-1 text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-surface)] hover:text-[var(--color-text-primary)] cursor-pointer"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Export Menu (SVG + PNG) */}
            <div className="relative" ref={exportMenuRef}>
              <button
                type="button"
                onClick={() => setExportMenuOpen((o) => !o)}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--color-text-secondary)] hover:border-[var(--color-border-strong)] hover:text-[var(--color-text-primary)] cursor-pointer whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{L({ pt: 'Exportar', en: 'Export', fr: 'Exporter' })}</span>
              </button>
              {exportMenuOpen && (
                <div className="absolute right-0 top-full z-20 mt-1.5 w-40 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-1 shadow-lg">
                  <button
                    type="button"
                    onClick={handleExportSvg}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
                    <span>{L({ pt: 'Imagem SVG', en: 'SVG Vector', fr: 'Vecteur SVG' })}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleExportPng}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer"
                  >
                    <ImageIcon className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
                    <span>{L({ pt: 'Imagem PNG HD', en: 'HD PNG Image', fr: 'Image PNG HD' })}</span>
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={isGenerating}
              onClick={() => onGenerate(selectedDocId || activeDocument?.id)}
              aria-label={L({ pt: 'Regenerar Mapa Mental', en: 'Regenerate Mind Map', fr: 'Régénérer la carte mentale' })}
              title={L({ pt: 'Regenerar Mapa Mental', en: 'Regenerate Mind Map', fr: 'Régénérer la carte mentale' })}
              className="inline-flex items-center gap-1 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--color-text-secondary)] hover:border-[var(--color-border-strong)] hover:text-[var(--color-text-primary)] disabled:opacity-50 cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isGenerating ? 'animate-spin' : ''}`} />
              <span className="hidden xl:inline">
                {L({ pt: 'Regenerar', en: 'Regenerate', fr: 'Régénérer' })}
              </span>
            </button>
          </div>
        </div>

        {/* Active Recall Progress Strip */}
        {recallMode && (
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[var(--color-action-primary)]/20 bg-[var(--color-action-primary)]/8 px-4 py-2 text-xs">
            <span className="text-[var(--color-text-primary)]">
              {L({
                pt: (
                  <>
                    <strong>Modo Recordação Activo:</strong> selecciona um nó velado, tenta recordar
                    a resposta e revela para registar o teu domínio real.
                  </>
                ),
                ptPT: (
                  <>
                    <strong>Modo Recordação Ativo:</strong> seleciona um nó velado, tenta recordar a
                    resposta e revela para registar o teu domínio real.
                  </>
                ),
                en: (
                  <>
                    <strong>Active Recall On:</strong> click a veiled node, recall the concept
                    first, then reveal to log your real retention.
                  </>
                ),
                fr: (
                  <>
                    <strong>Mode Rappel actif :</strong> cliquez sur un nœud masqué, tentez de
                    répondre puis révélez pour enregistrer votre maîtrise réelle.
                  </>
                ),
              })}
            </span>
            <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums text-[var(--color-action-primary)]">
              <span>
                {L({
                  pt: `Revelados: ${revealedSet.size}/${totalNodes}`,
                  en: `Revealed: ${revealedSet.size}/${totalNodes}`,
                  fr: `Révélés : ${revealedSet.size}/${totalNodes}`,
                })}
              </span>
              <span>
                {L({ pt: 'Recuperação:', en: 'Recall:', fr: 'Rappel :' })}{' '}
                {draft.recallStats.attempted > 0
                  ? `${draft.recallStats.remembered}/${draft.recallStats.attempted} (${Math.round((draft.recallStats.remembered / draft.recallStats.attempted) * 100)}%)`
                  : '—'}
              </span>
              <button
                type="button"
                onClick={() =>
                  setDraft({
                    ...draft,
                    recallStats: { attempted: 0, remembered: 0, revealedNodeIds: [] },
                  })
                }
                className="inline-flex items-center gap-1 font-sans font-semibold underline hover:opacity-80 cursor-pointer"
              >
                <RotateCcw className="h-3 w-3" />
                {L({ pt: 'Reiniciar', en: 'Reset', fr: 'Réinitialiser' })}
              </button>
            </div>
          </div>
        )}

        {/* Editorial Dot-Grid Interactive SVG Canvas */}
        <div
          className="relative flex-1 overflow-auto bg-[#F8F9FF] dark:bg-[#0B1220] p-3"
          style={dotGridStyle}
        >
          <div
            className="mx-auto flex min-h-full items-center justify-center transition-transform duration-150 origin-center"
            style={{
              width: `${Math.round(100 * zoom)}%`,
              minWidth: `${Math.round(700 * zoom)}px`,
            }}
          >
            <svg
              ref={svgRef}
              viewBox="0 0 960 540"
              className="h-[340px] sm:h-[400px] lg:h-[430px] w-full select-none"
              role="img"
              aria-label={L({
                pt: `Mapa mental de ${draft.rootTitle}`,
                en: `Mind map for ${draft.rootTitle}`,
                fr: `Carte mentale de ${draft.rootTitle}`,
              })}
            >
              {/* Smooth Bézier Curves */}
              {allLayout.map((branch) => {
                const isBranchFocused = activeBranchId === branch.node.id;
                return (
                  <g key={`edges_${branch.node.id}`}>
                    <path
                      d={`M 480 270 C ${(480 + branch.x) / 2} 270, ${(480 + branch.x) / 2} ${branch.y}, ${branch.x} ${branch.y}`}
                      fill="none"
                      stroke={isBranchFocused ? svgPalette.edgeActive : svgPalette.edgeInactive}
                      strokeWidth={isBranchFocused ? 2.8 : 1.6}
                      strokeLinecap="round"
                    />
                    {branch.children.map((child) => {
                      const isChildSelected = selectedNode?.id === child.node.id;
                      const isChildMasked = recallMode && !revealedSet.has(child.node.id);
                      return (
                        <path
                          key={`edge_${child.node.id}`}
                          d={`M ${branch.x} ${branch.y} C ${(branch.x + child.x) / 2} ${branch.y}, ${(branch.x + child.x) / 2} ${child.y}, ${child.x} ${child.y}`}
                          fill="none"
                          stroke={
                            isChildSelected || isBranchFocused
                              ? svgPalette.edgeActive
                              : svgPalette.edgeLeafInactive
                          }
                          strokeOpacity={isChildSelected ? 1 : isBranchFocused ? 0.65 : 0.85}
                          strokeWidth={isChildSelected ? 2.2 : isBranchFocused ? 1.6 : 1.25}
                          strokeDasharray={isChildMasked ? '5 4' : undefined}
                        />
                      );
                    })}
                  </g>
                );
              })}

              {/* Central Deep Navy Root Node */}
              <g transform="translate(375, 224)">
                <rect
                  width="210"
                  height="92"
                  rx="16"
                  fill={svgPalette.rootFill}
                  stroke={svgPalette.rootStroke}
                  strokeWidth="2"
                />
                {rootTitleLines.map((line, lineIdx) => (
                  <text
                    key={lineIdx}
                    x="105"
                    y={rootTitleLines.length === 1 ? 42 : 34 + lineIdx * 17}
                    textAnchor="middle"
                    fill={svgPalette.rootTitle}
                    fontSize="13"
                    fontWeight="700"
                  >
                    {line}
                  </text>
                ))}
                <text
                  x="105"
                  y="73"
                  textAnchor="middle"
                  fill={svgPalette.rootSub}
                  fontSize="10"
                  fontFamily="monospace"
                >
                  {L({
                    pt: `${primaryBranches.length} Ramos · ${totalLeaves} Folhas`,
                    en: `${primaryBranches.length} Branches · ${totalLeaves} Leaves`,
                    fr: `${primaryBranches.length} Branches · ${totalLeaves} Feuilles`,
                  })}
                </text>
              </g>

              {/* Primary Branch & Leaf Nodes */}
              {allLayout.map((branch, bIdx) => {
                const bSelected = selectedNode?.id === branch.node.id;
                const bActive = activeBranchId === branch.node.id;
                const bMasked = recallMode && !revealedSet.has(branch.node.id);
                const kidCount = (childrenByParent.get(branch.node.id) ?? []).length;

                return (
                  <g key={`node_${branch.node.id}`}>
                    <g
                      transform={`translate(${branch.x - 90}, ${branch.y - 26})`}
                      onClick={() => focusBranch(branch.node.id)}
                      className="cursor-pointer"
                    >
                      {bActive && (
                        <rect
                          x="-6"
                          y="-6"
                          width="192"
                          height="64"
                          rx="16"
                          fill={svgPalette.branchActiveHalo}
                        />
                      )}
                      <rect
                        width="180"
                        height="52"
                        rx="12"
                        fill={bActive ? svgPalette.branchActiveFill : svgPalette.branchFill}
                        stroke={
                          bSelected || bActive
                            ? svgPalette.branchActiveStroke
                            : branch.node.validatedByUser
                              ? '#10B981'
                              : svgPalette.branchStroke
                        }
                        strokeWidth={bSelected || bActive ? 2 : 1.25}
                        strokeDasharray={bMasked ? '5 4' : undefined}
                      />
                      <circle
                        cx="16"
                        cy="26"
                        r="4"
                        fill={
                          bActive
                            ? '#FFFFFF'
                            : branch.node.validatedByUser
                              ? '#10B981'
                              : '#006591'
                        }
                      />
                      <text
                        x="28"
                        y="23"
                        fill={bActive ? '#FFFFFF' : svgPalette.branchText}
                        fontSize="11.5"
                        fontWeight="700"
                      >
                        {bMasked
                          ? L({
                              pt: '[Recordar ramo]',
                              en: '[Recall branch]',
                              fr: '[Rappeler branche]',
                            })
                          : `${bIdx + 1}. ${
                              branch.node.label.length > 18
                                ? `${branch.node.label.slice(0, 17)}…`
                                : branch.node.label
                            }`}
                      </text>
                      <text
                        x="28"
                        y="40"
                        fill={bActive ? '#BAE6FD' : svgPalette.branchSub}
                        fontSize="9.5"
                        fontFamily="monospace"
                      >
                        {bActive
                          ? L({
                              pt: `Em foco · ${kidCount} conceitos`,
                              en: `In focus · ${kidCount} concepts`,
                              fr: `En focus · ${kidCount} concepts`,
                            })
                          : L({
                              pt: `${kidCount} determinantes`,
                              en: `${kidCount} sub-concepts`,
                              fr: `${kidCount} sous-concepts`,
                            })}
                      </text>
                    </g>

                    {branch.children.map((child) => {
                      const cSelected = selectedNode?.id === child.node.id;
                      const cMasked = recallMode && !revealedSet.has(child.node.id);
                      return (
                        <g
                          key={`leaf_${child.node.id}`}
                          transform={`translate(${child.x - 76}, ${child.y - 17})`}
                          onClick={() => {
                            setSelectedNodeId(child.node.id);
                            setEditingNode(false);
                          }}
                          className="cursor-pointer"
                        >
                          <rect
                            width="152"
                            height="34"
                            rx="9"
                            fill={
                              cMasked
                                ? svgPalette.leafRecallFill
                                : cSelected
                                  ? svgPalette.leafSelectedFill
                                  : svgPalette.leafFill
                            }
                            stroke={
                              cSelected
                                ? svgPalette.leafSelectedStroke
                                : cMasked
                                  ? svgPalette.leafRecallStroke
                                  : child.node.validatedByUser
                                    ? '#10B981'
                                    : svgPalette.leafStroke
                            }
                            strokeWidth={cSelected ? 2 : 1.15}
                            strokeDasharray={cMasked ? '4 3' : undefined}
                          />
                          <text
                            x="12"
                            y="21"
                            fill={
                              cMasked
                                ? svgPalette.leafRecallText
                                : svgPalette.leafText
                            }
                            fontSize="10.2"
                            fontWeight={cSelected || cMasked ? '600' : '500'}
                          >
                            {cMasked
                              ? L({
                                  pt: '? Testar recordação',
                                  en: '? Test recall',
                                  fr: '? Tester le rappel',
                                })
                              : child.node.label.length > 20
                                ? `${child.node.label.slice(0, 19)}…`
                                : child.node.label}
                          </text>
                        </g>
                      );
                    })}
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Inline Add Node Form */}
        {addingToParentId !== undefined && (
          <form
            onSubmit={handleAddNode}
            className="shrink-0 border-t border-[var(--color-action-primary)]/40 bg-[var(--color-bg-surface)] px-4 py-3 space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-[var(--color-text-primary)]">
                {addingToParentId === null
                  ? L({
                      pt: 'Adicionar Novo Ramo Primário',
                      en: 'Add New Primary Branch',
                      fr: 'Ajouter une nouvelle branche principale',
                    })
                  : L({
                      pt: 'Adicionar Sub-conceito ao Ramo Seleccionado',
                      ptPT: 'Adicionar Sub-conceito ao Ramo Selecionado',
                      en: 'Add Sub-concept to Selected Branch',
                      fr: 'Ajouter un sous-concept à la branche sélectionnée',
                    })}
              </p>
              <button
                type="button"
                onClick={() => setAddingToParentId(undefined)}
                className="text-xs text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer"
              >
                {L({ pt: 'Cancelar', en: 'Cancel', fr: 'Annuler' })}
              </button>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <input
                type="text"
                required
                value={newNodeLabel}
                onChange={(e) => setNewNodeLabel(e.target.value)}
                placeholder={L({
                  pt: 'Nome curto do conceito...',
                  en: 'Short concept name...',
                  fr: 'Nom court du concept...',
                })}
                className="rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 py-1.5 text-xs text-[var(--color-text-primary)]"
              />
              <input
                type="text"
                value={newNodeSummary}
                onChange={(e) => setNewNodeSummary(e.target.value)}
                placeholder={L({
                  pt: 'Síntese ou definição operacional...',
                  en: 'Summary or operational definition...',
                  fr: 'Synthèse ou définition opérationnelle...',
                })}
                className="rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 py-1.5 text-xs text-[var(--color-text-primary)]"
              />
            </div>
            <Button size="sm" type="submit" variant="primary" leftIcon={<Plus className="h-3.5 w-3.5" />}>
              {L({ pt: 'Adicionar ao Mapa', en: 'Add to Map', fr: 'Ajouter à la carte' })}
            </Button>
          </form>
        )}

        {/* Docked Bottom Node Inspector Card */}
        {selectedNode && (
          <section className="shrink-0 border-t border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-4 sm:px-5 py-3.5 space-y-3 max-h-[42%] overflow-y-auto">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-action-primary)]">
                    {L({ pt: 'INSPETOR DE NÓ', en: 'NODE INSPECTOR', fr: 'INSPECTEUR DE NŒUD' })} ·{' '}
                    {selectedNode.parentId
                      ? L({ pt: 'Folha', en: 'Leaf', fr: 'Feuille' })
                      : L({ pt: 'Ramo Primário', en: 'Primary Branch', fr: 'Branche principale' })}
                  </span>
                  <EpistemicBadge status={selectedNode.epistemicStatus} compact />
                  {selectedNode.validatedByUser && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="h-3 w-3" />
                      {L({ pt: 'Validado', en: 'Validated', fr: 'Validé' })}
                    </span>
                  )}
                </div>

                <h3 className="text-sm sm:text-base font-bold text-[var(--color-text-primary)]">
                  {isSelectedHiddenByRecall
                    ? L({
                        pt: 'Desafio de Recordação Activa',
                        ptPT: 'Desafio de Recordação Ativa',
                        en: 'Active Recall Challenge',
                        fr: 'Défi de rappel actif',
                      })
                    : selectedNode.label}
                </h3>
              </div>

              {/* Compact Node Editing Actions */}
              <div className="flex flex-wrap items-center gap-1">
                {!selectedNode.parentId && (
                  <Button
                    size="sm"
                    variant="ghost"
                    leftIcon={<Plus className="h-3.5 w-3.5" />}
                    onClick={() => setAddingToParentId(selectedNode.id)}
                  >
                    {L({ pt: 'Sub-nó', en: 'Sub-node', fr: 'Sous-nœud' })}
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  leftIcon={<Edit3 className="h-3.5 w-3.5" />}
                  onClick={() => setEditingNode((v) => !v)}
                >
                  {editingNode
                    ? L({ pt: 'Fechar', en: 'Close', fr: 'Fermer' })
                    : L({ pt: 'Editar', en: 'Edit', fr: 'Modifier' })}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  leftIcon={<Check className="h-3.5 w-3.5" />}
                  onClick={() =>
                    updateNode(selectedNode.id, { validatedByUser: !selectedNode.validatedByUser })
                  }
                >
                  {selectedNode.validatedByUser
                    ? L({ pt: 'Desmarcar', en: 'Unmark', fr: 'Décocher' })
                    : L({ pt: 'Validar', en: 'Validate', fr: 'Valider' })}
                </Button>
                <button
                  type="button"
                  onClick={() => deleteNode(selectedNode.id)}
                  title={L({ pt: 'Eliminar nó', en: 'Delete node', fr: 'Supprimer le nœud' })}
                  className="rounded-lg p-1.5 text-[var(--color-text-muted)] hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/30 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {isSelectedHiddenByRecall ? (
              <div className="rounded-xl border border-[var(--color-action-primary)]/30 bg-[var(--color-action-primary)]/6 p-3.5 space-y-2.5">
                <p className="text-xs sm:text-sm font-semibold text-[var(--color-text-primary)]">
                  {selectedNode.recallQuestion ||
                    L({
                      pt: 'Consegues recordar os pontos-chave deste conceito antes de revelar?',
                      en: 'Can you recall the key points of this concept before revealing it?',
                      fr: 'Pouvez-vous vous rappeler les points clés de ce concept avant de le révéler ?',
                    })}
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="primary"
                    leftIcon={<Check className="h-3.5 w-3.5" />}
                    onClick={() => handleRevealNode(selectedNode.id, true)}
                  >
                    {L({
                      pt: 'Lembrei-me — Revelar',
                      en: 'I remembered — Reveal',
                      fr: 'Je m’en souviens — Révéler',
                    })}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    leftIcon={<Eye className="h-3.5 w-3.5" />}
                    onClick={() => handleRevealNode(selectedNode.id, false)}
                  >
                    {L({
                      pt: 'Preciso rever — Revelar',
                      en: 'Need review — Reveal',
                      fr: 'À revoir — Révéler',
                    })}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    leftIcon={<MessageSquare className="h-3.5 w-3.5" />}
                    onClick={() => onAskTutorAboutNode(selectedNode, { socratic: true })}
                  >
                    {L({
                      pt: 'Pedir pista socrática ao Kudu',
                      en: 'Ask Kudu for a Socratic hint',
                      fr: 'Demander un indice socratique à Kudu',
                    })}
                  </Button>
                </div>
              </div>
            ) : editingNode ? (
              <div className="space-y-2">
                <input
                  type="text"
                  value={selectedNode.label}
                  onChange={(e) => updateNode(selectedNode.id, { label: e.target.value })}
                  className="w-full rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 py-1.5 text-xs font-bold text-[var(--color-text-primary)]"
                />
                <textarea
                  rows={2}
                  value={selectedNode.summary}
                  onChange={(e) => updateNode(selectedNode.id, { summary: e.target.value })}
                  className="w-full rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 py-1.5 text-xs text-[var(--color-text-primary)]"
                />
                <div className="grid gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    value={selectedNode.recallQuestion ?? ''}
                    onChange={(e) =>
                      updateNode(selectedNode.id, { recallQuestion: e.target.value })
                    }
                    placeholder={L({
                      pt: 'Pergunta de recordação activa...',
                      ptPT: 'Pergunta de recordação ativa...',
                      en: 'Active recall question...',
                      fr: 'Question de rappel actif...',
                    })}
                    className="rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 py-1.5 text-xs text-[var(--color-text-primary)]"
                  />
                  <select
                    value={selectedNode.epistemicStatus}
                    onChange={(e) =>
                      updateNode(selectedNode.id, {
                        epistemicStatus: e.target.value as EpistemicStatus,
                      })
                    }
                    className="rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 py-1.5 text-xs text-[var(--color-text-primary)]"
                  >
                    <option value="direct_source">
                      {L({ pt: 'Fonte Directa', ptPT: 'Fonte Direta', en: 'Direct Source', fr: 'Source directe' })}
                    </option>
                    <option value="ai_interpretation">
                      {L({ pt: 'Interpretação IA', en: 'AI Interpretation', fr: 'Interprétation IA' })}
                    </option>
                    <option value="inference">
                      {L({ pt: 'Inferência', en: 'Inference', fr: 'Inférence' })}
                    </option>
                    <option value="unconfirmed">
                      {L({ pt: 'Não Confirmado', en: 'Unconfirmed', fr: 'Non confirmé' })}
                    </option>
                  </select>
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-xs sm:text-[13px] leading-relaxed text-[var(--color-text-secondary)]">
                  {selectedNode.summary}
                </p>
                {selectedNode.formulaOrKeyFact && (
                  <div className="rounded-lg bg-[var(--color-bg-subtle)] px-3 py-1.5 font-mono text-xs text-[var(--color-text-primary)]">
                    {selectedNode.formulaOrKeyFact}
                  </div>
                )}
              </div>
            )}

            {/* Real Action Footer: Canonical Citation + Train Flashcards + Ask Tutor Kudu */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-[var(--color-border-default)] pt-2.5">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                {primaryCitation ? (
                  <button
                    type="button"
                    onClick={() => onOpenCitation(primaryCitation)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-action-primary)] hover:underline cursor-pointer whitespace-nowrap"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>
                      {L({
                        pt: `Ver Fonte Canónica (Pág. ${primaryCitation.pageNumber})`,
                        en: `View Canonical Source (p. ${primaryCitation.pageNumber})`,
                        fr: `Voir la source canonique (p. ${primaryCitation.pageNumber})`,
                      })}
                    </span>
                    <ExternalLink className="h-3 w-3" />
                  </button>
                ) : (
                  <CitationChips
                    citationIds={selectedNode.citationIds}
                    allCitations={allCitations}
                    onOpenCitation={onOpenCitation}
                  />
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {onTrainFlashcards && (
                  <Button
                    size="sm"
                    variant="secondary"
                    leftIcon={<Layers className="h-3.5 w-3.5" />}
                    onClick={() =>
                      onTrainFlashcards({
                        topic: selectedNode.label,
                        documentId: primaryCitation?.documentId ?? selectedDocId ?? activeDocument?.id,
                      })
                    }
                  >
                    {L({
                      pt: 'Treinar Flashcards',
                      en: 'Train Flashcards',
                      fr: 'Réviser Flashcards',
                    })}
                  </Button>
                )}

                <Button
                  size="sm"
                  variant="primary"
                  leftIcon={<MessageSquare className="h-3.5 w-3.5" />}
                  onClick={() => onAskTutorAboutNode(selectedNode, { socratic: recallMode })}
                >
                  {recallMode
                    ? L({
                        pt: 'Praticar com Kudu',
                        en: 'Practice with Kudu',
                        fr: 'Pratiquer avec Kudu',
                      })
                    : L({
                        pt: 'Perguntar ao Kudu',
                        en: 'Ask Kudu',
                        fr: 'Demander à Kudu',
                      })}
                </Button>
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
