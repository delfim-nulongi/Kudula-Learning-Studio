import React, { useEffect, useMemo, useState } from 'react';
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
import { pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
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
  const { locale } = useApp();
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  const domainLabels = useMemo<Record<'all' | PracticalCaseDomain, string>>(
    () => ({
      all: L({ pt: 'Todos os Casos', en: 'All Cases', fr: 'Tous les cas' }),
      presencial: L({ pt: 'Ensino Presencial', en: 'In-Person Learning', fr: 'Enseignement présentiel' }),
      hibrido: L({ pt: 'Híbrido / Digital', en: 'Hybrid / Digital', fr: 'Hybride / Numérique' }),
      tecnico: L({ pt: 'Técnico / Profissional', en: 'Technical / Professional', fr: 'Technique / Professionnel' }),
    }),
    [locale],
  );

  const difficultyLabels = useMemo<Record<'all' | PracticalCaseDifficulty, string>>(
    () => ({
      all: L({ pt: 'Todos os Níveis', en: 'All Levels', fr: 'Tous les niveaux' }),
      basico: L({ pt: 'Básico', en: 'Basic', fr: 'Basique' }),
      intermedio: L({ pt: 'Intermédio', en: 'Intermediate', fr: 'Intermédiaire' }),
      avancado: L({ pt: 'Avançado', en: 'Advanced', fr: 'Avancé' }),
    }),
    [locale],
  );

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
            {L({
              pt: 'Vincule fontes para gerar Casos Práticos',
              en: 'Link sources to generate Practical Cases',
              fr: 'Liez des sources pour générer des Cas Pratiques',
            })}
          </h3>
          <p className="mt-1.5 text-xs text-[var(--color-text-secondary)]">
            {L({
              pt: 'Os casos de estudo e analogias didácticas são construídos a partir dos conceitos dos seus documentos na Smart Library.',
              en: 'Case studies and didactic analogies are built directly from the concepts in your Smart Library documents.',
              fr: 'Les études de cas et analogies didactiques sont construites à partir des concepts de vos documents dans la Smart Library.',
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
        <div className="mx-auto max-w-3xl rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-4">
          <span className="inline-flex items-center gap-1.5 rounded-md bg-[var(--color-action-primary)]/10 px-2.5 py-1 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-action-primary)]">
            {L({
              pt: 'SCR-32 · Módulo de Aplicação Empírica',
              en: 'SCR-32 · Empirical Application Module',
              fr: 'SCR-32 · Module d’Application Empirique',
            })}
          </span>
          <h2 className="text-xl font-bold text-[var(--color-text-primary)]">
            {L({
              pt: 'Casos Práticos, Cenários Reais & Analogias Pedagógicas',
              en: 'Practical Cases, Real Scenarios & Pedagogical Analogies',
              fr: 'Cas Pratiques, Scénarios Réels & Analogies Pédagogiques',
            })}
          </h2>
          <p className="text-sm leading-relaxed text-[var(--color-text-secondary)]">
            {L({
              pt: (
                <>
                  Transforme a teoria das <strong>{linkedDocuments.length} fonte(s)</strong> em casos
                  concretos (incluindo contextos angolanos e lusófonos), etapas práticas de aplicação e
                  analogias didácticas memoráveis.
                </>
              ),
              en: (
                <>
                  Turn theory from your <strong>{linkedDocuments.length} source(s)</strong> into concrete
                  real-world cases, actionable application steps, and memorable didactic analogies.
                </>
              ),
              fr: (
                <>
                  Transformez la théorie de vos <strong>{linkedDocuments.length} source(s)</strong> en
                  cas concrets, étapes d’application pratiques et analogies didactiques mémorables.
                </>
              ),
            })}
          </p>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
                {L({ pt: 'Domínio prioritário', en: 'Priority domain', fr: 'Domaine prioritaire' })}
              </label>
              <select
                value={domainFilter}
                onChange={(e) => setDomainFilter(e.target.value as 'all' | PracticalCaseDomain)}
                className="mt-1 w-full rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 py-2 text-xs text-[var(--color-text-primary)]"
              >
                {(Object.entries(domainLabels) as Array<['all' | PracticalCaseDomain, string]>).map(
                  ([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ),
                )}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
                {L({ pt: 'Nível de dificuldade', en: 'Difficulty level', fr: 'Niveau de difficulté' })}
              </label>
              <select
                value={difficultyFilter}
                onChange={(e) =>
                  setDifficultyFilter(e.target.value as 'all' | PracticalCaseDifficulty)
                }
                className="mt-1 w-full rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 py-2 text-xs text-[var(--color-text-primary)]"
              >
                {(
                  Object.entries(difficultyLabels) as Array<
                    ['all' | PracticalCaseDifficulty, string]
                  >
                ).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[var(--color-text-primary)]">
              {L({
                pt: 'Contexto ou tema específico (opcional)',
                en: 'Specific context or topic (optional)',
                fr: 'Contexte ou thème spécifique (facultatif)',
              })}
            </label>
            <input
              type="text"
              value={focusPrompt}
              onChange={(e) => setFocusPrompt(e.target.value)}
              placeholder={L({
                pt: 'Ex.: Turma universitária em Luanda, gestão de PME ou laboratório de física...',
                en: 'e.g. University class in Luanda, SME management, or physics lab...',
                fr: 'Ex. : Classe universitaire à Luanda, gestion de PME ou laboratoire de physique...',
              })}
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
            {isGenerating
              ? L({
                  pt: 'A construir casos práticos...',
                  en: 'Building practical cases...',
                  fr: 'Construction des cas pratiques...',
                })
              : L({
                  pt: 'Gerar Casos Práticos com IA',
                  en: 'Generate Practical Cases with AI',
                  fr: 'Générer des cas pratiques avec l’IA',
                })}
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
          artifactLabel={L({
            pt: 'Casos Práticos e Analogias',
            en: 'Practical Cases & Analogies',
            fr: 'Cas Pratiques et Analogies',
          })}
          onSave={() => handleSave(false)}
          onMarkValidated={() => handleSave(true)}
        />

        {/* Header & Filter Bar (Faithful to SCR-32) */}
        <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <span className="rounded-md bg-[var(--color-bg-subtle)] px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--color-action-primary)]">
                {L({
                  pt: 'MÓDULO DE APLICAÇÃO EMPÍRICA',
                  en: 'EMPIRICAL APPLICATION MODULE',
                  fr: 'MODULE D’APPLICATION EMPIRIQUE',
                })}
              </span>
              <h2 className="mt-2 text-xl font-bold text-[var(--color-text-primary)]">
                {L({
                  pt: 'Casos Práticos, Cenários Reais & Analogias Pedagógicas',
                  en: 'Practical Cases, Real Scenarios & Pedagogical Analogies',
                  fr: 'Cas Pratiques, Scénarios Réels & Analogies Pédagogiques',
                })}
              </h2>
              <p className="mt-1 text-xs text-[var(--color-text-secondary)]">
                {L({
                  pt: 'Exemplos contextualizados adaptados ao seu perfil pedagógico e ancorados nas fontes activas da Smart Library.',
                  ptPT: 'Exemplos contextualizados adaptados ao seu perfil pedagógico e ancorados nas fontes ativas da Smart Library.',
                  en: 'Contextualized examples tailored to your learning profile and grounded in active Smart Library sources.',
                  fr: 'Exemples contextualisés adaptés à votre profil pédagogique et ancrés dans les sources actives de la Smart Library.',
                })}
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
                {L({ pt: 'Gerar Novos Casos', en: 'Generate New Cases', fr: 'Générer de nouveaux cas' })}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<Download className="h-3.5 w-3.5" />}
                onClick={onOpenExport}
              >
                {L({ pt: 'Exportar', en: 'Export', fr: 'Exporter' })}
              </Button>
            </div>
          </div>

          {/* Domain & Difficulty Filters */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border-default)] pt-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(Object.keys(domainLabels) as Array<'all' | PracticalCaseDomain>).map((dom) => (
                <button
                  key={dom}
                  type="button"
                  onClick={() => setDomainFilter(dom)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    domainFilter === dom
                      ? 'bg-[var(--color-bg-navy)] text-white'
                      : 'bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                  }`}
                >
                  {domainLabels[dom]}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-[var(--color-text-muted)]">
                {L({ pt: 'Nível:', en: 'Level:', fr: 'Niveau :' })}
              </span>
              {(Object.keys(difficultyLabels) as Array<'all' | PracticalCaseDifficulty>).map(
                (diff) => (
                  <button
                    key={diff}
                    type="button"
                    onClick={() => setDifficultyFilter(diff)}
                    className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      difficultyFilter === diff
                        ? 'bg-[var(--color-action-primary)]/15 text-[var(--color-action-primary)]'
                        : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)]'
                    }`}
                  >
                    {difficultyLabels[diff]}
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
            {L({
              pt: 'Nenhum caso corresponde aos filtros actuais. Limpe os filtros ou gere novos casos para este domínio.',
              ptPT: 'Nenhum caso corresponde aos filtros atuais. Limpe os filtros ou gere novos casos para este domínio.',
              en: 'No cases match the current filters. Clear the filters or generate new cases for this domain.',
              fr: 'Aucun cas ne correspond aux filtres actuels. Effacez les filtres ou générez de nouveaux cas pour ce domaine.',
            })}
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
                          {L({
                            pt: `ESTUDO DE CASO · ${String(c.index).padStart(2, '0')}`,
                            en: `CASE STUDY · ${String(c.index).padStart(2, '0')}`,
                            fr: `ÉTUDE DE CAS · ${String(c.index).padStart(2, '0')}`,
                          })}
                        </span>
                        <span className="inline-flex items-center gap-1 text-xs text-[var(--color-text-muted)]">
                          <MapPin className="h-3 w-3" />
                          <span>{c.locationContext}</span>
                        </span>
                        <span className="rounded-md bg-[var(--color-bg-subtle)] px-2 py-0.5 text-[10px] font-semibold text-[var(--color-text-secondary)]">
                          {difficultyLabels[c.difficulty]}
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
                        title={L({
                          pt: 'Editar caso prático',
                          en: 'Edit practical case',
                          fr: 'Modifier le cas pratique',
                        })}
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
                          {L({
                            pt: 'O Desafio no Terreno',
                            en: 'Real-World Challenge',
                            fr: 'Le défi sur le terrain',
                          })}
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
                          {L({
                            pt: 'Aplicação da Teoria',
                            en: 'Theory Application',
                            fr: 'Application de la théorie',
                          })}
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
                          <span>
                            {L({
                              pt: 'O Desafio no Terreno',
                              en: 'Real-World Challenge',
                              fr: 'Le défi sur le terrain',
                            })}
                          </span>
                        </div>
                        <p className="mt-2 text-xs leading-relaxed text-[var(--color-text-secondary)]">
                          {c.challenge}
                        </p>
                      </div>

                      <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-[var(--color-text-primary)]">
                          <Compass className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
                          <span>
                            {L({
                              pt: 'Aplicação da Teoria',
                              en: 'Theory Application',
                              fr: 'Application de la théorie',
                            })}
                          </span>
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
                        {L({
                          pt: 'Sequência Operacional de Aplicação',
                          en: 'Operational Application Sequence',
                          fr: 'Séquence opérationnelle d’application',
                        })}
                      </p>
                      <div className="grid gap-3 md:grid-cols-3">
                        {c.steps.map((st) => (
                          <div
                            key={st.stepNumber}
                            className="rounded-lg bg-white/8 p-3 border border-white/10"
                          >
                            <p className="font-mono text-[10px] font-bold text-sky-300">
                              {L({
                                pt: `ETAPA 0${st.stepNumber}`,
                                en: `STEP 0${st.stepNumber}`,
                                fr: `ÉTAPE 0${st.stepNumber}`,
                              })}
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
                      {L({
                        pt: 'Pergunta de Reflexão Crítica',
                        en: 'Critical Reflection Question',
                        fr: 'Question de réflexion critique',
                      })}
                    </p>
                    <p className="text-xs italic text-[var(--color-text-secondary)]">
                      «{c.provocativeQuestion}»
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2 pt-1">
                      <input
                        type="text"
                        value={c.reflectionNote}
                        onChange={(e) => updateCase(c.id, { reflectionNote: e.target.value })}
                        placeholder={L({
                          pt: 'Regista a tua reflexão crítica ou hipótese de aplicação...',
                          en: 'Record your critical reflection or application hypothesis...',
                          fr: 'Notez votre réflexion critique ou hypothèse d’application...',
                        })}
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
                        {L({
                          pt: 'Fixar no Diário',
                          en: 'Save to Journal',
                          fr: 'Enregistrer au journal',
                        })}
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
                {L({
                  pt: 'Analogias Didácticas Formuladas pelo Tutor Kudu',
                  ptPT: 'Analogias Didáticas Formuladas pelo Tutor Kudu',
                  en: 'Didactic Analogies Crafted by Tutor Kudu',
                  fr: 'Analogies didactiques formulées par Tutor Kudu',
                })}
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
