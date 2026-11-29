import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  ExternalLink,
  FileText,
  GripVertical,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { Button } from '@/src/components/ui/Button';
import { formatNumber, pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
import type {
  CourseAudienceProfile,
  CourseDifficultyLevel,
  CourseLessonRecord,
  CourseModuleWithLessons,
  CourseStatus,
  LessonProgressRecord,
  LibraryDocument,
} from '@/src/types/contracts';

interface CourseCurriculumEditorProps {
  courseId: string | null;
  status: CourseStatus;
  title: string;
  description: string;
  topic: string;
  targetAudience: CourseAudienceProfile;
  difficultyLevel: CourseDifficultyLevel;
  learningObjectives: string[];
  sourceDocumentIds: string[];
  sourceGaps: string[];
  modules: CourseModuleWithLessons[];
  availableDocuments: LibraryDocument[];
  isGenerating: boolean;
  isSavingDraft: boolean;
  isApproving: boolean;
  saveError: string | null;
  approvedConfirmationId: string | null;
  onChangeTitle: (val: string) => void;
  onChangeDescription: (val: string) => void;
  onChangeObjectives: (next: string[]) => void;
  onChangeModules: (next: CourseModuleWithLessons[]) => void;
  onBackToConfig: () => void;
  onRegenerateAi: () => void;
  onSaveDraft: () => void;
  onApproveAndSave: () => void;
  onOpenSavedCourse: (courseId: string) => void;
  onOpenSourceDocument: (docId: string) => void;
  onRefineWithTutor: (prompt: string) => void;
  lessonProgressById?: Record<string, LessonProgressRecord>;
  onLaunchPractice?: (tab: 'flashcards' | 'quiz', moduleId: string, lessonId: string) => void;
}

function makeClientId(prefix: string): string {
  return `${prefix}_tmp_${Math.random().toString(36).slice(2, 10)}`;
}

function reindexModules(modules: CourseModuleWithLessons[]): CourseModuleWithLessons[] {
  return modules.map((mod, mIdx) => ({
    ...mod,
    orderIndex: mIdx,
    lessons: mod.lessons.map((les, lIdx) => ({
      ...les,
      moduleId: mod.id,
      orderIndex: lIdx,
    })),
  }));
}

export function CourseCurriculumEditor({
  courseId,
  status,
  title,
  description,
  topic,
  targetAudience,
  difficultyLevel,
  learningObjectives,
  sourceDocumentIds,
  sourceGaps,
  modules,
  availableDocuments,
  isGenerating,
  isSavingDraft,
  isApproving,
  saveError,
  approvedConfirmationId,
  onChangeTitle,
  onChangeDescription,
  onChangeObjectives,
  onChangeModules,
  onBackToConfig,
  onRegenerateAi,
  onSaveDraft,
  onApproveAndSave,
  onOpenSavedCourse,
  onOpenSourceDocument,
  onRefineWithTutor,
  lessonProgressById,
  onLaunchPractice,
}: CourseCurriculumEditorProps) {
  const { locale } = useApp();
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  const [expandedModuleIds, setExpandedModuleIds] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    if (modules[0]) initial[modules[0].id] = true;
    return initial;
  });
  const [auditSourcesOpen, setAuditSourcesOpen] = useState(false);
  const [newObjectiveDraft, setNewObjectiveDraft] = useState('');
  const [draggedModuleIndex, setDraggedModuleIndex] = useState<number | null>(null);
  const [draggedLesson, setDraggedLesson] = useState<{ moduleIdx: number; lessonIdx: number } | null>(
    null,
  );

  const sourceDocs = sourceDocumentIds
    .map((id) => availableDocuments.find((d) => d.id === id))
    .filter((d): d is LibraryDocument => Boolean(d));

  const totalLessons = modules.reduce((sum, m) => sum + m.lessons.length, 0);
  const totalMinutes = modules.reduce(
    (sum, m) =>
      sum + m.lessons.reduce((lSum, l) => lSum + (l.estimatedMinutes ?? 20), 0),
    0,
  );
  const totalHours = Math.max(0.5, Math.round((totalMinutes / 60) * 10) / 10);
  const totalCitations = modules.reduce(
    (sum, m) => sum + m.lessons.reduce((lSum, l) => lSum + l.sourceReferences.length, 0),
    0,
  );

  // Real-time Etapa E Validation Checklist
  const validationChecks = [
    {
      id: 'title',
      ok: title.trim().length >= 2,
      label: L({
        pt: 'Título do curso definido',
        en: 'Course title defined',
        fr: 'Titre du cours défini',
      }),
    },
    {
      id: 'objectives',
      ok: learningObjectives.filter((o) => o.trim().length > 0).length >= 1,
      label: L({
        pt: 'Pelo menos 1 objetivo de aprendizagem',
        en: 'At least 1 learning objective',
        fr: 'Au moins 1 objectif d’apprentissage',
      }),
    },
    {
      id: 'modules',
      ok: modules.length >= 1 && modules.every((m) => m.title.trim().length >= 2),
      label: L({
        pt: 'Pelo menos 1 módulo com título válido',
        en: 'At least 1 module with a valid title',
        fr: 'Au moins 1 module avec un titre valide',
      }),
    },
    {
      id: 'lessons',
      ok:
        totalLessons >= 1 &&
        modules.every(
          (m) => m.lessons.length >= 1 && m.lessons.every((l) => l.title.trim().length >= 2),
        ),
      label: L({
        pt: 'Cada módulo contém pelo menos 1 lição válida',
        en: 'Every module contains at least 1 valid lesson',
        fr: 'Chaque module contient au moins 1 leçon valide',
      }),
    },
    {
      id: 'sources',
      ok: sourceDocumentIds.length >= 1,
      label: L({
        pt: 'Fontes válidas associadas à Smart Library',
        en: 'Valid Smart Library sources attached',
        fr: 'Sources valides associées depuis la Smart Library',
      }),
    },
  ];
  const allChecksValid = validationChecks.every((c) => c.ok);

  const toggleModuleExpanded = (modId: string) => {
    setExpandedModuleIds((prev) => ({ ...prev, [modId]: !prev[modId] }));
  };

  // --- Module Mutations ---
  const handleAddModule = () => {
    const now = new Date().toISOString();
    const newModId = makeClientId('cmod');
    const newMod: CourseModuleWithLessons = {
      id: newModId,
      courseId: courseId ?? 'draft',
      title: L({
        pt: `Novo Módulo ${modules.length + 1}`,
        en: `New Module ${modules.length + 1}`,
        fr: `Nouveau Module ${modules.length + 1}`,
      }),
      description: L({
        pt: 'Descreva o foco pedagógico deste módulo.',
        en: 'Describe the pedagogical focus of this module.',
        fr: 'Décrivez l’orientation pédagogique de ce module.',
      }),
      objectives: [
        L({
          pt: 'Compreender e aplicar os conceitos centrais deste módulo.',
          en: 'Understand and apply the core concepts of this module.',
          fr: 'Comprendre et appliquer les concepts clés de ce module.',
        }),
      ],
      bloomFocus: L({ pt: 'Compreender & Aplicar', en: 'Understand & Apply', fr: 'Comprendre & Appliquer' }),
      estimatedMinutes: 30,
      orderIndex: modules.length,
      createdAt: now,
      updatedAt: now,
      lessons: [
        {
          id: makeClientId('cles'),
          moduleId: newModId,
          courseId: courseId ?? 'draft',
          title: L({ pt: 'Nova Lição', en: 'New Lesson', fr: 'Nouvelle Leçon' }),
          description: L({
            pt: 'Resumo da lição e conceitos a explorar.',
            en: 'Lesson summary and concepts to explore.',
            fr: 'Résumé de la leçon et concepts à explorer.',
          }),
          pedagogicalObjective: L({
            pt: 'Explicar o conceito principal desta lição.',
            en: 'Explain the primary concept of this lesson.',
            fr: 'Expliquer le concept principal de cette leçon.',
          }),
          keyConcepts: [],
          sourceReferences: sourceDocs[0]
            ? [{ documentId: sourceDocs[0].id, documentTitle: sourceDocs[0].title }]
            : [],
          estimatedMinutes: 20,
          orderIndex: 0,
          createdAt: now,
          updatedAt: now,
        },
      ],
    };
    onChangeModules(reindexModules([...modules, newMod]));
    setExpandedModuleIds((prev) => ({ ...prev, [newModId]: true }));
  };

  const handleUpdateModule = (modIdx: number, patch: Partial<CourseModuleWithLessons>) => {
    const next = modules.map((m, idx) => (idx === modIdx ? { ...m, ...patch } : m));
    onChangeModules(reindexModules(next));
  };

  const handleDeleteModule = (modIdx: number) => {
    const next = modules.filter((_, idx) => idx !== modIdx);
    onChangeModules(reindexModules(next));
  };

  const handleMoveModule = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= modules.length || fromIdx === toIdx) return;
    const next = [...modules];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    onChangeModules(reindexModules(next));
  };

  // --- Lesson Mutations ---
  const handleAddLesson = (modIdx: number) => {
    const targetMod = modules[modIdx];
    if (!targetMod) return;
    const now = new Date().toISOString();
    const newLesson: CourseLessonRecord = {
      id: makeClientId('cles'),
      moduleId: targetMod.id,
      courseId: courseId ?? 'draft',
      title: L({
        pt: `Lição ${modIdx + 1}.${targetMod.lessons.length + 1}`,
        en: `Lesson ${modIdx + 1}.${targetMod.lessons.length + 1}`,
        fr: `Leçon ${modIdx + 1}.${targetMod.lessons.length + 1}`,
      }),
      description: '',
      pedagogicalObjective: '',
      keyConcepts: [],
      sourceReferences: sourceDocs[0]
        ? [{ documentId: sourceDocs[0].id, documentTitle: sourceDocs[0].title }]
        : [],
      practicalActivity: '',
      estimatedMinutes: 20,
      orderIndex: targetMod.lessons.length,
      createdAt: now,
      updatedAt: now,
    };
    const next = modules.map((m, idx) =>
      idx === modIdx ? { ...m, lessons: [...m.lessons, newLesson] } : m,
    );
    onChangeModules(reindexModules(next));
    setExpandedModuleIds((prev) => ({ ...prev, [targetMod.id]: true }));
  };

  const handleUpdateLesson = (
    modIdx: number,
    lessonIdx: number,
    patch: Partial<CourseLessonRecord>,
  ) => {
    const next = modules.map((m, idx) => {
      if (idx !== modIdx) return m;
      return {
        ...m,
        lessons: m.lessons.map((l, lIdx) => (lIdx === lessonIdx ? { ...l, ...patch } : l)),
      };
    });
    onChangeModules(reindexModules(next));
  };

  const handleDeleteLesson = (modIdx: number, lessonIdx: number) => {
    const next = modules.map((m, idx) => {
      if (idx !== modIdx) return m;
      return {
        ...m,
        lessons: m.lessons.filter((_, lIdx) => lIdx !== lessonIdx),
      };
    });
    onChangeModules(reindexModules(next));
  };

  const handleMoveLesson = (modIdx: number, fromIdx: number, toIdx: number) => {
    const targetMod = modules[modIdx];
    if (!targetMod || toIdx < 0 || toIdx >= targetMod.lessons.length || fromIdx === toIdx) return;
    const nextLessons = [...targetMod.lessons];
    const [moved] = nextLessons.splice(fromIdx, 1);
    nextLessons.splice(toIdx, 0, moved);
    const next = modules.map((m, idx) => (idx === modIdx ? { ...m, lessons: nextLessons } : m));
    onChangeModules(reindexModules(next));
  };

  const difficultyLabel =
    difficultyLevel === 'beginner'
      ? L({ pt: 'Iniciante', en: 'Beginner', fr: 'Débutant' })
      : difficultyLevel === 'advanced'
        ? L({ pt: 'Avançado', en: 'Advanced', fr: 'Avancé' })
        : L({ pt: 'Intermédio', en: 'Intermediate', fr: 'Intermédiaire' });

  const audienceLabel =
    targetAudience === 'general_education'
      ? L({ pt: 'Ensino Geral', en: 'General Education', fr: 'Enseignement général' })
      : targetAudience === 'professional'
        ? L({ pt: 'Profissional', en: 'Professional', fr: 'Professionnel' })
        : targetAudience === 'autodidact'
          ? L({ pt: 'Autodidata', en: 'Self-Learner', fr: 'Autodidacte' })
          : L({ pt: 'Universitário', en: 'University', fr: 'Universitaire' });

  const statusLabel =
    status === 'approved'
      ? L({ pt: 'Curso aprovado e guardado', en: 'Approved & saved course', fr: 'Cours approuvé et enregistré' })
      : status === 'ready_for_review'
        ? L({ pt: 'Proposta IA — pronto para revisão', en: 'AI proposal — ready for review', fr: 'Proposition IA — prêt pour révision' })
        : L({ pt: 'Rascunho em edição', en: 'Draft in progress', fr: 'Brouillon en cours' });

  const busy = isGenerating || isSavingDraft || isApproving;

  return (
    <div className="space-y-5">
      {/* Confirmed Approval Banner (only shown AFTER server persistence succeeds) */}
      {approvedConfirmationId && (
        <div
          role="status"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-emerald-300/80 bg-emerald-50/90 dark:border-emerald-500/35 dark:bg-emerald-950/35 p-4"
        >
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400 mt-0.5" />
            <div className="text-xs leading-relaxed text-emerald-950 dark:text-emerald-100">
              <p className="font-semibold">
                {L({
                  pt: 'Curso aprovado e persistido com sucesso na base de dados!',
                  en: 'Course approved and persisted successfully to the database!',
                  fr: 'Cours approuvé et enregistré avec succès dans la base de données !',
                })}
              </p>
              <p className="mt-0.5 opacity-90">
                {L({
                  pt: 'A hierarquia completa (curso, módulos, lições e ordem) está guardada e pronta para ser reaberta a qualquer momento.',
                  en: 'The complete hierarchy (course, modules, lessons, and ordering) is persisted and ready to reopen anytime.',
                  fr: 'La hiérarchie complète (cours, modules, leçons et ordre) est enregistrée et prête à être rouverte à tout moment.',
                })}
              </p>
            </div>
          </div>
          <Button
            size="sm"
            variant="primary"
            leftIcon={<ExternalLink className="h-3.5 w-3.5" />}
            onClick={() => onOpenSavedCourse(approvedConfirmationId)}
            className="shrink-0 whitespace-nowrap"
          >
            {L({
              pt: 'Abrir curso guardado',
              en: 'Open saved course',
              fr: 'Ouvrir le cours enregistré',
            })}
          </Button>
        </div>
      )}

      {/* Persistence Error Banner (never drops user edits) */}
      {saveError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-300/80 bg-rose-50/90 dark:border-rose-500/35 dark:bg-rose-950/35 p-4 text-xs text-rose-900 dark:text-rose-200"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400 mt-0.5" />
          <div>
            <p className="font-semibold">
              {L({
                pt: 'Não foi possível guardar o curso',
                en: 'Could not save the course',
                fr: 'Impossible d’enregistrer le cours',
              })}
            </p>
            <p className="mt-0.5 opacity-90">{saveError}</p>
          </div>
        </div>
      )}

      {/* Clean Course Meta Header & Action Controls (Full-width, zero awkward wrapping) */}
      <section className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--color-text-muted)]">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`font-semibold ${
                status === 'approved'
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-[var(--color-action-primary)]'
              }`}
            >
              {statusLabel}
            </span>
            <span aria-hidden="true">·</span>
            <span>{audienceLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{difficultyLabel}</span>
            {topic && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[var(--color-text-secondary)]">{topic}</span>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={onBackToConfig}
            className="text-xs font-medium text-[var(--color-action-primary)] hover:underline cursor-pointer whitespace-nowrap"
          >
            {L({
              pt: 'Editar configuração e fontes',
              en: 'Edit configuration & sources',
              fr: 'Modifier configuration et sources',
            })}
          </button>
        </div>

        {/* Editable Course Title & Description */}
        <div className="space-y-2.5">
          <input
            type="text"
            value={title}
            onChange={(e) => onChangeTitle(e.target.value)}
            aria-label={L({ pt: 'Título do curso', en: 'Course title', fr: 'Titre du cours' })}
            placeholder={L({ pt: 'Título do curso...', en: 'Course title...', fr: 'Titre du cours...' })}
            className="w-full rounded-lg border border-transparent bg-transparent px-1 py-1 text-xl font-bold tracking-tight text-[var(--color-text-primary)] hover:border-[var(--color-border-default)] focus:border-[var(--color-action-primary)] focus:bg-[var(--color-bg-canvas)] focus:px-2.5 focus:outline-none transition-colors"
          />
          <textarea
            rows={2}
            value={description}
            onChange={(e) => onChangeDescription(e.target.value)}
            aria-label={L({ pt: 'Descrição do curso', en: 'Course description', fr: 'Description du cours' })}
            placeholder={L({
              pt: 'Descrição pedagógica do curso...',
              en: 'Pedagogical course description...',
              fr: 'Description pédagogique du cours...',
            })}
            className="w-full rounded-lg border border-transparent bg-transparent px-1 py-1 text-sm text-[var(--color-text-secondary)] hover:border-[var(--color-border-default)] focus:border-[var(--color-action-primary)] focus:bg-[var(--color-bg-canvas)] focus:px-2.5 focus:outline-none resize-y transition-colors"
          />
        </div>

        {/* Unboxed Tabular Metrics Row */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--color-text-secondary)] tabular-nums">
          <span>
            <strong className="text-[var(--color-text-primary)]">{formatNumber(locale, modules.length)}</strong>{' '}
            {L({ pt: 'módulos', en: 'modules', fr: 'modules' })}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="text-[var(--color-text-primary)]">{formatNumber(locale, totalLessons)}</strong>{' '}
            {L({ pt: 'lições', en: 'lessons', fr: 'leçons' })}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="text-[var(--color-text-primary)]">{formatNumber(locale, totalHours)}h</strong>{' '}
            {L({ pt: 'estimadas', en: 'estimated', fr: 'estimées' })}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="text-[var(--color-action-primary)]">{formatNumber(locale, sourceDocs.length)}</strong>{' '}
            {L({ pt: 'fontes vinculadas', en: 'linked sources', fr: 'sources liées' })}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            <strong className="text-[var(--color-text-primary)]">{formatNumber(locale, totalCitations)}</strong>{' '}
            {L({ pt: 'referências às fontes', en: 'source references', fr: 'références aux sources' })}
          </span>
        </div>

        {/* Action Toolbar — Single-Line Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--color-border-default)]">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={handleAddModule}
              disabled={busy}
              className="whitespace-nowrap"
            >
              {L({ pt: 'Adicionar módulo', en: 'Add module', fr: 'Ajouter un module' })}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              leftIcon={
                isGenerating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )
              }
              onClick={onRegenerateAi}
              disabled={busy}
              className="whitespace-nowrap"
            >
              {L({ pt: 'Regenerar IA', en: 'Regenerate AI', fr: 'Régénérer IA' })}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              leftIcon={
                isSavingDraft ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )
              }
              onClick={onSaveDraft}
              disabled={busy || title.trim().length < 2 || sourceDocumentIds.length === 0}
              className="whitespace-nowrap"
            >
              {L({ pt: 'Guardar rascunho', en: 'Save draft', fr: 'Enregistrer brouillon' })}
            </Button>
          </div>

          <Button
            size="sm"
            variant="primary"
            leftIcon={
              isApproving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5" />
              )
            }
            onClick={onApproveAndSave}
            disabled={busy || !allChecksValid}
            className="whitespace-nowrap"
          >
            {isApproving
              ? L({ pt: 'A aprovar e guardar...', en: 'Approving & saving...', fr: 'Approbation et enregistrement...' })
              : L({ pt: 'Aprovar e guardar curso', en: 'Approve & save course', fr: 'Approuver et enregistrer le cours' })}
          </Button>
        </div>
      </section>

      {/* RAG Grounding & Source Audit Strip */}
      <section className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="h-4 w-4 shrink-0 text-[var(--color-action-primary)] mt-0.5" />
            <div className="text-xs">
              <p className="font-medium text-[var(--color-text-primary)]">
                {L({
                  pt: `Estruturação pedagógica fundamentada em ${sourceDocs.length} fonte(s) da sua Smart Library. Este currículo é uma proposta editável antes da aprovação.`,
                  en: `Pedagogical structure grounded in ${sourceDocs.length} Smart Library source(s). This curriculum is an editable proposal until you approve it.`,
                  fr: `Structure pédagogique fondée sur ${sourceDocs.length} source(s) de votre Smart Library. Ce programme est une proposition modifiable jusqu’à votre approbation.`,
                })}
              </p>
              {sourceGaps.length > 0 && (
                <p className="mt-0.5 text-amber-700 dark:text-amber-400">
                  {L({
                    pt: `${sourceGaps.length} lacuna(s) assinalada(s) pela IA nas fontes.`,
                    en: `${sourceGaps.length} source gap(s) flagged by AI.`,
                    fr: `${sourceGaps.length} lacune(s) signalée(s) par l’IA dans les sources.`,
                  })}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setAuditSourcesOpen((v) => !v)}
            className="shrink-0 whitespace-nowrap rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--color-action-primary)] hover:bg-[var(--color-bg-canvas)] cursor-pointer"
          >
            {auditSourcesOpen
              ? L({ pt: 'Ocultar fontes', en: 'Hide sources', fr: 'Masquer les sources' })
              : L({ pt: 'Auditar fontes', en: 'Audit sources', fr: 'Auditer les sources' })}
          </button>
        </div>

        {auditSourcesOpen && (
          <div className="pt-3 border-t border-[var(--color-border-default)] space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {sourceDocs.map((doc) => (
                <button
                  key={doc.id}
                  type="button"
                  onClick={() => onOpenSourceDocument(doc.id)}
                  className="flex items-center justify-between gap-2 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 py-2 text-left hover:border-[var(--color-action-primary)] transition-colors cursor-pointer"
                >
                  <div className="min-w-0 flex items-center gap-2">
                    <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--color-action-primary)]" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[var(--color-text-primary)]">
                        {doc.title}
                      </p>
                      <p className="text-[11px] text-[var(--color-text-muted)] tabular-nums">
                        {doc.discipline} · {formatNumber(locale, doc.pageCount || 1)}{' '}
                        {L({ pt: 'pág.', en: 'pp.', fr: 'p.' })}
                      </p>
                    </div>
                  </div>
                  <BookOpen className="h-3.5 w-3.5 shrink-0 text-[var(--color-text-muted)]" />
                </button>
              ))}
            </div>
            {sourceGaps.length > 0 && (
              <div className="space-y-1 text-xs text-amber-800 dark:text-amber-300">
                <p className="font-semibold">
                  {L({
                    pt: 'Limitações / Lacunas identificadas nas fontes:',
                    en: 'Limitations / Gaps identified in sources:',
                    fr: 'Limites / Lacunes identifiées dans les sources :',
                  })}
                </p>
                <ul className="list-disc pl-4 space-y-0.5">
                  {sourceGaps.map((gap, idx) => (
                    <li key={idx}>{gap}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Course-Level Learning Objectives Inline Editor */}
      <section className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4 space-y-3">
        <h3 className="text-xs font-semibold text-[var(--color-text-primary)]">
          {L({
            pt: 'Objetivos de aprendizagem do curso',
            en: 'Course learning objectives',
            fr: 'Objectifs d’apprentissage du cours',
          })}
        </h3>
        <div className="space-y-1.5">
          {learningObjectives.map((obj, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <span className="w-5 text-right font-mono text-[11px] text-[var(--color-text-muted)] tabular-nums">
                {idx + 1}.
              </span>
              <input
                type="text"
                value={obj}
                onChange={(e) => {
                  const next = [...learningObjectives];
                  next[idx] = e.target.value;
                  onChangeObjectives(next);
                }}
                className="flex-1 min-w-0 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => onChangeObjectives(learningObjectives.filter((_, i) => i !== idx))}
                aria-label={L({ pt: 'Eliminar objetivo', en: 'Delete objective', fr: 'Supprimer objectif' })}
                className="p-1.5 rounded-lg text-[var(--color-text-muted)] hover:text-rose-600 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
          <div className="flex items-center gap-2 pt-1">
            <input
              type="text"
              value={newObjectiveDraft}
              onChange={(e) => setNewObjectiveDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && newObjectiveDraft.trim()) {
                  e.preventDefault();
                  onChangeObjectives([...learningObjectives, newObjectiveDraft.trim()]);
                  setNewObjectiveDraft('');
                }
              }}
              placeholder={L({
                pt: 'Novo objetivo de aprendizagem...',
                en: 'New learning objective...',
                fr: 'Nouvel objectif d’apprentissage...',
              })}
              className="flex-1 min-w-0 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
            />
            <Button
              size="sm"
              variant="secondary"
              disabled={!newObjectiveDraft.trim()}
              onClick={() => {
                if (!newObjectiveDraft.trim()) return;
                onChangeObjectives([...learningObjectives, newObjectiveDraft.trim()]);
                setNewObjectiveDraft('');
              }}
              className="whitespace-nowrap"
            >
              {L({ pt: 'Adicionar', en: 'Add', fr: 'Ajouter' })}
            </Button>
          </div>
        </div>
      </section>

      {/* Modules & Lessons Visual Curriculum Editor */}
      <section className="space-y-3" aria-label={L({ pt: 'Módulos do curso', en: 'Course modules', fr: 'Modules du cours' })}>
        {modules.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] p-8 text-center space-y-3">
            <p className="text-sm font-semibold text-[var(--color-text-primary)]">
              {L({
                pt: 'Ainda não existem módulos neste curso',
                en: 'No modules in this course yet',
                fr: 'Aucun module dans ce cours pour le moment',
              })}
            </p>
            <p className="text-xs text-[var(--color-text-secondary)]">
              {L({
                pt: 'Adicione um módulo manualmente ou volte à configuração para gerar o currículo com IA.',
                en: 'Add a module manually or return to configuration to generate a curriculum with AI.',
                fr: 'Ajoutez un module manuellement ou revenez à la configuration pour générer le programme par IA.',
              })}
            </p>
            <Button size="sm" variant="primary" leftIcon={<Plus className="h-3.5 w-3.5" />} onClick={handleAddModule}>
              {L({ pt: 'Adicionar primeiro módulo', en: 'Add first module', fr: 'Ajouter le premier module' })}
            </Button>
          </div>
        ) : (
          modules.map((mod, modIdx) => {
            const isExpanded = Boolean(expandedModuleIds[mod.id]);
            const modMinutes = mod.lessons.reduce((s, l) => s + (l.estimatedMinutes ?? 20), 0);
            const modNumber = String(modIdx + 1).padStart(2, '0');

            return (
              <article
                key={mod.id}
                draggable
                onDragStart={() => setDraggedModuleIndex(modIdx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (draggedModuleIndex !== null && draggedModuleIndex !== modIdx) {
                    handleMoveModule(draggedModuleIndex, modIdx);
                  }
                  setDraggedModuleIndex(null);
                }}
                onDragEnd={() => setDraggedModuleIndex(null)}
                className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] overflow-hidden transition-colors"
              >
                {/* Module Header Row */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3.5 bg-[var(--color-bg-subtle)]/60 border-b border-[var(--color-border-default)]">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
                      <GripVertical
                        className="h-4 w-4 text-[var(--color-text-muted)] cursor-grab"
                        aria-hidden="true"
                      />
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--color-bg-navy)] font-mono text-xs font-bold text-white tabular-nums">
                        {modNumber}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <input
                        type="text"
                        value={mod.title}
                        onChange={(e) => handleUpdateModule(modIdx, { title: e.target.value })}
                        aria-label={`${L({ pt: 'Título do módulo', en: 'Module title', fr: 'Titre du module' })} ${modIdx + 1}`}
                        className="w-full rounded-md border border-transparent bg-transparent px-1 py-0.5 text-sm font-bold text-[var(--color-text-primary)] hover:border-[var(--color-border-default)] focus:border-[var(--color-action-primary)] focus:bg-[var(--color-bg-surface)] focus:px-2 focus:outline-none"
                      />
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 px-1 text-[11px] text-[var(--color-text-muted)] tabular-nums">
                        <span>
                          {mod.lessons.length}{' '}
                          {mod.lessons.length === 1
                            ? L({ pt: 'lição', en: 'lesson', fr: 'leçon' })
                            : L({ pt: 'lições', en: 'lessons', fr: 'leçons' })}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{modMinutes} min</span>
                        {mod.bloomFocus && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Bloom: {mod.bloomFocus}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Accessible Reorder, Tutor Refine, Delete, Expand */}
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={modIdx === 0}
                      onClick={() => handleMoveModule(modIdx, modIdx - 1)}
                      aria-label={L({ pt: 'Mover módulo para cima', en: 'Move module up', fr: 'Déplacer le module vers le haut' })}
                      title={L({ pt: 'Mover módulo para cima', en: 'Move module up', fr: 'Déplacer le module vers le haut' })}
                      className="rounded-lg p-1.5 text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-surface)] disabled:opacity-35 cursor-pointer"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={modIdx === modules.length - 1}
                      onClick={() => handleMoveModule(modIdx, modIdx + 1)}
                      aria-label={L({ pt: 'Mover módulo para baixo', en: 'Move module down', fr: 'Déplacer le module vers le bas' })}
                      title={L({ pt: 'Mover módulo para baixo', en: 'Move module down', fr: 'Déplacer le module vers le bas' })}
                      className="rounded-lg p-1.5 text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-surface)] disabled:opacity-35 cursor-pointer"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onRefineWithTutor(
                          L({
                            pt: `Ajuda-me a refinar o Módulo ${modIdx + 1} ("${mod.title}") do curso "${title}". Quais melhorias pedagógicas, exemplos práticos ou critérios de avaliação sugeres com base nas fontes?`,
                            en: `Help me refine Module ${modIdx + 1} ("${mod.title}") of the course "${title}". What pedagogical improvements, practical examples, or assessment criteria do you suggest based on the sources?`,
                            fr: `Aide-moi à affiner le Module ${modIdx + 1} (« ${mod.title} ») du cours « ${title} ». Quelles améliorations pédagogiques, exemples pratiques ou critères d’évaluation suggères-tu à partir des sources ?`,
                          }),
                        )
                      }
                      aria-label={L({ pt: 'Refinar módulo com Tutor Kudu', en: 'Refine module with Tutor Kudu', fr: 'Affiner le module avec le Tuteur Kudu' })}
                      title={L({ pt: 'Refinar módulo com Tutor Kudu', en: 'Refine module with Tutor Kudu', fr: 'Affiner le module avec le Tuteur Kudu' })}
                      className="rounded-lg p-1.5 text-[var(--color-action-primary)] hover:bg-[var(--color-bg-surface)] cursor-pointer"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteModule(modIdx)}
                      aria-label={L({ pt: 'Eliminar módulo', en: 'Delete module', fr: 'Supprimer le module' })}
                      title={L({ pt: 'Eliminar módulo', en: 'Delete module', fr: 'Supprimer le module' })}
                      className="rounded-lg p-1.5 text-[var(--color-text-muted)] hover:bg-[var(--color-bg-surface)] hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleModuleExpanded(mod.id)}
                      aria-expanded={isExpanded}
                      aria-label={
                        isExpanded
                          ? L({ pt: 'Recolher módulo', en: 'Collapse module', fr: 'Replier le module' })
                          : L({ pt: 'Expandir módulo', en: 'Expand module', fr: 'Déplier le module' })
                      }
                      className="rounded-lg p-1.5 text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-surface)] cursor-pointer"
                    >
                      {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {/* Expanded Module Content & Lessons */}
                {isExpanded && (
                  <div className="p-4 space-y-4">
                    {/* Module Description & Specific Objectives */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pb-3 border-b border-[var(--color-border-default)]">
                      <div>
                        <label className="block text-[11px] font-medium text-[var(--color-text-muted)] mb-1">
                          {L({ pt: 'Descrição do módulo', en: 'Module description', fr: 'Description du module' })}
                        </label>
                        <textarea
                          rows={2}
                          value={mod.description}
                          onChange={(e) => handleUpdateModule(modIdx, { description: e.target.value })}
                          className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none resize-y"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-[var(--color-text-muted)] mb-1">
                          {L({
                            pt: 'Objetivos específicos do módulo (1 por linha)',
                            en: 'Specific module objectives (1 per line)',
                            fr: 'Objectifs spécifiques du module (1 par ligne)',
                          })}
                        </label>
                        <textarea
                          rows={2}
                          value={mod.objectives.join('\n')}
                          onChange={(e) =>
                            handleUpdateModule(modIdx, {
                              objectives: e.target.value.split('\n').map((s) => s.trimStart()),
                            })
                          }
                          className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none resize-y"
                        />
                      </div>
                    </div>

                    {/* Lessons List inside Module */}
                    <div className="divide-y divide-[var(--color-border-default)]">
                      {mod.lessons.map((lesson, lessonIdx) => (
                        <div
                          key={lesson.id}
                          draggable
                          onDragStart={(e) => {
                            e.stopPropagation();
                            setDraggedLesson({ moduleIdx: modIdx, lessonIdx });
                          }}
                          onDragOver={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                          }}
                          onDrop={(e) => {
                            e.stopPropagation();
                            if (
                              draggedLesson &&
                              draggedLesson.moduleIdx === modIdx &&
                              draggedLesson.lessonIdx !== lessonIdx
                            ) {
                              handleMoveLesson(modIdx, draggedLesson.lessonIdx, lessonIdx);
                            }
                            setDraggedLesson(null);
                          }}
                          onDragEnd={() => setDraggedLesson(null)}
                          className="py-4 first:pt-1 last:pb-1 space-y-2.5"
                        >
                          {/* Lesson Header */}
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <span className="font-mono text-xs font-semibold text-[var(--color-action-primary)] tabular-nums shrink-0">
                                {modIdx + 1}.{lessonIdx + 1}
                              </span>
                              <input
                                type="text"
                                value={lesson.title}
                                onChange={(e) =>
                                  handleUpdateLesson(modIdx, lessonIdx, { title: e.target.value })
                                }
                                aria-label={`${L({ pt: 'Título da lição', en: 'Lesson title', fr: 'Titre de la leçon' })} ${modIdx + 1}.${lessonIdx + 1}`}
                                className="flex-1 min-w-0 rounded-md border border-transparent bg-transparent px-1.5 py-0.5 text-sm font-semibold text-[var(--color-text-primary)] hover:border-[var(--color-border-default)] focus:border-[var(--color-action-primary)] focus:bg-[var(--color-bg-canvas)] focus:outline-none"
                              />
                            </div>
                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                disabled={lessonIdx === 0}
                                onClick={() => handleMoveLesson(modIdx, lessonIdx, lessonIdx - 1)}
                                aria-label={L({ pt: 'Mover lição para cima', en: 'Move lesson up', fr: 'Monter la leçon' })}
                                className="rounded p-1 text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] disabled:opacity-35 cursor-pointer"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={lessonIdx === mod.lessons.length - 1}
                                onClick={() => handleMoveLesson(modIdx, lessonIdx, lessonIdx + 1)}
                                aria-label={L({ pt: 'Mover lição para baixo', en: 'Move lesson down', fr: 'Descendre la leçon' })}
                                className="rounded p-1 text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] disabled:opacity-35 cursor-pointer"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteLesson(modIdx, lessonIdx)}
                                aria-label={L({ pt: 'Eliminar lição', en: 'Delete lesson', fr: 'Supprimer la leçon' })}
                                className="rounded p-1 text-[var(--color-text-muted)] hover:text-rose-600 cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Pedagogical Objective */}
                          <div className="pl-7 space-y-2">
                            <div>
                              <label className="block text-[11px] font-medium text-[var(--color-text-muted)] mb-0.5">
                                {L({
                                  pt: 'Objetivo pedagógico',
                                  en: 'Pedagogical objective',
                                  fr: 'Objectif pédagogique',
                                })}
                              </label>
                              <input
                                type="text"
                                value={lesson.pedagogicalObjective}
                                onChange={(e) =>
                                  handleUpdateLesson(modIdx, lessonIdx, {
                                    pedagogicalObjective: e.target.value,
                                  })
                                }
                                placeholder={L({
                                  pt: 'O que o estudante conseguirá demonstrar após esta lição...',
                                  en: 'What learners will demonstrate after this lesson...',
                                  fr: 'Ce que l’apprenant saura démontrer après cette leçon...',
                                })}
                                className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                              />
                            </div>

                            {/* Lesson Description */}
                            <div>
                              <label className="block text-[11px] font-medium text-[var(--color-text-muted)] mb-0.5">
                                {L({
                                  pt: 'Descrição e conteúdos',
                                  en: 'Description & content',
                                  fr: 'Description et contenu',
                                })}
                              </label>
                              <textarea
                                rows={2}
                                value={lesson.description}
                                onChange={(e) =>
                                  handleUpdateLesson(modIdx, lessonIdx, {
                                    description: e.target.value,
                                  })
                                }
                                className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-2.5 py-1.5 text-xs leading-relaxed text-[var(--color-text-secondary)] focus:border-[var(--color-action-primary)] focus:text-[var(--color-text-primary)] focus:outline-none resize-y"
                              />
                            </div>

                            {/* Key Concepts & Practical Activity */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                              <div>
                                <label className="block text-[11px] font-medium text-[var(--color-text-muted)] mb-0.5">
                                  {L({
                                    pt: 'Conceitos principais (separados por vírgula)',
                                    en: 'Key concepts (comma-separated)',
                                    fr: 'Concepts clés (séparés par des virgules)',
                                  })}
                                </label>
                                <input
                                  type="text"
                                  value={lesson.keyConcepts.join(', ')}
                                  onChange={(e) =>
                                    handleUpdateLesson(modIdx, lessonIdx, {
                                      keyConcepts: e.target.value
                                        .split(',')
                                        .map((c) => c.trim())
                                        .filter(Boolean),
                                    })
                                  }
                                  className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                                />
                              </div>

                              <div>
                                <label className="block text-[11px] font-medium text-[var(--color-text-muted)] mb-0.5">
                                  {L({
                                    pt: 'Atividade prática sugerida (opcional)',
                                    en: 'Suggested practical activity (optional)',
                                    fr: 'Activité pratique suggérée (optionnel)',
                                  })}
                                </label>
                                <input
                                  type="text"
                                  value={lesson.practicalActivity ?? ''}
                                  onChange={(e) =>
                                    handleUpdateLesson(modIdx, lessonIdx, {
                                      practicalActivity: e.target.value,
                                    })
                                  }
                                  className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                                />
                              </div>
                            </div>

                            {/* Grounded Source References (clickable links to Reader) */}
                            {lesson.sourceReferences.length > 0 && (
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1 text-[11px]">
                                <span className="font-medium text-[var(--color-text-muted)]">
                                  {L({ pt: 'Fontes:', en: 'Sources:', fr: 'Sources :' })}
                                </span>
                                {lesson.sourceReferences.map((ref, rIdx) => (
                                  <button
                                    key={`${ref.documentId}-${rIdx}`}
                                    type="button"
                                    onClick={() => onOpenSourceDocument(ref.documentId)}
                                    className="inline-flex items-center gap-1 font-medium text-[var(--color-action-primary)] hover:underline cursor-pointer"
                                  >
                                    <Link2 className="h-3 w-3 shrink-0" />
                                    <span>
                                      {ref.documentTitle}
                                      {ref.pageNumbers && ref.pageNumbers.length > 0
                                        ? ` (p. ${ref.pageNumbers.join(', ')})`
                                        : ''}
                                    </span>
                                  </button>
                                ))}
                              </div>
                            )}

                            {/* Sprint S10 Active Learning Integration: Per-Lesson Progress & Direct Flashcards/Quiz Launch */}
                            {courseId && !lesson.id.includes('_tmp_') && onLaunchPractice && (
                              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 mt-1 border-t border-[var(--color-border-default)]/70">
                                {(() => {
                                  const prog = lessonProgressById?.[lesson.id];
                                  return (
                                    <div className="flex items-center gap-2 text-[11px] text-[var(--color-text-muted)]">
                                      <span className="font-semibold text-[var(--color-text-secondary)]">
                                        {L({ pt: 'Prática:', en: 'Practice:', fr: 'Pratique :' })}
                                      </span>
                                      {prog && prog.totalRequiredExercises > 0 ? (
                                        <>
                                          <span className="font-mono font-bold tabular-nums text-[var(--color-text-primary)]">
                                            {Math.round(prog.progressPercent)}%
                                          </span>
                                          <span>
                                            · {prog.requiredExercisesCompleted}/{prog.totalRequiredExercises}{' '}
                                            {L({ pt: 'concluídas', en: 'completed', fr: 'terminées' })}
                                          </span>
                                        </>
                                      ) : (
                                        <span>
                                          {L({
                                            pt: 'Sem atividades obrigatórias ainda',
                                            en: 'No required activities yet',
                                            fr: 'Aucune activité requise',
                                          })}
                                        </span>
                                      )}
                                    </div>
                                  );
                                })()}

                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => onLaunchPractice('flashcards', mod.id, lesson.id)}
                                    className="inline-flex items-center gap-1 rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2 py-1 text-[11px] font-semibold text-[var(--color-text-primary)] hover:border-[var(--color-action-primary)] hover:text-[var(--color-action-primary)] transition-colors cursor-pointer whitespace-nowrap"
                                  >
                                    <Sparkles className="h-3 w-3 text-[var(--color-action-primary)]" />
                                    <span>{L({ pt: 'Flashcards', en: 'Flashcards', fr: 'Flashcards' })}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onLaunchPractice('quiz', mod.id, lesson.id)}
                                    className="inline-flex items-center gap-1 rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-2 py-1 text-[11px] font-semibold text-[var(--color-text-primary)] hover:border-[var(--color-action-primary)] hover:text-[var(--color-action-primary)] transition-colors cursor-pointer whitespace-nowrap"
                                  >
                                    <ClipboardCheck className="h-3 w-3 text-[var(--color-action-primary)]" />
                                    <span>{L({ pt: 'Quiz', en: 'Quiz', fr: 'Quiz' })}</span>
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Add Lesson CTA */}
                    <button
                      type="button"
                      onClick={() => handleAddLesson(modIdx)}
                      className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)]/50 py-2 text-xs font-medium text-[var(--color-action-primary)] hover:bg-[var(--color-bg-subtle)] transition-colors cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>
                        {L({
                          pt: `Adicionar lição ao Módulo ${modIdx + 1}`,
                          en: `Add lesson to Module ${modIdx + 1}`,
                          fr: `Ajouter une leçon au Module ${modIdx + 1}`,
                        })}
                      </span>
                    </button>
                  </div>
                )}
              </article>
            );
          })
        )}
      </section>

      {/* Etapa E — Pre-Approval Validation Checklist & Final Approval Card */}
      <section className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 space-y-4">
        <div className="flex items-start gap-2.5">
          <ClipboardCheck className="h-4 w-4 shrink-0 text-[var(--color-action-primary)] mt-0.5" />
          <div className="space-y-0.5">
            <h3 className="text-sm font-semibold text-[var(--color-text-primary)]">
              {L({
                pt: 'Revisão e aprovação final do curso',
                en: 'Final course review & approval',
                fr: 'Révision et approbation finale du cours',
              })}
            </h3>
            <p className="text-xs text-[var(--color-text-secondary)]">
              {L({
                pt: 'A aprovação pertence ao utilizador. Confirme todos os requisitos abaixo para guardar o curso nas tabelas courses, course_modules e course_lessons.',
                en: 'Approval belongs to you. Verify every requirement below to persist the course across courses, course_modules, and course_lessons.',
                fr: 'L’approbation vous appartient. Vérifiez chaque critère ci-dessous pour enregistrer le cours dans courses, course_modules et course_lessons.',
              })}
            </p>
          </div>
        </div>

        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {validationChecks.map((check) => (
            <li
              key={check.id}
              className={`flex items-center gap-2 text-xs ${
                check.ok
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'text-amber-700 dark:text-amber-400'
              }`}
            >
              {check.ok ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              )}
              <span>{check.label}</span>
            </li>
          ))}
        </ul>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-[var(--color-border-default)]">
          <Button
            size="sm"
            variant="secondary"
            disabled={busy || title.trim().length < 2 || sourceDocumentIds.length === 0}
            leftIcon={
              isSavingDraft ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )
            }
            onClick={onSaveDraft}
            className="whitespace-nowrap"
          >
            {L({ pt: 'Guardar como rascunho', en: 'Save as draft', fr: 'Enregistrer comme brouillon' })}
          </Button>
          <Button
            size="md"
            variant="primary"
            disabled={busy || !allChecksValid}
            leftIcon={
              isApproving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <ShieldCheck className="h-4 w-4" />
              )
            }
            onClick={onApproveAndSave}
            className="whitespace-nowrap"
          >
            {isApproving
              ? L({ pt: 'A aprovar e guardar...', en: 'Approving & saving...', fr: 'Approbation et enregistrement...' })
              : L({ pt: 'Aprovar e guardar curso', en: 'Approve & save course', fr: 'Approuver et enregistrer le cours' })}
          </Button>
        </div>
      </section>
    </div>
  );
}
