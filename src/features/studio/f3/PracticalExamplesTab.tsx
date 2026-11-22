import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookmarkCheck,
  Briefcase,
  Compass,
  Download,
  Edit3,
  Lightbulb,
  MapPin,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
} from 'lucide-react';
import { Button } from '@/src/components/ui/Button';
import type {
  LibraryDocument,
  PracticalCaseDifficulty,
  PracticalCaseDomain,
  StudioCitation,
  StudioPracticalExamples,
} from '@/src/types/contracts';
import {
  CitationChips,
  EpistemicBadge,
  EpistemicLegendBar,
  ValidationStatusBanner,
} from './EpistemicBadge';

interface PracticalExamplesTabProps {
  examples?: StudioPracticalExamples;
  linkedDocuments: LibraryDocument[];
  allCitations: StudioCitation[];
  isGenerating: boolean;
  isSaving: boolean;
  onGenerate: (input?: {
    domain?: 'all' | PracticalCaseDomain;
    difficulty?: PracticalCaseDifficulty;
    focusPrompt?: string;
  }) => void;
  onSave: (updated: StudioPracticalExamples) => void;
  onOpenCitation: (citation: StudioCitation) => void;
  onOpenExport: () => void;
  onOpenAddSources: () => void;
}

const DOMAIN_LABELS: Record<'all' | PracticalCaseDomain, string> = {
  all: 'Todos os Casos',
  presencial: 'Ensino Presencial',
  hibrido: 'Híbrido / Digital',
  tecnico: 'Técnico / Profissional',
};

const DIFFICULTY_LABELS: Record<'all' | PracticalCaseDifficulty, string> = {
  all: 'Todos os Níveis',
  basico: 'Básico',
  intermedio: 'Intermédio',
  avancado: 'Avançado',
};

/**
 * SCR-32 — Examples — Casos Práticos & Analogias Didácticas
 * Contextualized real-world applications (including Angola/CPLP scenarios),
 * domain/difficulty filters, 3-step operational pipelines, verifiable citations,
 * interactive Critical Reflection Diary, and Didactic Analogies.
 */
export function PracticalExamplesTab({
  examples,
  linkedDocuments,
  allCitations,
  isGenerating,
  isSaving,
  onGenerate,
  onSave,
  onOpenCitation,
  onOpenExport,
  onOpenAddSources,
}: PracticalExamplesTabProps) {
  const [draft, setDraft] = useState<StudioPracticalExamples | null>(examples ?? null);
  const [dirty, setDirty] = useState(false);
  const [domainFilter, setDomainFilter] = useState<'all' | PracticalCaseDomain>('all');
  const [difficultyFilter, setDifficultyFilter] = useState<'all' | PracticalCaseDifficulty>('all');
  const [focusPrompt, setFocusPrompt] = useState('');
  const [editingCaseId, setEditingCaseId] = useState<string | null>(null);

  useEffect(() => {
    setDraft(examples ?? null);
    setDirty(false);
    setEditingCaseId(null);
  }, [examples]);

  if (linkedDocuments.length === 0) {
    return (
      <div className="flex h-full items-center justify-center p-6">
        <div className="max-w-md rounded-2xl border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] p-6 text-center">
          <Briefcase className="mx-auto h-8 w-8 text-[var(--color-action-primary)]" />
          <h3 className="mt-3 text-base font-bold text-[var(--color-text-primary)]">
            Vincule fontes para gerar Casos Práticos
          </h3>
          <p className="mt-1.5 text-xs text-[var(--color-text-secondary)]">
            Os casos de estudo e analogias didácticas são construídos a partir dos conceitos dos
            seus documentos na Smart Library.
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
        <div className="mx-auto max-w-3xl rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-4">
          <span className="inline-flex items-center gap-1.5 rounded-md bg-[var(--color-action-primary)]/10 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-action-primary)]">
            SCR-32 · Módulo de Aplicação Empírica
          </span>
          <h2 className="text-xl font-bold text-[var(--color-text-primary)]">
            Casos Práticos, Cenários Reais & Analogias Pedagógicas
          </h2>
          <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
            Transforme a teoria das <strong>{linkedDocuments.length} fonte(s)</strong> em casos
            concretos (incluindo contextos angolanos e lusófonos), etapas práticas de aplicação e
            analogias didácticas memoráveis.
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
                Domínio prioritário
              </label>
              <select
                value={domainFilter}
                onChange={(e) => setDomainFilter(e.target.value as 'all' | PracticalCaseDomain)}
                className="mt-1 w-full rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 py-2 text-xs text-[var(--color-text-primary)]"
              >
                {Object.entries(DOMAIN_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
                Nível de dificuldade
              </label>
              <select
                value={difficultyFilter}
                onChange={(e) =>
                  setDifficultyFilter(e.target.value as 'all' | PracticalCaseDifficulty)
                }
                className="mt-1 w-full rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 py-2 text-xs text-[var(--color-text-primary)]"
              >
                {Object.entries(DIFFICULTY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
              Contexto ou tema específico (opcional)
            </label>
            <input
              type="text"
              value={focusPrompt}
              onChange={(e) => setFocusPrompt(e.target.value)}
              placeholder="Ex.: Turma universitária em Luanda, gestão de PME ou laboratório de física..."
              className="mt-1 w-full rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 py-2 text-xs text-[var(--color-text-primary)]"
            />
          </div>

          <Button
            variant="primary"
            loading={isGenerating}
            leftIcon={<Sparkles className="h-4 w-4" />}
            onClick={() =>
              onGenerate({
                domain: domainFilter,
                difficulty: difficultyFilter === 'all' ? undefined : difficultyFilter,
                focusPrompt: focusPrompt.trim() || undefined,
              })
            }
          >
            {isGenerating ? 'A construir casos práticos...' : 'Gerar Casos Práticos com IA'}
          </Button>
        </div>
      </div>
    );
  }

  const visibleCases = draft.cases.filter((c) => {
    if (domainFilter !== 'all' && c.domain !== domainFilter) return false;
    if (difficultyFilter !== 'all' && c.difficulty !== difficultyFilter) return false;
    return true;
  });

  const updateCase = (
    caseId: string,
    patch: Partial<StudioPracticalExamples['cases'][number]>,
  ) => {
    setDraft({
      ...draft,
      validationStatus: 'user_edited',
      cases: draft.cases.map((c) => (c.id === caseId ? { ...c, ...patch } : c)),
    });
    setDirty(true);
  };

  const handleSave = (validate = false) => {
    onSave({
      ...draft,
      validationStatus: validate ? 'user_validated' : 'user_edited',
    });
    setDirty(false);
    setEditingCaseId(null);
  };

  return (
    <div className="h-full overflow-y-auto px-4 py-5 sm:px-6">
      <div className="mx-auto max-w-4xl space-y-5">
        <ValidationStatusBanner
          status={draft.validationStatus}
          dirty={dirty}
          saving={isSaving}
          artifactLabel="Casos Práticos e Analogias"
          onSave={() => handleSave(false)}
          onMarkValidated={() => handleSave(true)}
        />

        {/* Header & Filter Bar (Faithful to SCR-32) */}
        <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <span className="rounded-md bg-[var(--color-bg-subtle)] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-action-primary)]">
                MÓDULO DE APLICAÇÃO EMPÍRICA
              </span>
              <h2 className="mt-2 text-xl font-bold text-[var(--color-text-primary)]">
                Casos Práticos, Cenários Reais & Analogias Pedagógicas
              </h2>
              <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                Exemplos contextualizados adaptados ao seu perfil pedagógico e ancorados nas fontes
                activas da Smart Library.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="primary"
                loading={isGenerating}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                onClick={() =>
                  onGenerate({
                    domain: domainFilter,
                    difficulty: difficultyFilter === 'all' ? undefined : difficultyFilter,
                    focusPrompt: focusPrompt.trim() || undefined,
                  })
                }
              >
                Gerar Novos Casos
              </Button>
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<Download className="h-3.5 w-3.5" />}
                onClick={onOpenExport}
              >
                Exportar
              </Button>
            </div>
          </div>

          {/* Domain & Difficulty Filters */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border-default)] pt-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(Object.keys(DOMAIN_LABELS) as Array<'all' | PracticalCaseDomain>).map((dom) => (
                <button
                  key={dom}
                  type="button"
                  onClick={() => setDomainFilter(dom)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                    domainFilter === dom
                      ? 'bg-[var(--color-bg-navy)] text-white'
                      : 'bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                  }`}
                >
                  {DOMAIN_LABELS[dom]}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-[var(--color-text-muted)]">Nível:</span>
              {(Object.keys(DIFFICULTY_LABELS) as Array<'all' | PracticalCaseDifficulty>).map(
                (diff) => (
                  <button
                    key={diff}
                    type="button"
                    onClick={() => setDifficultyFilter(diff)}
                    className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                      difficultyFilter === diff
                        ? 'bg-[var(--color-action-primary)]/15 text-[var(--color-action-primary)]'
                        : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)]'
                    }`}
                  >
                    {DIFFICULTY_LABELS[diff]}
                  </button>
                ),
              )}
            </div>
          </div>

          <EpistemicLegendBar />
        </section>

        {/* Case Study Cards */}
        {visibleCases.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] p-6 text-center text-xs text-[var(--color-text-secondary)]">
            Nenhum caso corresponde aos filtros actuais. Limpe os filtros ou gere novos casos para
            este domínio.
          </div>
        ) : (
          <div className="space-y-4">
            {visibleCases.map((c) => {
              const isEditing = editingCaseId === c.id;
              return (
                <article
                  key={c.id}
                  className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-[var(--color-action-primary)] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-white">
                          ESTUDO DE CASO · {String(c.index).padStart(2, '0')}
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs text-[var(--color-text-muted)]">
                          <MapPin className="h-3 w-3" />
                          <span>{c.locationContext}</span>
                        </span>
                        <span className="rounded-md bg-[var(--color-bg-subtle)] px-2 py-0.5 text-[10px] font-semibold text-[var(--color-text-secondary)]">
                          {DIFFICULTY_LABELS[c.difficulty]}
                        </span>
                      </div>
                      <h3 className="text-lg font-bold text-[var(--color-text-primary)]">
                        {c.title}
                      </h3>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <EpistemicBadge status={c.epistemicStatus} compact />
                      <button
                        type="button"
                        onClick={() => setEditingCaseId(isEditing ? null : c.id)}
                        title="Editar caso prático"
                        className="rounded-md p-1.5 text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] cursor-pointer"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Challenge vs Theory Application */}
                  {isEditing ? (
                    <div className="grid gap-3 md:grid-cols-2">
                      <div>
                        <label className="text-[11px] font-semibold text-[var(--color-text-primary)]">
                          O Desafio no Terreno
                        </label>
                        <textarea
                          rows={4}
                          value={c.challenge}
                          onChange={(e) => updateCase(c.id, { challenge: e.target.value })}
                          className="mt-1 w-full rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] p-2.5 text-xs text-[var(--color-text-primary)]"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-semibold text-[var(--color-text-primary)]">
                          Aplicação da Teoria
                        </label>
                        <textarea
                          rows={4}
                          value={c.theoryApplication}
                          onChange={(e) => updateCase(c.id, { theoryApplication: e.target.value })}
                          className="mt-1 w-full rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] p-2.5 text-xs text-[var(--color-text-primary)]"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="grid gap-3 md:grid-cols-2">
                      <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--color-text-primary)]">
                          <AlertTriangle className="h-3.5 w-3.5 text-rose-600" />
                          <span>O Desafio no Terreno</span>
                        </div>
                        <p className="mt-2 text-xs leading-relaxed text-[var(--color-text-secondary)]">
                          {c.challenge}
                        </p>
                      </div>

                      <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--color-text-primary)]">
                          <Compass className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
                          <span>Aplicação da Teoria</span>
                        </div>
                        <p className="mt-2 text-xs leading-relaxed text-[var(--color-text-secondary)]">
                          {c.theoryApplication}
                        </p>
                      </div>
                    </div>
                  )}

                  {/* 3-Step Pipeline Band (Dark Obsidian Accent — Faithful to SCR-32) */}
                  {c.steps.length > 0 && (
                    <div className="rounded-xl bg-[var(--color-bg-navy)] p-4 text-white space-y-3">
                      <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-sky-300">
                        Sequência Operacional de Aplicação
                      </p>
                      <div className="grid gap-3 md:grid-cols-3">
                        {c.steps.map((st) => (
                          <div
                            key={st.stepNumber}
                            className="rounded-lg bg-white/8 p-3 border border-white/10"
                          >
                            <p className="font-mono text-[10px] font-bold text-sky-300">
                              ETAPA 0{st.stepNumber}
                            </p>
                            <p className="mt-1 text-xs font-bold text-white">{st.title}</p>
                            <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                              {st.description}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Verifiable Citations */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <CitationChips
                      citationIds={c.citationIds}
                      allCitations={allCitations}
                      onOpenCitation={onOpenCitation}
                    />
                  </div>

                  {/* Critical Reflection Diary Box */}
                  <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] p-4 space-y-2">
                    <p className="text-xs font-bold text-[var(--color-text-primary)]">
                      Pergunta de Reflexão Crítica
                    </p>
                    <p className="text-xs italic text-[var(--color-text-secondary)]">
                      «{c.provocativeQuestion}»
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2 pt-1">
                      <input
                        type="text"
                        value={c.reflectionNote}
                        onChange={(e) => updateCase(c.id, { reflectionNote: e.target.value })}
                        placeholder="Regista a tua reflexão crítica ou hipótese de aplicação..."
                        className="flex-1 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 py-1.5 text-xs text-[var(--color-text-primary)]"
                      />
                      <Button
                        size="sm"
                        variant="primary"
                        loading={isSaving}
                        leftIcon={
                          c.reflectionNote.trim() ? (
                            <BookmarkCheck className="h-3.5 w-3.5" />
                          ) : (
                            <Save className="h-3.5 w-3.5" />
                          )
                        }
                        onClick={() => handleSave(false)}
                      >
                        Fixar no Diário
                      </Button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Didactic Analogies Section */}
        {draft.analogies.length > 0 && (
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <Lightbulb className="h-4 w-4 text-[var(--color-action-primary)]" />
              <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
                Analogias Didácticas Formuladas pelo Tutor Kudu
              </h3>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              {draft.analogies.map((an) => (
                <div
                  key={an.id}
                  className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-md bg-[var(--color-bg-subtle)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--color-action-primary)]">
                      {an.tag}
                    </span>
                    <EpistemicBadge status={an.epistemicStatus} compact />
                  </div>
                  <h4 className="text-sm font-bold text-[var(--color-text-primary)]">{an.title}</h4>
                  <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                    {an.explanation}
                  </p>
                  <CitationChips
                    citationIds={an.citationIds}
                    allCitations={allCitations}
                    onOpenCitation={onOpenCitation}
                  />
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
