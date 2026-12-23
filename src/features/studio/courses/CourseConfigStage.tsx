import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  FileText,
  Layers,
  Loader2,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { Button } from '@/src/components/ui/Button';
import { ENABLE_BASIC_EDUCATION } from '@/src/config/features';
import { formatNumber, pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
import type {
  CourseAudienceProfile,
  CourseDifficultyLevel,
  LibraryDocument,
} from '@/src/types/contracts';

interface CourseConfigStageProps {
  title: string;
  description: string;
  topic: string;
  targetAudience: CourseAudienceProfile;
  difficultyLevel: CourseDifficultyLevel;
  learningObjectives: string[];
  sourceDocumentIds: string[];
  detectedConcepts: string[];
  sourceGaps: string[];
  sourceCoverageWarning: string | null;
  availableDocuments: LibraryDocument[];
  linkedDocumentIds: string[];
  isSuggesting: boolean;
  isGenerating: boolean;
  hasExistingStructure: boolean;
  aiError: string | null;
  onChangeTitle: (val: string) => void;
  onChangeDescription: (val: string) => void;
  onChangeTopic: (val: string) => void;
  onChangeAudience: (val: CourseAudienceProfile) => void;
  onChangeDifficulty: (val: CourseDifficultyLevel) => void;
  onChangeObjectives: (next: string[]) => void;
  onChangeSources: (nextIds: string[]) => void;
  onSuggestObjectives: () => void;
  onGenerateCurriculum: () => void;
  onGoToEditor: () => void;
  onNavigateImport: () => void;
}

export function CourseConfigStage({
  title,
  description,
  topic,
  targetAudience,
  difficultyLevel,
  learningObjectives,
  sourceDocumentIds,
  detectedConcepts,
  sourceGaps,
  sourceCoverageWarning,
  availableDocuments,
  linkedDocumentIds,
  isSuggesting,
  isGenerating,
  hasExistingStructure,
  aiError,
  onChangeTitle,
  onChangeDescription,
  onChangeTopic,
  onChangeAudience,
  onChangeDifficulty,
  onChangeObjectives,
  onChangeSources,
  onSuggestObjectives,
  onGenerateCurriculum,
  onGoToEditor,
  onNavigateImport,
}: CourseConfigStageProps) {
  const { locale } = useApp();
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  const [sourceSearch, setSourceSearch] = useState('');
  const [newObjective, setNewObjective] = useState('');

  const readyDocs = useMemo(
    () => availableDocuments.filter((d) => d.status === 'ready'),
    [availableDocuments],
  );

  const filteredDocs = useMemo(() => {
    const q = sourceSearch.trim().toLowerCase();
    const list = q
      ? readyDocs.filter(
          (d) =>
            d.title.toLowerCase().includes(q) ||
            d.discipline.toLowerCase().includes(q) ||
            d.originalFilename.toLowerCase().includes(q),
        )
      : readyDocs;
    return [...list].sort((a, b) => {
      const aSelected = sourceDocumentIds.includes(a.id) ? 1 : 0;
      const bSelected = sourceDocumentIds.includes(b.id) ? 1 : 0;
      if (aSelected !== bSelected) return bSelected - aSelected;
      const aLinked = linkedDocumentIds.includes(a.id) ? 1 : 0;
      const bLinked = linkedDocumentIds.includes(b.id) ? 1 : 0;
      if (aLinked !== bLinked) return bLinked - aLinked;
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  }, [readyDocs, sourceSearch, sourceDocumentIds, linkedDocumentIds]);

  const toggleDoc = (docId: string) => {
    if (sourceDocumentIds.includes(docId)) {
      onChangeSources(sourceDocumentIds.filter((id) => id !== docId));
    } else {
      onChangeSources([...sourceDocumentIds, docId]);
    }
  };

  const handleSelectWorkspaceSources = () => {
    const readyLinked = linkedDocumentIds.filter((id) => readyDocs.some((d) => d.id === id));
    if (readyLinked.length > 0) {
      onChangeSources(readyLinked);
    }
  };

  const handleAddObjective = () => {
    const trimmed = newObjective.trim();
    if (!trimmed) return;
    onChangeObjectives([...learningObjectives, trimmed]);
    setNewObjective('');
  };

  const handleEditObjective = (index: number, value: string) => {
    const next = [...learningObjectives];
    next[index] = value;
    onChangeObjectives(next);
  };

  const handleRemoveObjective = (index: number) => {
    onChangeObjectives(learningObjectives.filter((_, idx) => idx !== index));
  };

  const audienceOptions: Array<{ id: CourseAudienceProfile; label: string }> = [
    ...(ENABLE_BASIC_EDUCATION || targetAudience === 'general_education'
      ? [
          {
            id: 'general_education' as const,
            label: L({ pt: 'Ensino Geral', en: 'General Education', fr: 'Enseignement général' }),
          },
        ]
      : []),
    {
      id: 'university',
      label: L({ pt: 'Universitário', en: 'University', fr: 'Universitaire' }),
    },
    {
      id: 'professional',
      label: L({ pt: 'Profissional', en: 'Professional', fr: 'Professionnel' }),
    },
    {
      id: 'autodidact',
      label: L({ pt: 'Autodidata', en: 'Self-Learner', fr: 'Autodidacte' }),
    },
  ];

  const difficultyOptions: Array<{ id: CourseDifficultyLevel; label: string }> = [
    {
      id: 'beginner',
      label: L({ pt: 'Iniciante', en: 'Beginner', fr: 'Débutant' }),
    },
    {
      id: 'intermediate',
      label: L({ pt: 'Intermédio', en: 'Intermediate', fr: 'Intermédiaire' }),
    },
    {
      id: 'advanced',
      label: L({ pt: 'Avançado', en: 'Advanced', fr: 'Avancé' }),
    },
  ];

  const canRunAi = sourceDocumentIds.length > 0 && !isSuggesting && !isGenerating;

  return (
    <div className="space-y-6">
      {/* AI Error Banner (preserves all manual inputs & edits) */}
      {aiError && (
        <div
          role="alert"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-rose-300/70 bg-rose-50/80 dark:border-rose-500/30 dark:bg-rose-950/30 p-4"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400 mt-0.5" />
            <div className="text-xs leading-relaxed text-rose-900 dark:text-rose-200">
              <p className="font-semibold">
                {L({
                  pt: 'Não foi possível concluir a geração assistida por IA',
                  en: 'Could not complete AI-assisted generation',
                  fr: 'Impossible de terminer la génération assistée par IA',
                })}
              </p>
              <p className="mt-0.5 opacity-90">{aiError}</p>
            </div>
          </div>
          <Button
            size="sm"
            variant="secondary"
            disabled={!canRunAi}
            onClick={onGenerateCurriculum}
            className="shrink-0 whitespace-nowrap"
          >
            {L({ pt: 'Tentar novamente', en: 'Retry', fr: 'Réessayer' })}
          </Button>
        </div>
      )}

      {/* Etapa A — Course Configuration & Smart Library Sources */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Course Metadata */}
        <section className="lg:col-span-7 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 space-y-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-[var(--color-action-primary)]">
              {L({
                pt: '01. Configuração pedagógica',
                en: '01. Pedagogical configuration',
                fr: '01. Configuration pédagogique',
              })}
            </p>
            <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
              {L({
                pt: 'Defina o propósito e o público do curso',
                en: 'Define the course purpose and audience',
                fr: 'Définissez l’objectif et le public du cours',
              })}
            </h2>
            <p className="text-xs text-[var(--color-text-secondary)]">
              {L({
                pt: 'Pode preencher os campos ou deixar em branco para a IA sugerir com base nos documentos seleccionados.',
                en: 'Fill in these fields or leave them blank so AI can suggest them from your selected documents.',
                fr: 'Remplissez ces champs ou laissez-les vides pour que l’IA les propose à partir de vos documents.',
              })}
            </p>
          </div>

          <div className="space-y-3.5">
            <div>
              <label
                htmlFor="course-title-input"
                className="block text-xs font-medium text-[var(--color-text-primary)] mb-1"
              >
                {L({ pt: 'Título do curso', en: 'Course title', fr: 'Titre du cours' })}
              </label>
              <input
                id="course-title-input"
                type="text"
                value={title}
                onChange={(e) => onChangeTitle(e.target.value)}
                placeholder={L({
                  pt: 'Ex: Introdução à Gestão Financeira e Controlo Orçamental',
                  en: 'e.g., Introduction to Financial Management and Budget Control',
                  fr: 'Ex. : Introduction à la gestion financière et au contrôle budgétaire',
                })}
                className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3 py-2 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="course-topic-input"
                className="block text-xs font-medium text-[var(--color-text-primary)] mb-1"
              >
                {L({
                  pt: 'Tema ou assunto principal',
                  en: 'Main topic or subject',
                  fr: 'Thème ou sujet principal',
                })}
              </label>
              <input
                id="course-topic-input"
                type="text"
                value={topic}
                onChange={(e) => onChangeTopic(e.target.value)}
                placeholder={L({
                  pt: 'Ex: Risco operacional, conformidade bancária ou teorias da aprendizagem',
                  en: 'e.g., Operational risk, banking compliance, or learning theories',
                  fr: 'Ex. : Risque opérationnel, conformité bancaire ou théories de l’apprentissage',
                })}
                className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3 py-2 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="course-desc-input"
                className="block text-xs font-medium text-[var(--color-text-primary)] mb-1"
              >
                {L({
                  pt: 'Descrição ou finalidade pedagógica',
                  en: 'Description or pedagogical purpose',
                  fr: 'Description ou finalité pédagogique',
                })}
              </label>
              <textarea
                id="course-desc-input"
                rows={3}
                value={description}
                onChange={(e) => onChangeDescription(e.target.value)}
                placeholder={L({
                  pt: 'Descreva o que o estudante deve dominar no final deste percurso...',
                  en: 'Describe what learners should master by the end of this learning path...',
                  fr: 'Décrivez ce que l’apprenant doit maîtriser à l’issue de ce parcours...',
                })}
                className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3 py-2 text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none resize-y"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
              <div>
                <span className="block text-xs font-medium text-[var(--color-text-primary)] mb-1.5">
                  {L({
                    pt: 'Público-alvo / Perfil',
                    en: 'Target audience / Profile',
                    fr: 'Public cible / Profil',
                  })}
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {audienceOptions.map((opt) => {
                    const active = targetAudience === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChangeAudience(opt.id)}
                        className={`rounded-lg border px-2.5 py-2 text-xs font-medium text-left transition-colors cursor-pointer whitespace-nowrap truncate ${
                          active
                            ? 'border-[var(--color-action-primary)] bg-[var(--color-action-primary)]/10 text-[var(--color-action-primary)] font-semibold'
                            : 'border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-[var(--color-text-primary)] mb-1.5">
                  {L({
                    pt: 'Nível pretendido',
                    en: 'Target difficulty level',
                    fr: 'Niveau visé',
                  })}
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {difficultyOptions.map((opt) => {
                    const active = difficultyLevel === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChangeDifficulty(opt.id)}
                        className={`rounded-lg border px-2 py-2 text-xs font-medium text-center transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'border-[var(--color-action-primary)] bg-[var(--color-action-primary)]/10 text-[var(--color-action-primary)] font-semibold'
                            : 'border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Right Column: Smart Library Document Selection (reusing existing library) */}
        <section className="lg:col-span-5 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 space-y-3.5">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-0.5">
              <p className="text-xs font-medium text-[var(--color-action-primary)]">
                {L({
                  pt: '02. Fontes da Smart Library',
                  en: '02. Smart Library sources',
                  fr: '02. Sources de la Smart Library',
                })}
              </p>
              <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
                {L({
                  pt: 'Documentos de referência',
                  en: 'Reference documents',
                  fr: 'Documents de référence',
                })}
              </h2>
            </div>
            <span className="font-mono text-xs font-semibold tabular-nums text-[var(--color-action-primary)]">
              {sourceDocumentIds.length} / {readyDocs.length}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="search"
              value={sourceSearch}
              onChange={(e) => setSourceSearch(e.target.value)}
              placeholder={L({
                pt: 'Filtrar documentos da biblioteca...',
                en: 'Filter library documents...',
                fr: 'Filtrer les documents de la bibliothèque...',
              })}
              className="flex-1 min-w-0 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3 py-1.5 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
            />
            {linkedDocumentIds.length > 0 && (
              <button
                type="button"
                onClick={handleSelectWorkspaceSources}
                className="shrink-0 whitespace-nowrap rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
              >
                {L({
                  pt: 'Usar do Studio',
                  en: 'Use Studio',
                  fr: 'Du Studio',
                })}
              </button>
            )}
          </div>

          {readyDocs.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] p-5 text-center space-y-3">
              <BookOpen className="mx-auto h-6 w-6 text-[var(--color-text-muted)]" />
              <div className="space-y-1">
                <p className="text-xs font-semibold text-[var(--color-text-primary)]">
                  {L({
                    pt: 'Nenhum documento pronto na Smart Library',
                    en: 'No ready documents in your Smart Library',
                    fr: 'Aucun document prêt dans votre Smart Library',
                  })}
                </p>
                <p className="text-xs text-[var(--color-text-secondary)]">
                  {L({
                    pt: 'Importe PDFs, apontamentos ou textos para gerar um curso fundamentado nas suas fontes.',
                    en: 'Import PDFs, notes, or text documents to generate a source-grounded course.',
                    fr: 'Importez des PDF, notes ou textes pour générer un cours fondé sur vos sources.',
                  })}
                </p>
              </div>
              <Button
                size="sm"
                variant="primary"
                leftIcon={<Upload className="h-3.5 w-3.5" />}
                onClick={onNavigateImport}
              >
                {L({
                  pt: 'Importar documento',
                  en: 'Import document',
                  fr: 'Importer un document',
                })}
              </Button>
            </div>
          ) : (
            <div className="max-h-72 overflow-y-auto space-y-1.5 pr-1">
              {filteredDocs.map((doc) => {
                const selected = sourceDocumentIds.includes(doc.id);
                return (
                  <button
                    key={doc.id}
                    type="button"
                    onClick={() => toggleDoc(doc.id)}
                    aria-pressed={selected}
                    className={`flex w-full items-start gap-2.5 rounded-lg border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                      selected
                        ? 'border-[var(--color-action-primary)] bg-[var(--color-action-primary)]/8'
                        : 'border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] hover:bg-[var(--color-bg-subtle)]'
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                        selected
                          ? 'border-[var(--color-action-primary)] bg-[var(--color-action-primary)] text-white'
                          : 'border-[var(--color-border-strong)] bg-[var(--color-bg-surface)]'
                      }`}
                    >
                      {selected && <Check className="h-3 w-3" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-[var(--color-text-primary)]">
                        {doc.title}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--color-text-muted)] tabular-nums">
                        {doc.discipline} · {formatNumber(locale, doc.pageCount || 1)}{' '}
                        {L({ pt: 'pág.', en: 'pp.', fr: 'p.' })} ·{' '}
                        {formatNumber(locale, doc.wordCount || 0)}{' '}
                        {L({ pt: 'palavras', en: 'words', fr: 'mots' })}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {sourceDocumentIds.length === 0 && readyDocs.length > 0 && (
            <p className="text-xs text-amber-700 dark:text-amber-400">
              {L({
                pt: 'Seleccione pelo menos 1 documento acima para activar a análise pedagógica por IA.',
                en: 'Select at least 1 document above to enable AI pedagogical analysis.',
                fr: 'Sélectionnez au moins 1 document ci-dessus pour activer l’analyse pédagogique IA.',
              })}
            </p>
          )}

          {sourceCoverageWarning && (
            <div className="rounded-lg border border-amber-300/70 bg-amber-50/70 dark:border-amber-500/30 dark:bg-amber-950/30 p-3 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <span>{sourceCoverageWarning}</span>
            </div>
          )}

          <div className="pt-1 flex items-center justify-between border-t border-[var(--color-border-default)]">
            <span className="text-[11px] text-[var(--color-text-muted)]">
              {L({
                pt: 'Ligado directamente à Smart Library',
                en: 'Directly connected to Smart Library',
                fr: 'Connecté directement à la Smart Library',
              })}
            </span>
            <button
              type="button"
              onClick={onNavigateImport}
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--color-action-primary)] hover:underline cursor-pointer whitespace-nowrap"
            >
              <Upload className="h-3 w-3" />
              <span>{L({ pt: 'Importar mais', en: 'Import more', fr: 'Importer plus' })}</span>
            </button>
          </div>
        </section>
      </div>

      {/* Etapa B — Observable Pedagogical Learning Objectives */}
      <section className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <p className="text-xs font-medium text-[var(--color-action-primary)]">
              {L({
                pt: '03. Objetivos pedagógicos observáveis',
                en: '03. Observable learning objectives',
                fr: '03. Objectifs pédagogiques observables',
              })}
            </p>
            <h2 className="text-base font-semibold text-[var(--color-text-primary)]">
              {L({
                pt: 'O que o estudante deverá compreender ou conseguir fazer',
                en: 'What learners should understand or be able to do',
                fr: 'Ce que l’apprenant devra comprendre ou savoir faire',
              })}
            </h2>
          </div>
          <Button
            size="sm"
            variant="secondary"
            disabled={!canRunAi}
            leftIcon={
              isSuggesting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )
            }
            onClick={onSuggestObjectives}
            className="shrink-0 whitespace-nowrap"
          >
            {isSuggesting
              ? L({
                  pt: 'A analisar fontes...',
                  en: 'Analyzing sources...',
                  fr: 'Analyse des sources...',
                })
              : L({
                  pt: 'Propor objetivos com IA',
                  en: 'Suggest objectives with AI',
                  fr: 'Proposer des objectifs avec l’IA',
                })}
          </Button>
        </div>

        {/* Detected concepts & gaps (unboxed editorial text) */}
        {detectedConcepts.length > 0 && (
          <div className="text-xs text-[var(--color-text-secondary)]">
            <span className="font-semibold text-[var(--color-text-primary)]">
              {L({
                pt: 'Conceitos detectados nas fontes: ',
                en: 'Concepts detected in sources: ',
                fr: 'Concepts détectés dans les sources : ',
              })}
            </span>
            <span>{detectedConcepts.join(' · ')}</span>
          </div>
        )}

        {sourceGaps.length > 0 && (
          <div className="rounded-lg border border-amber-300/60 bg-amber-50/60 dark:border-amber-500/30 dark:bg-amber-950/25 p-3 space-y-1">
            <p className="text-xs font-semibold text-amber-900 dark:text-amber-300">
              {L({
                pt: 'Lacunas identificadas nas fontes:',
                en: 'Gaps identified in the sources:',
                fr: 'Lacunes identifiées dans les sources :',
              })}
            </p>
            <ul className="list-disc pl-4 text-xs text-amber-800 dark:text-amber-200 space-y-0.5">
              {sourceGaps.map((gap, idx) => (
                <li key={idx}>{gap}</li>
              ))}
            </ul>
          </div>
        )}

        {/* Editable list of objectives */}
        <div className="space-y-2">
          {learningObjectives.length === 0 ? (
            <p className="text-xs text-[var(--color-text-muted)] py-2">
              {L({
                pt: 'Ainda sem objetivos definidos. Clique em "Propor objetivos com IA" ou adicione manualmente abaixo.',
                en: 'No objectives yet. Click "Suggest objectives with AI" or add one manually below.',
                fr: 'Aucun objectif défini. Cliquez sur « Proposer des objectifs avec l’IA » ou ajoutez-en un manuellement.',
              })}
            </p>
          ) : (
            learningObjectives.map((obj, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <span className="w-6 shrink-0 text-right font-mono text-xs text-[var(--color-text-muted)] tabular-nums">
                  {idx + 1}.
                </span>
                <input
                  type="text"
                  value={obj}
                  onChange={(e) => handleEditObjective(idx, e.target.value)}
                  aria-label={`${L({ pt: 'Objetivo', en: 'Objective', fr: 'Objectif' })} ${idx + 1}`}
                  className="flex-1 min-w-0 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3 py-1.5 text-sm text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleRemoveObjective(idx)}
                  aria-label={L({
                    pt: 'Remover objetivo',
                    en: 'Remove objective',
                    fr: 'Supprimer l’objectif',
                  })}
                  className="rounded-lg p-1.5 text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)] hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}

          <div className="flex items-center gap-2 pt-1">
            <input
              type="text"
              value={newObjective}
              onChange={(e) => setNewObjective(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddObjective();
                }
              }}
              placeholder={L({
                pt: 'Adicionar objetivo observável (ex: Comparar diferentes abordagens de gestão de risco)...',
                en: 'Add observable objective (e.g., Compare different risk management approaches)...',
                fr: 'Ajouter un objectif observable (ex. : Comparer différentes approches de gestion des risques)...',
              })}
              className="flex-1 min-w-0 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-3 py-2 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
            />
            <Button
              size="sm"
              variant="secondary"
              disabled={!newObjective.trim()}
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={handleAddObjective}
              className="shrink-0 whitespace-nowrap"
            >
              {L({ pt: 'Adicionar', en: 'Add', fr: 'Ajouter' })}
            </Button>
          </div>
        </div>

        {/* Primary Action Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--color-border-default)]">
          <div className="flex items-center gap-2 text-xs text-[var(--color-text-secondary)]">
            <FileText className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
            <span>
              {L({
                pt: 'A proposta gerada pela IA é sempre editável antes da aprovação final.',
                en: 'AI-generated proposals are always editable before final approval.',
                fr: 'La proposition générée par l’IA reste toujours modifiable avant validation finale.',
              })}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {hasExistingStructure && (
              <Button
                size="sm"
                variant="secondary"
                leftIcon={<Layers className="h-3.5 w-3.5" />}
                onClick={onGoToEditor}
                className="whitespace-nowrap"
              >
                {L({
                  pt: 'Abrir editor actual',
                  en: 'Open current editor',
                  fr: 'Ouvrir l’éditeur actuel',
                })}
              </Button>
            )}
            <Button
              size="md"
              variant="primary"
              disabled={!canRunAi}
              leftIcon={
                isGenerating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )
              }
              onClick={onGenerateCurriculum}
              className="whitespace-nowrap"
            >
              {isGenerating
                ? L({
                    pt: 'A estruturar currículo com IA...',
                    en: 'Structuring curriculum with AI...',
                    fr: 'Structuration du programme par l’IA...',
                  })
                : hasExistingStructure
                  ? L({
                      pt: 'Regenerar proposta com IA',
                      en: 'Regenerate AI proposal',
                      fr: 'Régénérer la proposition IA',
                    })
                  : L({
                      pt: 'Gerar proposta de currículo com IA',
                      en: 'Generate AI curriculum proposal',
                      fr: 'Générer une proposition de programme IA',
                    })}
            </Button>
          </div>
        </div>
      </section>

      {/* Progress Indicator during AI curriculum generation */}
      {isGenerating && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-[var(--color-action-primary)]/35 bg-[var(--color-action-primary)]/5 p-4 flex items-center gap-3"
        >
          <Loader2 className="h-5 w-5 animate-spin text-[var(--color-action-primary)] shrink-0" />
          <div className="text-xs space-y-0.5">
            <p className="font-semibold text-[var(--color-text-primary)]">
              {L({
                pt: 'A analisar documentos seleccionados e a desenhar a progressão pedagógica...',
                en: 'Analyzing selected documents and designing pedagogical progression...',
                fr: 'Analyse des documents sélectionnés et conception de la progression pédagogique...',
              })}
            </p>
            <p className="text-[var(--color-text-secondary)]">
              {L({
                pt: 'A identificar conceitos-chave, objetivos por módulo, lições fundamentadas e referências reais às páginas.',
                en: 'Identifying key concepts, module objectives, grounded lessons, and verified page references.',
                fr: 'Identification des concepts clés, objectifs par module, leçons fondées et références de pages vérifiées.',
              })}
            </p>
          </div>
        </div>
      )}

      {/* Subtle status confirmation when objectives already exist */}
      {!isGenerating && learningObjectives.length > 0 && sourceDocumentIds.length > 0 && (
        <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400">
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          <span>
            {L({
              pt: `${sourceDocumentIds.length} fonte(s) e ${learningObjectives.length} objetivo(s) prontos para gerar o currículo.`,
              en: `${sourceDocumentIds.length} source(s) and ${learningObjectives.length} objective(s) ready for curriculum generation.`,
              fr: `${sourceDocumentIds.length} source(s) et ${learningObjectives.length} objectif(s) prêts pour la génération du programme.`,
            })}
          </span>
        </div>
      )}
    </div>
  );
}
