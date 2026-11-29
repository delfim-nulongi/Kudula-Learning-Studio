import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  Compass,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/src/components/ui/Button';
import { pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
import type {
  LibraryDocument,
  StudioCitation,
  StudioSemanticGraph,
} from '@/src/types/contracts';
import { EpistemicBadge, ValidationStatusBanner } from './EpistemicBadge';

interface SemanticGraphTabProps {
  semanticGraph?: StudioSemanticGraph;
  linkedDocuments: LibraryDocument[];
  allCitations: StudioCitation[];
  isGenerating: boolean;
  isSaving: boolean;
  onGenerate: () => void;
  onSave: (updated: StudioSemanticGraph) => void;
  onOpenCitation: (citation: StudioCitation) => void;
  onOpenAddSources: () => void;
}

const CLUSTER_COLORS = ['#006591', '#D97706', '#059669', '#7C3AED', '#E11D48'];

/**
 * SCR-114 — Grafo de Proximidade Semântica
 * Interactive 2D semantic cluster visualization computed from real Gemini embeddings
 * (gemini-embedding-2) with automatic TF-IDF cosine fallback, labeled threshold slider,
 * verbatim node inspector with editable note, and cross-source proximity/divergence matrix.
 */
export function SemanticGraphTab({
  semanticGraph,
  linkedDocuments,
  allCitations,
  isGenerating,
  isSaving,
  onGenerate,
  onSave,
  onOpenCitation,
  onOpenAddSources,
}: SemanticGraphTabProps) {
  const { locale } = useApp();
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  const alignmentMeta = useMemo(
    () => ({
      synergy: {
        label: L({
          pt: 'Sinergia Estrutural',
          en: 'Structural Synergy',
          fr: 'Synergie structurelle',
        }),
        cls: 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800',
      },
      tension: {
        label: L({
          pt: 'Tensão Dialéctica',
          ptPT: 'Tensão Dialética',
          en: 'Dialectical Tension',
          fr: 'Tension dialectique',
        }),
        cls: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
      },
      divergence: {
        label: L({
          pt: 'Divergência Crítica',
          en: 'Critical Divergence',
          fr: 'Divergence critique',
        }),
        cls: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800',
      },
    }),
    [locale],
  );

  const [draft, setDraft] = useState<StudioSemanticGraph | null>(semanticGraph ?? null);
  const [dirty, setDirty] = useState(false);
  const [threshold, setThreshold] = useState(0.45);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);

  useEffect(() => {
    setDraft(semanticGraph ?? null);
    setDirty(false);
    setSelectedNodeId(semanticGraph?.nodes[0]?.id ?? null);
    if (semanticGraph && semanticGraph.edges.length > 0) {
      const median =
        semanticGraph.edges[Math.floor(semanticGraph.edges.length / 2)]?.cosineSimilarity ?? 0.5;
      setThreshold(Number(Math.max(0.2, Math.min(0.85, median - 0.08)).toFixed(2)));
    }
  }, [semanticGraph]);

  const filteredNodes = useMemo(() => {
    if (!draft) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return draft.nodes;
    return draft.nodes.filter(
      (n) =>
        n.label.toLowerCase().includes(q) ||
        n.excerpt.toLowerCase().includes(q) ||
        n.documentTitle.toLowerCase().includes(q),
    );
  }, [draft, searchQuery]);

  const visibleNodeIds = useMemo(() => new Set(filteredNodes.map((n) => n.id)), [filteredNodes]);

  const visibleEdges = useMemo(() => {
    if (!draft) return [];
    return draft.edges.filter(
      (e) =>
        e.cosineSimilarity >= threshold &&
        visibleNodeIds.has(e.sourceId) &&
        visibleNodeIds.has(e.targetId),
    );
  }, [draft, threshold, visibleNodeIds]);

  const selectedNode = useMemo(
    () => (draft?.nodes ?? []).find((n) => n.id === selectedNodeId) ?? draft?.nodes[0] ?? null,
    [draft, selectedNodeId],
  );

  if (linkedDocuments.length === 0) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="max-w-md rounded-2xl border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] p-6 text-center">
          <Compass className="mx-auto h-8 w-8 text-[var(--color-action-primary)]" />
          <h3 className="mt-3 text-base font-bold text-[var(--color-text-primary)]">
            {L({
              pt: 'Vincule fontes para calcular Proximidade Semântica',
              en: 'Link sources to compute Semantic Proximity',
              fr: 'Liez des sources pour calculer la proximité sémantique',
            })}
          </h3>
          <p className="mt-1.5 text-xs text-[var(--color-text-secondary)]">
            {L({
              pt: 'A projecção vectorial analisa os trechos dos seus documentos ligados e calcula a similaridade de cosseno real entre conceitos.',
              ptPT: 'A projeção vetorial analisa os trechos dos seus documentos ligados e calcula a similaridade de cosseno real entre conceitos.',
              en: 'Vector projection analyzes excerpts from your linked documents and calculates real cosine similarity between concepts.',
              fr: 'La projection vectorielle analyse les extraits de vos documents liés et calcule la similarité cosinus réelle entre les concepts.',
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
              pt: 'SCR-114 · Espaço Vectorial & Proximidade Semântica',
              ptPT: 'SCR-114 · Espaço Vetorial & Proximidade Semântica',
              en: 'SCR-114 · Vector Space & Semantic Proximity',
              fr: 'SCR-114 · Espace vectoriel & Proximité sémantique',
            })}
          </span>
          <h2 className="text-xl font-bold text-[var(--color-text-primary)]">
            {L({
              pt: 'Grafo de Proximidade Semântica (Cosseno)',
              en: 'Semantic Proximity Graph (Cosine)',
              fr: 'Graphe de proximité sémantique (Cosinus)',
            })}
          </h2>
          <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
            {L({
              pt: (
                <>
                  Calcula embeddings reais via <strong>gemini-embedding-2</strong> (com fallback
                  lexical automático caso indisponível) sobre os trechos das{' '}
                  <strong>{linkedDocuments.length} fonte(s)</strong>, projectando agrupamentos
                  temáticos e divergências com distância de cosseno real.
                </>
              ),
              en: (
                <>
                  Computes real embeddings via <strong>gemini-embedding-2</strong> (with automatic
                  lexical fallback if unavailable) across excerpts from your{' '}
                  <strong>{linkedDocuments.length} source(s)</strong>, projecting thematic clusters
                  and divergences using real cosine distance.
                </>
              ),
              fr: (
                <>
                  Calcule de véritables embeddings via <strong>gemini-embedding-2</strong> (avec
                  repli lexical automatique en cas d’indisponibilité) sur les extraits de vos{' '}
                  <strong>{linkedDocuments.length} source(s)</strong>, en projetant les groupes
                  thématiques et divergences par distance cosinus réelle.
                </>
              ),
            })}
          </p>
          <Button
            variant="primary"
            loading={isGenerating}
            leftIcon={<Sparkles className="h-4 w-4" />}
            onClick={onGenerate}
          >
            {isGenerating
              ? L({
                  pt: 'A calcular embeddings e cosseno...',
                  en: 'Computing embeddings and cosine similarity...',
                  fr: 'Calcul des embeddings et de la similarité cosinus...',
                })
              : L({
                  pt: 'Calcular Grafo Semântico',
                  en: 'Compute Semantic Graph',
                  fr: 'Calculer le graphe sémantique',
                })}
          </Button>
        </div>
      </div>
    );
  }

  const uniqueDocClusters = Array.from(
    new Map(draft.nodes.map((n) => [n.documentId, { title: n.documentTitle, idx: n.clusterIndex }]))
      .values(),
  );

  const openNodeSource = (nodeId: string) => {
    const node = draft.nodes.find((n) => n.id === nodeId);
    if (!node) return;
    const matched = allCitations.find((c) => c.chunkId === node.chunkId);
    if (matched) {
      onOpenCitation(matched);
      return;
    }
    onOpenCitation({
      id: `cit_sem_${node.id}`,
      documentId: node.documentId,
      documentTitle: node.documentTitle,
      chunkId: node.chunkId,
      chunkIndex: 1,
      pageNumber: node.pageNumber,
      sectionHeading: node.sectionHeading,
      excerpt: node.excerpt,
      relevanceScore: 0.9,
      createdAt: draft.generatedAt,
    });
  };

  const handleSave = (validate = false) => {
    onSave({
      ...draft,
      validationStatus: validate ? 'user_validated' : 'user_edited',
    });
    setDirty(false);
  };

  return (
    <div className="h-full overflow-y-auto px-4 py-4 sm:px-6">
      <div className="mx-auto max-w-5xl space-y-4">
        <ValidationStatusBanner
          status={draft.validationStatus}
          dirty={dirty}
          saving={isSaving}
          artifactLabel={L({
            pt: 'Grafo de Proximidade Semântica',
            en: 'Semantic Proximity Graph',
            fr: 'Graphe de proximité sémantique',
          })}
          onSave={() => handleSave(false)}
          onMarkValidated={() => handleSave(true)}
        />

        {/* Controls Header (Faithful to SCR-114) */}
        <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-[var(--color-bg-subtle)] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-action-primary)]">
                  {L({
                    pt: 'ESPAÇO VECTORIAL 2D',
                    ptPT: 'ESPAÇO VETORIAL 2D',
                    en: '2D VECTOR SPACE',
                    fr: 'ESPACE VECTORIEL 2D',
                  })}
                </span>
                <span className="font-mono text-[11px] text-[var(--color-text-muted)]">
                  {L({ pt: 'Motor:', en: 'Engine:', fr: 'Moteur :' })}{' '}
                  {draft.engine === 'gemini-embedding-2'
                    ? 'Gemini Embedding 2'
                    : L({
                        pt: 'Fallback Lexical TF-IDF',
                        en: 'TF-IDF Lexical Fallback',
                        fr: 'Repli lexical TF-IDF',
                      })}{' '}
                  ({draft.dimensions} dims)
                </span>
              </div>
              <h2 className="mt-1.5 text-lg font-bold text-[var(--color-text-primary)]">
                {L({
                  pt: 'Grafo de Proximidade Semântica (Similaridade de Cosseno)',
                  en: 'Semantic Proximity Graph (Cosine Similarity)',
                  fr: 'Graphe de proximité sémantique (Similarité cosinus)',
                })}
              </h2>
            </div>

            <Button
              size="sm"
              variant="secondary"
              loading={isGenerating}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              onClick={onGenerate}
            >
              {L({
                pt: 'Recalcular Embeddings',
                en: 'Recalculate Embeddings',
                fr: 'Recalculer les embeddings',
              })}
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-[var(--color-border-default)]">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--color-text-muted)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={L({
                  pt: 'Procurar conceito, secção ou passagem...',
                  en: 'Search concept, section, or passage...',
                  fr: 'Rechercher un concept, une section ou un passage...',
                })}
                className="w-full rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] py-1.5 pl-8 pr-3 text-xs text-[var(--color-text-primary)]"
              />
            </div>

            <div className="flex items-center gap-2.5 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3 py-1.5">
              <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
              <label
                htmlFor="cosine-threshold-slider"
                className="font-mono text-[11px] font-semibold text-[var(--color-text-primary)] whitespace-nowrap"
              >
                {L({
                  pt: `Limiar Cos Sim: ${threshold.toFixed(2)}`,
                  en: `Cosine Threshold: ${threshold.toFixed(2)}`,
                  fr: `Seuil cosinus : ${threshold.toFixed(2)}`,
                })}
              </label>
              <input
                id="cosine-threshold-slider"
                type="range"
                min={0.15}
                max={0.95}
                step={0.05}
                value={threshold}
                onChange={(e) => setThreshold(Number(e.target.value))}
                className="w-28 accent-[var(--color-action-primary)] cursor-pointer"
              />
            </div>

            <span className="font-mono text-[11px] tabular-nums text-[var(--color-text-muted)]">
              {L({
                pt: `${filteredNodes.length} nós · ${visibleEdges.length} arestas ≥ ${threshold.toFixed(2)}`,
                en: `${filteredNodes.length} nodes · ${visibleEdges.length} edges ≥ ${threshold.toFixed(2)}`,
                fr: `${filteredNodes.length} nœuds · ${visibleEdges.length} arêtes ≥ ${threshold.toFixed(2)}`,
              })}
            </span>
          </div>

          {/* Cluster Legend */}
          <div className="flex flex-wrap items-center gap-3 text-xs">
            {uniqueDocClusters.map((cl) => (
              <span
                key={`${cl.title}_${cl.idx}`}
                className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--color-text-secondary)]"
              >
                <span
                  className="h-2.5 w-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: CLUSTER_COLORS[cl.idx % CLUSTER_COLORS.length] }}
                />
                <span className="max-w-[180px] truncate">{cl.title}</span>
              </span>
            ))}
          </div>
        </section>

        {/* 2D Projection Canvas + Node Inspector */}
        <div className="grid gap-4 lg:grid-cols-3">
          <div className="lg:col-span-2 rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-3">
            <svg
              viewBox="0 0 600 380"
              className="h-[340px] w-full rounded-xl bg-[var(--color-bg-canvas)] border border-[var(--color-border-default)]"
              role="img"
              aria-label={L({
                pt: 'Projecção 2D de proximidade semântica',
                ptPT: 'Projeção 2D de proximidade semântica',
                en: '2D semantic proximity projection',
                fr: 'Projection 2D de proximité sémantique',
              })}
            >
              {/* Subtle Coordinate Grid */}
              {[1, 2, 3, 4].map((g) => (
                <g key={g}>
                  <line
                    x1={g * 120}
                    y1={0}
                    x2={g * 120}
                    y2={380}
                    stroke="currentColor"
                    className="text-slate-200 dark:text-slate-800"
                    strokeDasharray="3 4"
                  />
                  <line
                    x1={0}
                    y1={g * 76}
                    x2={600}
                    y2={g * 76}
                    stroke="currentColor"
                    className="text-slate-200 dark:text-slate-800"
                    strokeDasharray="3 4"
                  />
                </g>
              ))}

              {/* Cosine Similarity Edges */}
              {visibleEdges.map((edge) => {
                const src = draft.nodes.find((n) => n.id === edge.sourceId);
                const tgt = draft.nodes.find((n) => n.id === edge.targetId);
                if (!src || !tgt) return null;
                const x1 = (src.x / 100) * 600;
                const y1 = (src.y / 100) * 380;
                const x2 = (tgt.x / 100) * 600;
                const y2 = (tgt.y / 100) * 380;
                const highlighted =
                  selectedNode?.id === src.id || selectedNode?.id === tgt.id;
                return (
                  <g key={edge.id}>
                    <line
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke={
                        edge.alignment === 'divergence'
                          ? '#E11D48'
                          : highlighted
                            ? '#006591'
                            : '#94A3B8'
                      }
                      strokeOpacity={highlighted ? 0.85 : 0.4}
                      strokeWidth={highlighted ? 2 : 1.2}
                    />
                    {highlighted && (
                      <text
                        x={(x1 + x2) / 2}
                        y={(y1 + y2) / 2 - 4}
                        textAnchor="middle"
                        fontSize="9"
                        fontFamily="monospace"
                        fill="#006591"
                        fontWeight="700"
                      >
                        {edge.cosineSimilarity.toFixed(2)}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* Nodes */}
              {filteredNodes.map((node) => {
                const cx = (node.x / 100) * 600;
                const cy = (node.y / 100) * 380;
                const isSelected = selectedNode?.id === node.id;
                const fill = CLUSTER_COLORS[node.clusterIndex % CLUSTER_COLORS.length];
                return (
                  <g
                    key={node.id}
                    onClick={() => setSelectedNodeId(node.id)}
                    className="cursor-pointer"
                  >
                    {isSelected && (
                      <circle cx={cx} cy={cy} r={17} fill={fill} fillOpacity={0.18} />
                    )}
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isSelected ? 10 : 7.5}
                      fill={fill}
                      stroke="#FFFFFF"
                      strokeWidth={2}
                    />
                    <text
                      x={cx}
                      y={cy + 20}
                      textAnchor="middle"
                      fontSize="9.5"
                      fontWeight={isSelected ? '700' : '500'}
                      className="fill-[var(--color-text-primary)]"
                    >
                      {node.label.length > 22 ? `${node.label.slice(0, 20)}…` : node.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Verbatim Node Inspector */}
          {selectedNode && (
            <aside className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4 flex flex-col justify-between space-y-3">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-action-primary)]">
                    {L({
                      pt: `● NÓ ACTIVO · PÁG. ${selectedNode.pageNumber}`,
                      ptPT: `● NÓ ATIVO · PÁG. ${selectedNode.pageNumber}`,
                      en: `● ACTIVE NODE · P. ${selectedNode.pageNumber}`,
                      fr: `● NŒUD ACTIF · P. ${selectedNode.pageNumber}`,
                    })}
                  </span>
                  <EpistemicBadge status={selectedNode.epistemicStatus} compact />
                </div>
                <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
                  {selectedNode.label}
                </h3>
                <p className="text-[11px] font-medium text-[var(--color-text-muted)]">
                  {selectedNode.documentTitle}
                </p>

                <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-3">
                  <p className="font-mono text-[10px] font-semibold uppercase text-[var(--color-text-muted)]">
                    {L({
                      pt: 'Passagem literal recuperada',
                      en: 'Retrieved verbatim passage',
                      fr: 'Passage littéral extrait',
                    })}
                  </p>
                  <p className="mt-1.5 text-xs italic leading-relaxed text-[var(--color-text-primary)]">
                    «{selectedNode.excerpt}»
                  </p>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[var(--color-text-primary)]">
                    {L({
                      pt: 'Nota analítica do utilizador',
                      en: 'User analytical note',
                      fr: 'Note analytique de l’utilisateur',
                    })}
                  </label>
                  <textarea
                    rows={2}
                    value={selectedNode.userNote ?? ''}
                    onChange={(e) => {
                      setDraft({
                        ...draft,
                        validationStatus: 'user_edited',
                        nodes: draft.nodes.map((n) =>
                          n.id === selectedNode.id ? { ...n, userNote: e.target.value } : n,
                        ),
                      });
                      setDirty(true);
                    }}
                    placeholder={L({
                      pt: 'Anote a interpretação ou relação deste trecho...',
                      en: 'Note your interpretation or relationship for this excerpt...',
                      fr: 'Notez votre interprétation ou la relation de cet extrait...',
                    })}
                    className="mt-1 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] p-2 text-xs text-[var(--color-text-primary)]"
                  />
                </div>
              </div>

              <Button
                size="sm"
                variant="secondary"
                className="w-full"
                leftIcon={<BookOpen className="h-3.5 w-3.5" />}
                onClick={() => openNodeSource(selectedNode.id)}
              >
                {L({
                  pt: 'Abrir passagem na Leitura Activa',
                  ptPT: 'Abrir passagem na Leitura Ativa',
                  en: 'Open passage in Active Reading',
                  fr: 'Ouvrir le passage en Lecture active',
                })}
              </Button>
            </aside>
          )}
        </div>

        {/* Cross-Source Proximity & Divergence Table (Faithful to SCR-114) */}
        <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border-default)] px-4 py-3">
            <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
              {L({
                pt: 'Matriz de Divergência Epistémica e Proximidade Cruzada',
                en: 'Epistemic Divergence & Cross-Source Proximity Matrix',
                fr: 'Matrice de divergence épistémique et proximité croisée',
              })}
            </h3>
            <span className="font-mono text-[11px] tabular-nums text-[var(--color-text-muted)]">
              {L({
                pt: `${visibleEdges.length} ligação(ões) acima do limiar ${threshold.toFixed(2)}`,
                en: `${visibleEdges.length} link(s) above threshold ${threshold.toFixed(2)}`,
                fr: `${visibleEdges.length} lien(s) au-dessus du seuil ${threshold.toFixed(2)}`,
              })}
            </span>
          </div>

          {visibleEdges.length === 0 ? (
            <p className="p-5 text-center text-xs text-[var(--color-text-secondary)]">
              {L({
                pt: `Nenhuma ligação atinge o limiar actual (${threshold.toFixed(2)}). Reduza o selector de Limiar Cos Sim acima para explorar mais pares.`,
                ptPT: `Nenhuma ligação atinge o limiar atual (${threshold.toFixed(2)}). Reduza o seletor de Limiar Cos Sim acima para explorar mais pares.`,
                en: `No links meet the current threshold (${threshold.toFixed(2)}). Lower the Cosine Threshold slider above to explore more pairs.`,
                fr: `Aucun lien n’atteint le seuil actuel (${threshold.toFixed(2)}). Abaissez le curseur de seuil cosinus ci-dessus pour explorer plus de paires.`,
              })}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] font-mono text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
                    <th className="px-4 py-2.5">
                      {L({ pt: 'Vector Origem', ptPT: 'Vetor Origem', en: 'Source Vector', fr: 'Vecteur source' })}
                    </th>
                    <th className="px-4 py-2.5">
                      {L({ pt: 'Vector Alvo', ptPT: 'Vetor Alvo', en: 'Target Vector', fr: 'Vecteur cible' })}
                    </th>
                    <th className="px-4 py-2.5 text-right">
                      {L({ pt: 'Cosseno', en: 'Cosine', fr: 'Cosinus' })}
                    </th>
                    <th className="px-4 py-2.5">
                      {L({ pt: 'Alinhamento', en: 'Alignment', fr: 'Alignement' })}
                    </th>
                    <th className="px-4 py-2.5">
                      {L({ pt: 'Síntese', en: 'Synthesis', fr: 'Synthèse' })}
                    </th>
                    <th className="px-4 py-2.5 text-right">
                      {L({ pt: 'Validar', en: 'Validate', fr: 'Valider' })}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--color-border-default)]">
                  {visibleEdges.slice(0, 12).map((edge) => {
                    const src = draft.nodes.find((n) => n.id === edge.sourceId);
                    const tgt = draft.nodes.find((n) => n.id === edge.targetId);
                    if (!src || !tgt) return null;
                    const aMeta = alignmentMeta[edge.alignment];
                    return (
                      <tr key={edge.id} className="align-top hover:bg-[var(--color-bg-subtle)]/40">
                        <td className="px-4 py-3 font-semibold text-[var(--color-text-primary)]">
                          <button
                            type="button"
                            onClick={() => setSelectedNodeId(src.id)}
                            className="text-left hover:text-[var(--color-action-primary)] cursor-pointer"
                          >
                            {src.label}
                          </button>
                          <p className="font-mono text-[10px] text-[var(--color-text-muted)]">
                            p. {src.pageNumber}
                          </p>
                        </td>
                        <td className="px-4 py-3 font-semibold text-[var(--color-text-primary)]">
                          <button
                            type="button"
                            onClick={() => setSelectedNodeId(tgt.id)}
                            className="text-left hover:text-[var(--color-action-primary)] cursor-pointer"
                          >
                            {tgt.label}
                          </button>
                          <p className="font-mono text-[10px] text-[var(--color-text-muted)]">
                            p. {tgt.pageNumber}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-right font-mono font-bold tabular-nums text-[var(--color-action-primary)]">
                          {edge.cosineSimilarity.toFixed(3)}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-block rounded-md border px-2 py-0.5 text-[10px] font-semibold ${aMeta.cls}`}
                          >
                            {aMeta.label}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-[var(--color-text-secondary)]">
                          {edge.synthesis}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setDraft({
                                ...draft,
                                validationStatus: 'user_edited',
                                edges: draft.edges.map((e) =>
                                  e.id === edge.id
                                    ? { ...e, validatedByUser: !e.validatedByUser }
                                    : e,
                                ),
                              });
                              setDirty(true);
                            }}
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-semibold cursor-pointer ${
                              edge.validatedByUser
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                            }`}
                          >
                            <Check className="h-3 w-3" />
                            <span>
                              {edge.validatedByUser
                                ? L({ pt: 'Validado', en: 'Validated', fr: 'Validé' })
                                : L({ pt: 'Validar', en: 'Validate', fr: 'Valider' })}
                            </span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
