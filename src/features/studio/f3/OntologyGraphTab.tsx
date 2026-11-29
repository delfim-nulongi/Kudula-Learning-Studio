import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  GitBranch,
  Network,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Button } from '@/src/components/ui/Button';
import { pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
import type {
  LibraryDocument,
  OntologyRelationType,
  OntologyTriple,
  StudioCitation,
  StudioOntologyGraph,
} from '@/src/types/contracts';
import { CitationChips, EpistemicBadge, ValidationStatusBanner } from './EpistemicBadge';

interface OntologyGraphTabProps {
  ontologyGraph?: StudioOntologyGraph;
  linkedDocuments: LibraryDocument[];
  allCitations: StudioCitation[];
  isGenerating: boolean;
  isSaving: boolean;
  onGenerate: () => void;
  onSave: (updated: StudioOntologyGraph) => void;
  onOpenCitation: (citation: StudioCitation) => void;
  onAskTutorAboutTriple: (prompt: string) => void;
  onOpenAddSources: () => void;
}

function checkIsAcyclic(nodeIds: string[], triples: OntologyTriple[]): boolean {
  const adj = new Map<string, string[]>();
  for (const id of nodeIds) adj.set(id, []);
  for (const t of triples) {
    adj.get(t.subjectId)?.push(t.objectId);
  }
  const state = new Map<string, number>(); // 0=unvisited, 1=visiting, 2=done
  const dfs = (u: string): boolean => {
    state.set(u, 1);
    for (const v of adj.get(u) ?? []) {
      const s = state.get(v) ?? 0;
      if (s === 1) return false;
      if (s === 0 && !dfs(v)) return false;
    }
    state.set(u, 2);
    return true;
  };
  for (const id of nodeIds) {
    if ((state.get(id) ?? 0) === 0 && !dfs(id)) return false;
  }
  return true;
}

/**
 * SCR-156 — Grafo Conceptual e Ontologia de Aprendizagem
 * Directed semantic graph (DAG) with relation filters, depth selector (N1-N3),
 * manual triple creation, Selected Triple grounding card, user validation,
 * and real computed DAG structural metrics.
 */
export function OntologyGraphTab({
  ontologyGraph,
  linkedDocuments,
  allCitations,
  isGenerating,
  isSaving,
  onGenerate,
  onSave,
  onOpenCitation,
  onAskTutorAboutTriple,
  onOpenAddSources,
}: OntologyGraphTabProps) {
  const { locale } = useApp();
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  const relationMeta = useMemo<
    Record<OntologyRelationType, { label: string; color: string; badgeCls: string }>
  >(
    () => ({
      cause_effect: {
        label: L({ pt: 'Causa / Efeito', en: 'Cause / Effect', fr: 'Cause / Effet' }),
        color: '#006591',
        badgeCls:
          'border-sky-300 bg-sky-50 text-sky-800 dark:border-sky-700 dark:bg-sky-950/40 dark:text-sky-300',
      },
      mediation: {
        label: L({ pt: 'Mediação', en: 'Mediation', fr: 'Médiation' }),
        color: '#059669',
        badgeCls:
          'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300',
      },
      epistemic_contradiction: {
        label: L({
          pt: 'Contradição Epistémica',
          en: 'Epistemic Contradiction',
          fr: 'Contradiction épistémique',
        }),
        color: '#DC2626',
        badgeCls:
          'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-700 dark:bg-rose-950/40 dark:text-rose-300',
      },
      scaffolding: {
        label: L({ pt: 'Scaffolding', en: 'Scaffolding', fr: 'Étayage (Scaffolding)' }),
        color: '#7C3AED',
        badgeCls:
          'border-violet-300 bg-violet-50 text-violet-800 dark:border-violet-700 dark:bg-violet-950/40 dark:text-violet-300',
      },
    }),
    [locale],
  );

  const [draft, setDraft] = useState<StudioOntologyGraph | null>(ontologyGraph ?? null);
  const [dirty, setDirty] = useState(false);
  const [relationFilter, setRelationFilter] = useState<'all' | OntologyRelationType>('all');
  const [maxDepth, setMaxDepth] = useState<1 | 2 | 3>(3);
  const [selectedTripleId, setSelectedTripleId] = useState<string | null>(null);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newSubjectId, setNewSubjectId] = useState('');
  const [newObjectId, setNewObjectId] = useState('');
  const [newRelType, setNewRelType] = useState<OntologyRelationType>('mediation');
  const [newRelLabel, setNewRelLabel] = useState('');
  const [newJustification, setNewJustification] = useState('');

  useEffect(() => {
    setDraft(ontologyGraph ?? null);
    setDirty(false);
    setSelectedTripleId(ontologyGraph?.triples[0]?.id ?? null);
    if (ontologyGraph && ontologyGraph.nodes.length >= 2) {
      setNewSubjectId(ontologyGraph.nodes[0].id);
      setNewObjectId(ontologyGraph.nodes[1].id);
    }
  }, [ontologyGraph]);

  const visibleNodes = useMemo(
    () => (draft?.nodes ?? []).filter((n) => n.depth <= maxDepth),
    [draft, maxDepth],
  );
  const visibleNodeIdSet = useMemo(() => new Set(visibleNodes.map((n) => n.id)), [visibleNodes]);

  const visibleTriples = useMemo(() => {
    if (!draft) return [];
    return draft.triples.filter((t) => {
      if (relationFilter !== 'all' && t.relationType !== relationFilter) return false;
      return visibleNodeIdSet.has(t.subjectId) && visibleNodeIdSet.has(t.objectId);
    });
  }, [draft, relationFilter, visibleNodeIdSet]);

  const selectedTriple = useMemo(
    () =>
      visibleTriples.find((t) => t.id === selectedTripleId) ??
      visibleTriples[0] ??
      draft?.triples[0] ??
      null,
    [visibleTriples, selectedTripleId, draft],
  );

  if (linkedDocuments.length === 0) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="max-w-md rounded-2xl border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] p-6 text-center">
          <Network className="mx-auto h-8 w-8 text-[var(--color-action-primary)]" />
          <h3 className="mt-3 text-base font-bold text-[var(--color-text-primary)]">
            {L({
              pt: 'Vincule fontes para gerar a Ontologia de Aprendizagem',
              en: 'Link sources to generate the Learning Ontology',
              fr: 'Liez des sources pour générer l’Ontologie d’apprentissage',
            })}
          </h3>
          <p className="mt-1.5 text-xs text-[var(--color-text-secondary)]">
            {L({
              pt: 'Adicione documentos da Smart Library para extrair conceitos dirigidos, causas, mediações e contradições epistémicas editáveis.',
              en: 'Add Smart Library documents to extract editable directed concepts, causes, mediations, and epistemic contradictions.',
              fr: 'Ajoutez des documents de la Smart Library pour extraire des concepts dirigés, causes, médiations et contradictions épistémiques modifiables.',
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
              pt: 'SCR-156 · Grafo Conceptual Dirigido (DAG)',
              en: 'SCR-156 · Directed Conceptual Graph (DAG)',
              fr: 'SCR-156 · Graphe conceptuel dirigé (DAG)',
            })}
          </span>
          <h2 className="text-xl font-bold text-[var(--color-text-primary)]">
            {L({
              pt: 'Grafo Conceptual & Ontologia de Aprendizagem',
              en: 'Conceptual Graph & Learning Ontology',
              fr: 'Graphe conceptuel & Ontologie d’apprentissage',
            })}
          </h2>
          <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
            {L({
              pt: 'Constrói triplas semânticas dirigidas (Sujeito → Relação → Objecto) com distinção entre Causa/Efeito, Mediação, Contradição Epistémica e Scaffolding. Pode adicionar relações manuais, corrigir justificações e validar cada tripla.',
              ptPT: 'Constrói triplas semânticas dirigidas (Sujeito → Relação → Objeto) com distinção entre Causa/Efeito, Mediação, Contradição Epistémica e Scaffolding. Pode adicionar relações manuais, corrigir justificações e validar cada tripla.',
              en: 'Builds directed semantic triples (Subject → Relation → Object) distinguishing Cause/Effect, Mediation, Epistemic Contradiction, and Scaffolding. You can add manual relations, refine justifications, and validate each triple.',
              fr: 'Construit des triplets sémantiques dirigés (Sujet → Relation → Objet) distinguant Cause/Effet, Médiation, Contradiction épistémique et Étayage. Vous pouvez ajouter des relations manuelles, corriger les justifications et valider chaque triplet.',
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
                  pt: 'A estruturar ontologia conceptual...',
                  en: 'Structuring conceptual ontology...',
                  fr: 'Structuration de l’ontologie conceptuelle...',
                })
              : L({
                  pt: 'Gerar Grafo Conceptual',
                  en: 'Generate Conceptual Graph',
                  fr: 'Générer le graphe conceptuel',
                })}
          </Button>
        </div>
      </div>
    );
  }

  const nodeById = new Map(draft.nodes.map((n) => [n.id, n]));
  const isAcyclic = checkIsAcyclic(
    draft.nodes.map((n) => n.id),
    draft.triples,
  );
  const validatedTriplesCount = draft.triples.filter((t) => t.validatedByUser).length;
  const contradictionsCount = draft.triples.filter(
    (t) => t.relationType === 'epistemic_contradiction',
  ).length;

  const handleAddManualTriple = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubjectId || !newObjectId || newSubjectId === newObjectId || !newRelLabel.trim()) {
      return;
    }
    const triple: OntologyTriple = {
      id: `trp_usr_${Date.now().toString(36)}`,
      subjectId: newSubjectId,
      objectId: newObjectId,
      relationType: newRelType,
      relationLabel: newRelLabel.trim().slice(0, 48),
      justification:
        newJustification.trim() ||
        L({
          pt: 'Relação conceptual registada manualmente pelo utilizador.',
          en: 'Conceptual relation manually recorded by the user.',
          fr: 'Relation conceptuelle enregistrée manuellement par l’utilisateur.',
        }),
      epistemicStatus: 'inference',
      citationIds: [],
      validatedByUser: true,
      createdBy: 'user',
    };
    setDraft({
      ...draft,
      validationStatus: 'user_edited',
      triples: [...draft.triples, triple],
    });
    setSelectedTripleId(triple.id);
    setNewRelLabel('');
    setNewJustification('');
    setShowAddForm(false);
    setDirty(true);
  };

  const toggleTripleValidation = (tripleId: string) => {
    setDraft({
      ...draft,
      validationStatus: 'user_edited',
      triples: draft.triples.map((t) =>
        t.id === tripleId ? { ...t, validatedByUser: !t.validatedByUser } : t,
      ),
    });
    setDirty(true);
  };

  const deleteTriple = (tripleId: string) => {
    const remaining = draft.triples.filter((t) => t.id !== tripleId);
    setDraft({
      ...draft,
      validationStatus: 'user_edited',
      triples: remaining,
    });
    if (selectedTripleId === tripleId) {
      setSelectedTripleId(remaining[0]?.id ?? null);
    }
    setDirty(true);
  };

  const handleSave = (validateAll = false) => {
    onSave({
      ...draft,
      validationStatus: validateAll ? 'user_validated' : 'user_edited',
      triples: validateAll
        ? draft.triples.map((t) => ({ ...t, validatedByUser: true }))
        : draft.triples,
    });
    setDirty(false);
  };

  const subjNode = selectedTriple ? nodeById.get(selectedTriple.subjectId) : null;
  const objNode = selectedTriple ? nodeById.get(selectedTriple.objectId) : null;

  return (
    <div className="h-full overflow-y-auto px-4 py-4 sm:px-6">
      <div className="mx-auto max-w-5xl space-y-4">
        <ValidationStatusBanner
          status={draft.validationStatus}
          dirty={dirty}
          saving={isSaving}
          artifactLabel={L({
            pt: 'Grafo Ontológico',
            en: 'Ontology Graph',
            fr: 'Graphe ontologique',
          })}
          onSave={() => handleSave(false)}
          onMarkValidated={() => handleSave(true)}
        />

        {/* Header & Relation Filter Controls (Faithful to SCR-156) */}
        <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-[var(--color-bg-subtle)] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-action-primary)]">
                  {L({
                    pt: 'GRAFO SEMÂNTICO DIRIGIDO · ONTOLOGIA',
                    en: 'DIRECTED SEMANTIC GRAPH · ONTOLOGY',
                    fr: 'GRAPHE SÉMANTIQUE DIRIGÉ · ONTOLOGIE',
                  })}
                </span>
                <span className="font-mono text-[11px] tabular-nums text-[var(--color-text-muted)]">
                  {L({
                    pt: `${draft.nodes.length} conceitos · ${draft.triples.length} triplas · ${isAcyclic ? 'DAG Acíclico' : 'Ciclo detectado'}`,
                    en: `${draft.nodes.length} concepts · ${draft.triples.length} triples · ${isAcyclic ? 'Acyclic DAG' : 'Cycle detected'}`,
                    fr: `${draft.nodes.length} concepts · ${draft.triples.length} triplets · ${isAcyclic ? 'DAG acyclique' : 'Cycle détecté'}`,
                  })}
                </span>
              </div>
              <h2 className="mt-1.5 text-lg font-bold text-[var(--color-text-primary)]">
                {draft.title}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="primary"
                leftIcon={<Plus className="h-3.5 w-3.5" />}
                onClick={() => setShowAddForm((v) => !v)}
              >
                {L({
                  pt: 'Adicionar Relação Manual',
                  en: 'Add Manual Relation',
                  fr: 'Ajouter une relation manuelle',
                })}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                loading={isGenerating}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                onClick={onGenerate}
              >
                {L({ pt: 'Regenerar', en: 'Regenerate', fr: 'Régénérer' })}
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border-default)] pt-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setRelationFilter('all')}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                  relationFilter === 'all'
                    ? 'bg-[var(--color-bg-navy)] text-white'
                    : 'bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)]'
                }`}
              >
                {L({
                  pt: `Todas (${draft.triples.length})`,
                  en: `All (${draft.triples.length})`,
                  fr: `Toutes (${draft.triples.length})`,
                })}
              </button>
              {(Object.keys(relationMeta) as OntologyRelationType[]).map((rel) => (
                <button
                  key={rel}
                  type="button"
                  onClick={() => setRelationFilter(rel)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold cursor-pointer whitespace-nowrap ${
                    relationFilter === rel
                      ? 'bg-[var(--color-action-primary)] text-white'
                      : 'bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                  }`}
                >
                  {relationMeta[rel].label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 font-mono text-[11px]">
              <span className="text-[var(--color-text-muted)]">
                {L({ pt: 'PROFUNDIDADE:', en: 'DEPTH:', fr: 'PROFONDEUR :' })}
              </span>
              {([1, 2, 3] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setMaxDepth(d)}
                  className={`rounded-md px-2 py-0.5 font-bold cursor-pointer ${
                    maxDepth === d
                      ? 'bg-[var(--color-bg-navy)] text-white'
                      : 'bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)]'
                  }`}
                >
                  {L({ pt: `N${d}`, en: `L${d}`, fr: `N${d}` })}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Manual Relation Creator */}
        {showAddForm && (
          <form
            onSubmit={handleAddManualTriple}
            className="rounded-2xl border border-[var(--color-action-primary)]/40 bg-[var(--color-bg-surface)] p-4 space-y-3"
          >
            <p className="text-xs font-bold text-[var(--color-text-primary)]">
              {L({
                pt: 'Nova Tripla Semântica Manual (Sujeito → Relação → Objecto)',
                ptPT: 'Nova Tripla Semântica Manual (Sujeito → Relação → Objeto)',
                en: 'New Manual Semantic Triple (Subject → Relation → Object)',
                fr: 'Nouveau triplet sémantique manuel (Sujet → Relation → Objet)',
              })}
            </p>
            <div className="grid gap-2.5 sm:grid-cols-4">
              <select
                value={newSubjectId}
                onChange={(e) => setNewSubjectId(e.target.value)}
                className="rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-2.5 py-2 text-xs text-[var(--color-text-primary)]"
              >
                {draft.nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.label}
                  </option>
                ))}
              </select>
              <select
                value={newRelType}
                onChange={(e) => setNewRelType(e.target.value as OntologyRelationType)}
                className="rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-2.5 py-2 text-xs text-[var(--color-text-primary)]"
              >
                {(Object.keys(relationMeta) as OntologyRelationType[]).map((rel) => (
                  <option key={rel} value={rel}>
                    {relationMeta[rel].label}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                value={newRelLabel}
                onChange={(e) => setNewRelLabel(e.target.value)}
                placeholder={L({
                  pt: 'Verbo (ex: depende de)',
                  en: 'Verb (e.g. depends on)',
                  fr: 'Verbe (ex. : dépend de)',
                })}
                className="rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-2.5 py-2 text-xs text-[var(--color-text-primary)]"
              />
              <select
                value={newObjectId}
                onChange={(e) => setNewObjectId(e.target.value)}
                className="rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-2.5 py-2 text-xs text-[var(--color-text-primary)]"
              >
                {draft.nodes.map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.label}
                  </option>
                ))}
              </select>
            </div>
            <input
              type="text"
              value={newJustification}
              onChange={(e) => setNewJustification(e.target.value)}
              placeholder={L({
                pt: 'Justificação epistémica desta ligação...',
                en: 'Epistemic justification for this link...',
                fr: 'Justification épistémique de ce lien...',
              })}
              className="w-full rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 py-2 text-xs text-[var(--color-text-primary)]"
            />
            <div className="flex items-center gap-2">
              <Button size="sm" type="submit" variant="primary" leftIcon={<Plus className="h-3.5 w-3.5" />}>
                {L({ pt: 'Adicionar Tripla', en: 'Add Triple', fr: 'Ajouter le triplet' })}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setShowAddForm(false)}>
                {L({ pt: 'Cancelar', en: 'Cancel', fr: 'Annuler' })}
              </Button>
            </div>
          </form>
        )}

        {/* Interactive Directed Ontology SVG Canvas */}
        <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-3">
          <svg
            viewBox="0 0 820 410"
            className="h-[360px] w-full rounded-xl bg-[var(--color-bg-canvas)] border border-[var(--color-border-default)]"
            role="img"
            aria-label={L({
              pt: `Grafo ontológico ${draft.title}`,
              en: `Ontology graph ${draft.title}`,
              fr: `Graphe ontologique ${draft.title}`,
            })}
          >
            <defs>
              <marker
                id="ont-arrow"
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#64748B" />
              </marker>
            </defs>

            {/* Directed Triples */}
            {visibleTriples.map((triple) => {
              const s = nodeById.get(triple.subjectId);
              const o = nodeById.get(triple.objectId);
              if (!s || !o) return null;
              const x1 = (s.x / 100) * 820;
              const y1 = (s.y / 100) * 410;
              const x2 = (o.x / 100) * 820;
              const y2 = (o.y / 100) * 410;
              const mx = (x1 + x2) / 2;
              const my = (y1 + y2) / 2;
              const isSelected = selectedTriple?.id === triple.id;
              const color = relationMeta[triple.relationType].color;

              return (
                <g
                  key={triple.id}
                  onClick={() => setSelectedTripleId(triple.id)}
                  className="cursor-pointer"
                >
                  <line
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke={color}
                    strokeWidth={isSelected ? 3 : 1.75}
                    strokeOpacity={isSelected ? 1 : 0.55}
                    strokeDasharray={
                      triple.relationType === 'epistemic_contradiction' ? '5 4' : undefined
                    }
                    markerEnd="url(#ont-arrow)"
                  />
                  <rect
                    x={mx - 58}
                    y={my - 11}
                    width="116"
                    height="20"
                    rx="6"
                    fill={isSelected ? color : '#FFFFFF'}
                    stroke={color}
                    strokeWidth="1"
                  />
                  <text
                    x={mx}
                    y={my + 2}
                    textAnchor="middle"
                    fontSize="9"
                    fontWeight="700"
                    fill={isSelected ? '#FFFFFF' : color}
                  >
                    {triple.relationLabel.length > 18
                      ? `${triple.relationLabel.slice(0, 17)}…`
                      : triple.relationLabel}
                  </text>
                </g>
              );
            })}

            {/* Ontology Concept Nodes */}
            {visibleNodes.map((node) => {
              const x = (node.x / 100) * 820;
              const y = (node.y / 100) * 410;
              const isRoot = node.depth === 1;
              const isHighlighted =
                selectedTriple?.subjectId === node.id || selectedTriple?.objectId === node.id;
              return (
                <g key={node.id} transform={`translate(${x - 78}, ${y - 26})`}>
                  <rect
                    width="156"
                    height="52"
                    rx="11"
                    fill={isRoot ? '#006591' : '#FFFFFF'}
                    stroke={isHighlighted ? '#39B8FD' : isRoot ? '#004C6E' : '#CBD5E1'}
                    strokeWidth={isHighlighted ? 2.2 : 1.2}
                  />
                  <text
                    x="10"
                    y="17"
                    fontSize="8.5"
                    fontFamily="monospace"
                    fontWeight="700"
                    fill={isRoot ? '#BAE6FD' : '#006591'}
                  >
                    {node.category.toUpperCase()} · {L({ pt: `N${node.depth}`, en: `L${node.depth}`, fr: `N${node.depth}` })}
                  </text>
                  <text
                    x="10"
                    y="35"
                    fontSize="11"
                    fontWeight="700"
                    fill={isRoot ? '#FFFFFF' : '#0B1C30'}
                  >
                    {node.label.length > 20 ? `${node.label.slice(0, 19)}…` : node.label}
                  </text>
                </g>
              );
            })}
          </svg>
        </section>

        {/* Selected Triple Grounding Card (Faithful to SCR-156) */}
        {selectedTriple && subjNode && objNode && (
          <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${relationMeta[selectedTriple.relationType].badgeCls}`}
                  >
                    {L({
                      pt: `TRIPLA EM FOCO · ${relationMeta[selectedTriple.relationType].label}`,
                      en: `FOCUSED TRIPLE · ${relationMeta[selectedTriple.relationType].label}`,
                      fr: `TRIPLET ACTIF · ${relationMeta[selectedTriple.relationType].label}`,
                    })}
                  </span>
                  <EpistemicBadge status={selectedTriple.epistemicStatus} compact />
                  {selectedTriple.validatedByUser && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" />
                      {L({ pt: 'Validada', en: 'Validated', fr: 'Validé' })}
                    </span>
                  )}
                </div>
                <p className="text-sm font-bold text-[var(--color-text-primary)]">
                  <span>{subjNode.label}</span>
                  <span className="mx-2 font-mono text-xs text-[var(--color-action-primary)]">
                    —[{selectedTriple.relationLabel}]→
                  </span>
                  <span>{objNode.label}</span>
                </p>
              </div>

              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant={selectedTriple.validatedByUser ? 'secondary' : 'primary'}
                  leftIcon={<CheckCircle2 className="h-3.5 w-3.5" />}
                  onClick={() => toggleTripleValidation(selectedTriple.id)}
                >
                  {selectedTriple.validatedByUser
                    ? L({ pt: 'Validada', en: 'Validated', fr: 'Validé' })
                    : L({ pt: 'Validar Tripla', en: 'Validate Triple', fr: 'Valider le triplet' })}
                </Button>
                <button
                  type="button"
                  onClick={() => deleteTriple(selectedTriple.id)}
                  title={L({
                    pt: 'Eliminar tripla',
                    en: 'Delete triple',
                    fr: 'Supprimer le triplet',
                  })}
                  className="rounded-lg p-1.5 text-[var(--color-text-muted)] hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
              <strong className="text-[var(--color-text-primary)]">
                {L({
                  pt: 'Justificação Epistémica: ',
                  en: 'Epistemic Justification: ',
                  fr: 'Justification épistémique : ',
                })}
              </strong>
              {selectedTriple.justification}
            </p>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2.5 border-t border-[var(--color-border-default)]">
              <CitationChips
                citationIds={selectedTriple.citationIds}
                allCitations={allCitations}
                onOpenCitation={onOpenCitation}
              />
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  onAskTutorAboutTriple(
                    L({
                      pt: `Formula uma pergunta socrática de desafio sobre a relação "${subjNode.label} — ${selectedTriple.relationLabel} → ${objNode.label}".`,
                      en: `Formulate a Socratic challenge question about the relationship "${subjNode.label} — ${selectedTriple.relationLabel} → ${objNode.label}".`,
                      fr: `Formule une question socratique de défi sur la relation « ${subjNode.label} — ${selectedTriple.relationLabel} → ${objNode.label} ».`,
                    }),
                  )
                }
              >
                {L({
                  pt: 'Gerar Pergunta de Desafio',
                  en: 'Generate Challenge Question',
                  fr: 'Générer une question de défi',
                })}
              </Button>
            </div>
          </section>
        )}

        {/* Real Computed Structural Metrics (Zero fabricated scores) */}
        <div className="grid gap-3 md:grid-cols-3">
          <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4">
            <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
              {L({ pt: 'Validação Humana', en: 'Human Validation', fr: 'Validation humaine' })}
            </p>
            <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[var(--color-text-primary)]">
              {L({
                pt: `${validatedTriplesCount} / ${draft.triples.length} triplas`,
                en: `${validatedTriplesCount} / ${draft.triples.length} triples`,
                fr: `${validatedTriplesCount} / ${draft.triples.length} triplets`,
              })}
            </p>
            <p className="mt-1 text-[11px] text-[var(--color-text-secondary)]">
              {L({
                pt: 'Triplas revistas e confirmadas manualmente neste workspace.',
                en: 'Triples manually reviewed and confirmed in this workspace.',
                fr: 'Triplets relus et confirmés manuellement dans cet espace.',
              })}
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4">
            <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
              {L({
                pt: 'Integridade Estrutural (DAG)',
                en: 'Structural Integrity (DAG)',
                fr: 'Intégrité structurelle (DAG)',
              })}
            </p>
            <p className="mt-1 flex items-center gap-1.5 font-mono text-lg font-bold text-[var(--color-text-primary)]">
              <GitBranch className="h-4 w-4 text-[var(--color-action-primary)]" />
              <span>
                {isAcyclic
                  ? L({ pt: 'Acíclico', en: 'Acyclic', fr: 'Acyclique' })
                  : L({ pt: 'Ciclo Detectado', ptPT: 'Ciclo Detetado', en: 'Cycle Detected', fr: 'Cycle détecté' })}
              </span>
            </p>
            <p className="mt-1 text-[11px] text-[var(--color-text-secondary)]">
              {L({ pt: 'Grau médio:', en: 'Average degree:', fr: 'Degré moyen :' })}{' '}
              {draft.nodes.length > 0
                ? (draft.triples.length / draft.nodes.length).toFixed(1)
                : '0'}{' '}
              {L({ pt: 'arestas/nó.', en: 'edges/node.', fr: 'arêtes/nœud.' })}
            </p>
          </div>
          <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4">
            <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
              {L({
                pt: 'Tensões Epistémicas',
                en: 'Epistemic Tensions',
                fr: 'Tensions épistémiques',
              })}
            </p>
            <p className="mt-1 font-mono text-lg font-bold tabular-nums text-[var(--color-text-primary)]">
              {L({
                pt: `${contradictionsCount} contradição(ões)`,
                en: `${contradictionsCount} contradiction(s)`,
                fr: `${contradictionsCount} contradiction(s)`,
              })}
            </p>
            <p className="mt-1 text-[11px] text-[var(--color-text-secondary)]">
              {L({
                pt: 'Pontos de tensão conceptual que merecem análise crítica no estudo.',
                en: 'Points of conceptual tension deserving critical analysis during study.',
                fr: 'Points de tension conceptuelle méritant une analyse critique lors de l’étude.',
              })}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
