import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Brain,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Edit3,
  Eye,
  EyeOff,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Button } from '@/src/components/ui/Button';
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
  onAskTutorAboutNode: (node: MindMapNode) => void;
  onOpenAddSources: () => void;
}

/**
 * SCR-18 (Modo Mapa Mental) & SCR-97 (Modo Mapa Mental com Recordação)
 * High-contrast obsidian interactive canvas with expandable/collapsible branches,
 * active recall masking + self-assessment tracking, full node editing, SVG export,
 * and explicit non-validated AI draft state until reviewed by the user.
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
  onOpenAddSources,
}: MindMapTabProps) {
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
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    setDraft(mindMap ?? null);
    setDirty(false);
    setEditingNode(false);
    setSelectedNodeId(mindMap?.nodes[0]?.id ?? null);
  }, [mindMap]);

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

  if (linkedDocuments.length === 0) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="max-w-md rounded-2xl border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] p-6 text-center">
          <Brain className="mx-auto h-8 w-8 text-[var(--color-action-primary)]" />
          <h3 className="mt-3 text-base font-bold text-[var(--color-text-primary)]">
            Vincule fontes para construir o Mapa Mental
          </h3>
          <p className="mt-1.5 text-xs text-[var(--color-text-secondary)]">
            Adicione um documento da Smart Library para extrair ramos conceptuais interactivos com
            Modo de Recordação Activa (SCR-18 / SCR-97).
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
            SCR-18 & SCR-97 · Mapa Mental + Recordação Activa
          </span>
          <h2 className="text-xl font-bold text-[var(--color-text-primary)]">
            Vê como as ideias se ligam — e testa a tua memória.
          </h2>
          <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
            A Kudula gera um mapa mental interactivo a partir do documento seleccionado, com ramos
            expansíveis, citações verificáveis e <strong>Modo Recordação</strong> para auto-teste
            activo. Todo o mapa nasce como rascunho editável para que possas corrigir e validar.
          </p>
          <select
            aria-label="Documento para mapa mental"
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
            {isGenerating ? 'A mapear ramos conceptuais...' : 'Gerar Mapa Mental'}
          </Button>
        </div>
      </div>
    );
  }

  const revealedSet = new Set(draft.recallStats.revealedNodeIds);
  const totalLeaves = draft.nodes.filter((n) => n.parentId !== null).length;
  const validatedCount = draft.nodes.filter((n) => n.validatedByUser).length;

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
      summary: newNodeSummary.trim() || 'Nota conceptual adicionada manualmente pelo utilizador.',
      recallQuestion: `Como explicas "${newNodeLabel.trim()}"?`,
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

  const handleExportSvg = () => {
    if (!svgRef.current) return;
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svgRef.current);
    const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `kudula-mapa-mental-${Date.now()}.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  // Compute balanced left/right SVG positions for branches and leaves
  const leftBranches = primaryBranches.filter((_, idx) => idx % 2 === 1);
  const rightBranches = primaryBranches.filter((_, idx) => idx % 2 === 0);

  const layoutSide = (branches: MindMapNode[], side: 'left' | 'right') => {
    const items: Array<{
      node: MindMapNode;
      x: number;
      y: number;
      children: Array<{ node: MindMapNode; x: number; y: number }>;
    }> = [];
    const total = Math.max(1, branches.length);
    branches.forEach((b, idx) => {
      const y = 110 + (idx + 0.5) * (320 / total);
      const x = side === 'right' ? 625 : 275;
      const kids = collapsedBranches.has(b.id) ? [] : (childrenByParent.get(b.id) ?? []);
      const kidLayout = kids.map((k, kIdx) => {
        const offset = (kIdx - (kids.length - 1) / 2) * 56;
        return {
          node: k,
          x: side === 'right' ? 815 : 85,
          y: Math.max(36, Math.min(484, y + offset)),
        };
      });
      items.push({ node: b, x, y, children: kidLayout });
    });
    return items;
  };

  const rightLayout = layoutSide(rightBranches, 'right');
  const leftLayout = layoutSide(leftBranches, 'left');
  const allLayout = [...rightLayout, ...leftLayout];

  const isSelectedHiddenByRecall =
    recallMode && selectedNode && !revealedSet.has(selectedNode.id);

  return (
    <div className="h-full overflow-y-auto px-4 py-4 sm:px-6 space-y-4">
      <div className="mx-auto max-w-5xl space-y-4">
        <ValidationStatusBanner
          status={draft.validationStatus}
          dirty={dirty}
          saving={isSaving}
          artifactLabel="Mapa Mental"
          onSave={() => handleSave(false)}
          onMarkValidated={() => handleSave(true)}
        />

        {/* Deep Obsidian Interactive Canvas (Faithful to SCR-18 / SCR-97) */}
        <section className="overflow-hidden rounded-2xl border border-slate-800 bg-[#131B2E] text-white shadow-sm">
          {/* Top Canvas Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-sky-500/20 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-sky-300">
                  {recallMode ? 'SCR-97 · Modo Recordação Activo' : 'SCR-18 · Mapa Mental Dinâmico'}
                </span>
                <span className="font-mono text-[11px] tabular-nums text-slate-300">
                  {primaryBranches.length} ramos · {totalLeaves} folhas · {validatedCount}/
                  {draft.nodes.length} validados
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-300">
                Clique num nó para inspeccionar, editar ou verificar a citação original.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setCollapsedBranches(
                    collapsedBranches.size > 0
                      ? new Set()
                      : new Set(primaryBranches.map((b) => b.id)),
                  )
                }
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/8 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/15 cursor-pointer"
              >
                {collapsedBranches.size > 0 ? (
                  <>
                    <ChevronDown className="h-3.5 w-3.5" />
                    <span>Expandir tudo</span>
                  </>
                ) : (
                  <>
                    <ChevronUp className="h-3.5 w-3.5" />
                    <span>Fechar ramos</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => setRecallMode((r) => !r)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                  recallMode
                    ? 'bg-[#39B8FD] text-[#001E2F]'
                    : 'border border-sky-400/40 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25'
                }`}
              >
                {recallMode ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                <span>Modo Recordação: {recallMode ? 'Ativo' : 'Inativo'}</span>
              </button>

              <button
                type="button"
                onClick={() => setAddingToParentId(null)}
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/8 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/15 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Novo Ramo</span>
              </button>

              <button
                type="button"
                onClick={handleExportSvg}
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/8 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/15 cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>SVG</span>
              </button>

              <button
                type="button"
                disabled={isGenerating}
                onClick={() => onGenerate(selectedDocId || activeDocument?.id)}
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/8 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/15 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isGenerating ? 'animate-spin' : ''}`} />
                <span>Regenerar</span>
              </button>
            </div>
          </div>

          {/* Recall Progress Bar when SCR-97 Active */}
          {recallMode && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-sky-400/20 bg-sky-950/50 px-4 py-2 text-xs">
              <span className="text-sky-100">
                <strong>Recordação Activa (SCR-97):</strong> tenta responder à pergunta de cada nó
                antes de clicar em <em>Revelar</em>.
              </span>
              <div className="flex items-center gap-3 font-mono text-[11px] tabular-nums text-sky-200">
                <span>
                  Revelados: {revealedSet.size}/{draft.nodes.length}
                </span>
                <span>
                  Taxa de recuperação:{' '}
                  {draft.recallStats.attempted > 0
                    ? `${draft.recallStats.remembered}/${draft.recallStats.attempted} (${Math.round((draft.recallStats.remembered / draft.recallStats.attempted) * 100)}%)`
                    : 'Sem registos ainda'}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      recallStats: { attempted: 0, remembered: 0, revealedNodeIds: [] },
                    })
                  }
                  className="underline hover:text-white cursor-pointer"
                >
                  Reiniciar treino
                </button>
              </div>
            </div>
          )}

          {/* Interactive SVG Mind Map Canvas */}
          <div className="relative w-full overflow-x-auto bg-[radial-gradient(circle_at_center,rgba(57,184,253,0.12),transparent_65%)] p-3">
            <svg
              ref={svgRef}
              viewBox="0 0 900 520"
              className="mx-auto h-[380px] sm:h-[430px] w-full min-w-[700px] select-none"
              role="img"
              aria-label={`Mapa mental de ${draft.rootTitle}`}
            >
              {/* Curved Connections */}
              {allLayout.map((branch) => (
                <g key={`edges_${branch.node.id}`}>
                  <path
                    d={`M 450 260 C ${(450 + branch.x) / 2} 260, ${(450 + branch.x) / 2} ${branch.y}, ${branch.x} ${branch.y}`}
                    fill="none"
                    stroke={selectedNode?.id === branch.node.id ? '#39B8FD' : '#334155'}
                    strokeWidth={selectedNode?.id === branch.node.id ? 2.5 : 1.75}
                  />
                  {branch.children.map((child) => (
                    <path
                      key={`edge_${child.node.id}`}
                      d={`M ${branch.x} ${branch.y} C ${(branch.x + child.x) / 2} ${branch.y}, ${(branch.x + child.x) / 2} ${child.y}, ${child.x} ${child.y}`}
                      fill="none"
                      stroke={selectedNode?.id === child.node.id ? '#39B8FD' : '#26354F'}
                      strokeWidth={selectedNode?.id === child.node.id ? 2 : 1.3}
                      strokeDasharray={
                        recallMode && !revealedSet.has(child.node.id) ? '4 4' : undefined
                      }
                    />
                  ))}
                </g>
              ))}

              {/* Root Center Node */}
              <g transform="translate(360, 218)">
                <rect
                  width="180"
                  height="84"
                  rx="14"
                  fill="#FFFFFF"
                  stroke="#39B8FD"
                  strokeWidth="2"
                />
                <text
                  x="90"
                  y="24"
                  textAnchor="middle"
                  fill="#006591"
                  fontSize="9"
                  fontWeight="700"
                  fontFamily="monospace"
                >
                  NÓ CENTRAL RAIZ
                </text>
                <text
                  x="90"
                  y="45"
                  textAnchor="middle"
                  fill="#0B1C30"
                  fontSize="12"
                  fontWeight="700"
                >
                  {draft.rootTitle.length > 24
                    ? `${draft.rootTitle.slice(0, 22)}…`
                    : draft.rootTitle}
                </text>
                <text
                  x="90"
                  y="66"
                  textAnchor="middle"
                  fill="#45464D"
                  fontSize="10"
                  fontFamily="monospace"
                >
                  {primaryBranches.length} Ramos · {totalLeaves} Folhas
                </text>
              </g>

              {/* Branch & Leaf Nodes */}
              {allLayout.map((branch) => {
                const bSelected = selectedNode?.id === branch.node.id;
                const bMasked = recallMode && !revealedSet.has(branch.node.id);
                const kidCount = (childrenByParent.get(branch.node.id) ?? []).length;
                return (
                  <g key={`node_${branch.node.id}`}>
                    <g
                      transform={`translate(${branch.x - 84}, ${branch.y - 22})`}
                      onClick={() => {
                        setSelectedNodeId(branch.node.id);
                        setEditingNode(false);
                      }}
                      className="cursor-pointer"
                    >
                      <rect
                        width="168"
                        height="44"
                        rx="10"
                        fill={bSelected ? '#FFFFFF' : '#1E293B'}
                        stroke={
                          bSelected
                            ? '#39B8FD'
                            : branch.node.validatedByUser
                              ? '#10B981'
                              : '#475569'
                        }
                        strokeWidth={bSelected ? 2 : 1.2}
                      />
                      <text
                        x="12"
                        y="26"
                        fill={bSelected ? '#0B1C30' : '#F8FAFC'}
                        fontSize="11"
                        fontWeight="600"
                      >
                        {bMasked
                          ? '● [Ramo oculto — Recordar]'
                          : branch.node.label.length > 20
                            ? `${branch.node.label.slice(0, 19)}…`
                            : branch.node.label}
                      </text>
                      <text
                        x="156"
                        y="26"
                        textAnchor="end"
                        fill={bSelected ? '#006591' : '#94A3B8'}
                        fontSize="10"
                        fontFamily="monospace"
                      >
                        {kidCount}
                      </text>
                    </g>

                    {branch.children.map((child) => {
                      const cSelected = selectedNode?.id === child.node.id;
                      const cMasked = recallMode && !revealedSet.has(child.node.id);
                      return (
                        <g
                          key={`leaf_${child.node.id}`}
                          transform={`translate(${child.x - 74}, ${child.y - 17})`}
                          onClick={() => {
                            setSelectedNodeId(child.node.id);
                            setEditingNode(false);
                          }}
                          className="cursor-pointer"
                        >
                          <rect
                            width="148"
                            height="34"
                            rx="8"
                            fill={cSelected ? '#E0F2FE' : '#0F172A'}
                            stroke={
                              cSelected
                                ? '#39B8FD'
                                : child.node.validatedByUser
                                  ? '#10B981'
                                  : '#334155'
                            }
                            strokeWidth={cSelected ? 1.8 : 1}
                          />
                          <text
                            x="10"
                            y="21"
                            fill={cSelected ? '#001E2F' : '#CBD5E1'}
                            fontSize="10"
                            fontWeight="500"
                          >
                            {cMasked
                              ? '? [Testar recordação]'
                              : child.node.label.length > 21
                                ? `${child.node.label.slice(0, 20)}…`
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
        </section>

        {/* Add Node Inline Form */}
        {addingToParentId !== undefined && (
          <form
            onSubmit={handleAddNode}
            className="rounded-2xl border border-[var(--color-action-primary)]/40 bg-[var(--color-bg-surface)] p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-[var(--color-text-primary)]">
                {addingToParentId === null
                  ? 'Adicionar Novo Ramo Primário'
                  : 'Adicionar Sub-conceito ao Ramo Seleccionado'}
              </p>
              <button
                type="button"
                onClick={() => setAddingToParentId(undefined)}
                className="text-xs text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer"
              >
                Cancelar
              </button>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <input
                type="text"
                required
                value={newNodeLabel}
                onChange={(e) => setNewNodeLabel(e.target.value)}
                placeholder="Nome curto do conceito..."
                className="rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 py-2 text-xs text-[var(--color-text-primary)]"
              />
              <input
                type="text"
                value={newNodeSummary}
                onChange={(e) => setNewNodeSummary(e.target.value)}
                placeholder="Descrição ou regra pedagógica..."
                className="rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 py-2 text-xs text-[var(--color-text-primary)]"
              />
            </div>
            <Button size="sm" type="submit" variant="primary" leftIcon={<Plus className="h-3.5 w-3.5" />}>
              Adicionar ao Mapa
            </Button>
          </form>
        )}

        {/* Selected Node Inspector & Editor (Faithful to SCR-18 / SCR-97) */}
        {selectedNode && (
          <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 space-y-3.5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-action-primary)]">
                    ● INSPECTOR DE NÓ · {selectedNode.parentId ? 'Folha' : 'Ramo Primário'}
                  </span>
                  <EpistemicBadge status={selectedNode.epistemicStatus} compact />
                  {selectedNode.validatedByUser && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" />
                      Validado
                    </span>
                  )}
                </div>
                <h3 className="text-base font-bold text-[var(--color-text-primary)]">
                  {isSelectedHiddenByRecall ? 'Desafio de Recordação Activa' : selectedNode.label}
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {!selectedNode.parentId && (
                  <Button
                    size="sm"
                    variant="secondary"
                    leftIcon={<Plus className="h-3.5 w-3.5" />}
                    onClick={() => setAddingToParentId(selectedNode.id)}
                  >
                    Sub-nó
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="secondary"
                  leftIcon={<Edit3 className="h-3.5 w-3.5" />}
                  onClick={() => setEditingNode((v) => !v)}
                >
                  {editingNode ? 'Fechar edição' : 'Editar'}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  leftIcon={<Check className="h-3.5 w-3.5" />}
                  onClick={() =>
                    updateNode(selectedNode.id, { validatedByUser: !selectedNode.validatedByUser })
                  }
                >
                  {selectedNode.validatedByUser ? 'Desmarcar' : 'Validar nó'}
                </Button>
                <button
                  type="button"
                  onClick={() => deleteNode(selectedNode.id)}
                  title="Eliminar nó"
                  className="rounded-lg p-1.5 text-[var(--color-text-muted)] hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {isSelectedHiddenByRecall ? (
              <div className="rounded-xl border border-sky-300/60 bg-sky-50/70 p-4 space-y-3 dark:border-sky-800 dark:bg-sky-950/30">
                <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                  {selectedNode.recallQuestion ||
                    `Consegues recordar os pontos-chave deste conceito antes de revelar?`}
                </p>
                <p className="text-xs text-[var(--color-text-secondary)]">
                  Pensa na resposta durante 5 segundos e depois escolhe se te lembraste para
                  registar a tua taxa real de recordação.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    variant="primary"
                    leftIcon={<Check className="h-3.5 w-3.5" />}
                    onClick={() => handleRevealNode(selectedNode.id, true)}
                  >
                    Lembrei-me — Revelar
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    leftIcon={<Eye className="h-3.5 w-3.5" />}
                    onClick={() => handleRevealNode(selectedNode.id, false)}
                  >
                    Preciso rever — Revelar
                  </Button>
                </div>
              </div>
            ) : editingNode ? (
              <div className="space-y-2.5">
                <input
                  type="text"
                  value={selectedNode.label}
                  onChange={(e) => updateNode(selectedNode.id, { label: e.target.value })}
                  className="w-full rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 py-2 text-sm font-bold text-[var(--color-text-primary)]"
                />
                <textarea
                  rows={3}
                  value={selectedNode.summary}
                  onChange={(e) => updateNode(selectedNode.id, { summary: e.target.value })}
                  className="w-full rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 py-2 text-xs text-[var(--color-text-primary)]"
                />
                <div className="grid gap-2 sm:grid-cols-2">
                  <input
                    type="text"
                    value={selectedNode.recallQuestion ?? ''}
                    onChange={(e) =>
                      updateNode(selectedNode.id, { recallQuestion: e.target.value })
                    }
                    placeholder="Pergunta de recordação activa..."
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
                    <option value="direct_source">Fonte Directa</option>
                    <option value="ai_interpretation">Interpretação IA</option>
                    <option value="inference">Inferência</option>
                    <option value="unconfirmed">Não Confirmado</option>
                  </select>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                  {selectedNode.summary}
                </p>
                {selectedNode.formulaOrKeyFact && (
                  <div className="rounded-lg bg-[var(--color-bg-subtle)] px-3 py-2 font-mono text-xs text-[var(--color-text-primary)]">
                    {selectedNode.formulaOrKeyFact}
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[var(--color-border-default)]">
              <CitationChips
                citationIds={selectedNode.citationIds}
                allCitations={allCitations}
                onOpenCitation={onOpenCitation}
              />
              <Button
                size="sm"
                variant="secondary"
                onClick={() => onAskTutorAboutNode(selectedNode)}
              >
                Aprofundar com Tutor Kudu
              </Button>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
