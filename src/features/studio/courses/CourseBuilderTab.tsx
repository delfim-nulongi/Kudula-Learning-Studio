import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  FolderOpen,
  GraduationCap,
  Layers,
  Loader2,
  Plus,
  Trash2,
} from 'lucide-react';
import { Button } from '@/src/components/ui/Button';
import { kudulaApi, KudulaApiError } from '@/src/lib/api/client';
import { formatDate, formatNumber, pickLocale } from '@/src/lib/i18n';
import { emitKuduEvent } from '@/src/lib/kudu/kuduEventBus';
import { useApp } from '@/src/stores/appContext';
import type {
  CourseAudienceProfile,
  CourseDetail,
  CourseDifficultyLevel,
  CourseModuleWithLessons,
  CourseStatus,
  CourseSummary,
  LessonProgressRecord,
  LibraryDocument,
  SaveCoursePayload,
  UserProfile,
} from '@/src/types/contracts';
import { CourseConfigStage } from './CourseConfigStage';
import { CourseCurriculumEditor } from './CourseCurriculumEditor';

interface CourseBuilderTabProps {
  workspaceId: string;
  availableDocuments: LibraryDocument[];
  linkedDocumentIds: string[];
  user: UserProfile | null;
  onOpenSourceDocument: (docId: string) => void;
  onRefineWithTutor: (prompt: string) => void;
  onNavigateImport: () => void;
  onCourseListChanged?: (count: number) => void;
}

type BuilderStep = 'configure' | 'editor';

/**
 * SCR-24 — Courses / AI Course Builder Básico (Sprint S9)
 * End-to-end pedagogical course structuring workflow:
 * Etapa A (Config & Sources) -> Etapa B (Learning Objectives) -> Etapa C (AI Generation)
 * -> Etapa D (Visual Manual Editor) -> Etapa E (Approval & 3-table Persistence)
 */
export function CourseBuilderTab({
  workspaceId,
  availableDocuments,
  linkedDocumentIds,
  user,
  onOpenSourceDocument,
  onRefineWithTutor,
  onNavigateImport,
  onCourseListChanged,
}: CourseBuilderTabProps) {
  const { locale, pushToast, openPracticeTab } = useApp();
  const L = useCallback(
    <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map),
    [locale],
  );

  // Saved courses list
  const [savedCourses, setSavedCourses] = useState<CourseSummary[]>([]);
  const [loadingCourses, setLoadingCourses] = useState(true);
  const [coursesDrawerOpen, setCoursesDrawerOpen] = useState(false);
  const [loadingCourseId, setLoadingCourseId] = useState<string | null>(null);
  const [deletingCourseId, setDeletingCourseId] = useState<string | null>(null);

  // Active builder state
  const [step, setStep] = useState<BuilderStep>('configure');
  const [persistedCourseId, setPersistedCourseId] = useState<string | null>(null);
  const [status, setStatus] = useState<CourseStatus>('draft');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [topic, setTopic] = useState('');
  const [targetAudience, setTargetAudience] = useState<CourseAudienceProfile>(
    user?.profileType ?? 'university',
  );
  const [difficultyLevel, setDifficultyLevel] = useState<CourseDifficultyLevel>('intermediate');
  const [learningObjectives, setLearningObjectives] = useState<string[]>([]);
  const [sourceDocumentIds, setSourceDocumentIds] = useState<string[]>(() =>
    linkedDocumentIds.filter((id) =>
      availableDocuments.some((d) => d.id === id && d.status === 'ready'),
    ),
  );
  const [detectedConcepts, setDetectedConcepts] = useState<string[]>([]);
  const [sourceGaps, setSourceGaps] = useState<string[]>([]);
  const [sourceCoverageWarning, setSourceCoverageWarning] = useState<string | null>(null);
  const [modelUsed, setModelUsed] = useState<string | undefined>(undefined);
  const [modules, setModules] = useState<CourseModuleWithLessons[]>([]);

  // Operation busy & error states (prevent duplicate clicks & never lose manual edits)
  const [isSuggesting, setIsSuggesting] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [isApproving, setIsApproving] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [approvedConfirmationId, setApprovedConfirmationId] = useState<string | null>(null);
  const [lessonProgressById, setLessonProgressById] = useState<
    Record<string, LessonProgressRecord>
  >({});

  useEffect(() => {
    if (!persistedCourseId) {
      setLessonProgressById({});
      return;
    }
    let cancelled = false;
    kudulaApi
      .getCourseProgress(persistedCourseId)
      .then((res) => {
        if (cancelled) return;
        const map: Record<string, LessonProgressRecord> = {};
        for (const p of res.data.lessons) {
          map[p.lessonId] = p;
        }
        setLessonProgressById(map);
        if (
          res.data.lessons.length > 0 &&
          res.data.lessons.every((p) => p.status === 'completed')
        ) {
          emitKuduEvent({
            type: 'course_completed',
            source: 'CourseBuilderTab',
            confirmed: true,
          });
        }
      })
      .catch(() => {
        if (!cancelled) setLessonProgressById({});
      });
    return () => {
      cancelled = true;
    };
  }, [persistedCourseId]);

  const loadSavedCourses = useCallback(async () => {
    setLoadingCourses(true);
    try {
      const res = await kudulaApi.listCourses();
      setSavedCourses(res.data);
      onCourseListChanged?.(res.data.length);
    } catch {
      // Keep UI interactive even if list refresh fails transiently
    } finally {
      setLoadingCourses(false);
    }
  }, [onCourseListChanged]);

  useEffect(() => {
    void loadSavedCourses();
  }, [loadSavedCourses]);

  // Seed default sources from Studio linked documents if user hasn't chosen any yet
  useEffect(() => {
    if (persistedCourseId || sourceDocumentIds.length > 0) return;
    const readyLinked = linkedDocumentIds.filter((id) =>
      availableDocuments.some((d) => d.id === id && d.status === 'ready'),
    );
    if (readyLinked.length > 0) {
      setSourceDocumentIds(readyLinked);
    }
  }, [linkedDocumentIds, availableDocuments, persistedCourseId, sourceDocumentIds.length]);

  const hydrateFromCourseDetail = useCallback((detail: CourseDetail, isPersisted: boolean) => {
    setPersistedCourseId(isPersisted ? detail.course.id : null);
    setStatus(detail.course.status);
    setTitle(detail.course.title);
    setDescription(detail.course.description);
    setTopic(detail.course.topic);
    setTargetAudience(detail.course.targetAudience);
    setDifficultyLevel(detail.course.difficultyLevel);
    setLearningObjectives(detail.course.learningObjectives);
    setSourceDocumentIds(detail.course.sourceDocumentIds);
    setSourceGaps(detail.course.sourceGaps);
    setModelUsed(detail.course.modelUsed);
    setModules(detail.modules);
    setAiError(null);
    setSaveError(null);
  }, []);

  const handleStartNewCourse = () => {
    setPersistedCourseId(null);
    setStatus('draft');
    setTitle('');
    setDescription('');
    setTopic('');
    setTargetAudience(user?.profileType ?? 'university');
    setDifficultyLevel('intermediate');
    setLearningObjectives([]);
    setDetectedConcepts([]);
    setSourceGaps([]);
    setSourceCoverageWarning(null);
    setModelUsed(undefined);
    setModules([]);
    setAiError(null);
    setSaveError(null);
    setApprovedConfirmationId(null);
    setSourceDocumentIds(
      linkedDocumentIds.filter((id) =>
        availableDocuments.some((d) => d.id === id && d.status === 'ready'),
      ),
    );
    setStep('configure');
    setCoursesDrawerOpen(false);
  };

  const handleOpenCourse = async (courseId: string) => {
    setLoadingCourseId(courseId);
    setSaveError(null);
    try {
      const res = await kudulaApi.getCourse(courseId);
      hydrateFromCourseDetail(res.data, true);
      setApprovedConfirmationId(null);
      setStep(res.data.modules.length > 0 ? 'editor' : 'configure');
      setCoursesDrawerOpen(false);
      pushToast({
        tone: 'info',
        title: L({
          pt: 'Curso carregado',
          en: 'Course loaded',
          fr: 'Cours chargé',
        }),
        description: res.data.course.title,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Não foi possível abrir o curso',
          en: 'Could not open course',
          fr: 'Impossible d’ouvrir le cours',
        }),
        description: err instanceof KudulaApiError ? err.problem.detail : undefined,
      });
    } finally {
      setLoadingCourseId(null);
    }
  };

  const handleDeleteCourse = async (courseId: string) => {
    setDeletingCourseId(courseId);
    try {
      await kudulaApi.deleteCourse(courseId);
      setSavedCourses((prev) => {
        const next = prev.filter((c) => c.id !== courseId);
        onCourseListChanged?.(next.length);
        return next;
      });
      if (persistedCourseId === courseId) {
        handleStartNewCourse();
      }
      pushToast({
        tone: 'success',
        title: L({
          pt: 'Curso eliminado',
          en: 'Course deleted',
          fr: 'Cours supprimé',
        }),
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Erro ao eliminar curso',
          en: 'Failed to delete course',
          fr: 'Erreur lors de la suppression du cours',
        }),
        description: err instanceof KudulaApiError ? err.problem.detail : undefined,
      });
    } finally {
      setDeletingCourseId(null);
    }
  };

  const handleSuggestObjectives = async () => {
    if (isSuggesting || isGenerating || sourceDocumentIds.length === 0) return;
    setIsSuggesting(true);
    setAiError(null);
    try {
      const res = await kudulaApi.suggestCourseObjectives({
        sourceDocumentIds,
        title: title.trim() || undefined,
        description: description.trim() || undefined,
        topic: topic.trim() || undefined,
        targetAudience,
        difficultyLevel,
      });
      if (!title.trim()) setTitle(res.data.suggestedTitle);
      if (!description.trim()) setDescription(res.data.suggestedDescription);
      if (!topic.trim()) setTopic(res.data.suggestedTopic);
      setLearningObjectives(res.data.learningObjectives);
      setDetectedConcepts(res.data.detectedConcepts);
      setSourceGaps(res.data.sourceGaps);
      setSourceCoverageWarning(res.data.sourceCoverageWarning ?? null);
      setModelUsed(res.data.modelUsed);
      pushToast({
        tone: 'success',
        title: L({
          pt: 'Objetivos pedagógicos propostos',
          en: 'Learning objectives suggested',
          fr: 'Objectifs pédagogiques proposés',
        }),
        description: L({
          pt: 'Reveja ou edite os objetivos antes de gerar a estrutura de módulos e lições.',
          en: 'Review or edit the objectives before generating modules and lessons.',
          fr: 'Vérifiez ou modifiez les objectifs avant de générer les modules et les leçons.',
        }),
      });
    } catch (err) {
      const msg =
        err instanceof KudulaApiError
          ? err.problem.detail
          : L({
              pt: 'O serviço de IA não conseguiu analisar as fontes neste momento.',
              en: 'The AI service could not analyze the sources right now.',
              fr: 'Le service d’IA n’a pas pu analyser les sources pour le moment.',
            });
      setAiError(msg);
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Falha ao sugerir objetivos',
          en: 'Failed to suggest objectives',
          fr: 'Échec de la suggestion d’objectifs',
        }),
        description: msg,
      });
    } finally {
      setIsSuggesting(false);
    }
  };

  const handleGenerateCurriculum = async () => {
    if (isGenerating || isSuggesting || sourceDocumentIds.length === 0) return;
    setIsGenerating(true);
    setAiError(null);
    setSaveError(null);
    setApprovedConfirmationId(null);
    try {
      const res = await kudulaApi.generateCourse({
        workspaceId,
        sourceDocumentIds,
        title: title.trim() || undefined,
        description: description.trim() || undefined,
        topic: topic.trim() || undefined,
        targetAudience,
        difficultyLevel,
        learningObjectives: learningObjectives.map((o) => o.trim()).filter(Boolean),
      });
      // Keep persistedCourseId if user is regenerating an already-saved course, otherwise stay unpersisted draft
      const wasPersistedId = persistedCourseId;
      hydrateFromCourseDetail(res.data.proposal, Boolean(wasPersistedId));
      if (wasPersistedId) {
        setPersistedCourseId(wasPersistedId);
      }
      setStatus('ready_for_review');
      setSourceCoverageWarning(res.data.sourceCoverageWarning ?? null);
      setStep('editor');
      pushToast({
        tone: 'success',
        title: L({
          pt: 'Proposta de currículo pronta para revisão',
          en: 'Curriculum proposal ready for review',
          fr: 'Proposition de programme prête pour révision',
        }),
        description: L({
          pt: `${res.data.proposal.modules.length} módulos estruturados pela IA. Edite livremente antes de aprovar.`,
          en: `${res.data.proposal.modules.length} modules structured by AI. Edit freely before approving.`,
          fr: `${res.data.proposal.modules.length} modules structurés par l’IA. Modifiez librement avant d’approuver.`,
        }),
      });
    } catch (err) {
      const msg =
        err instanceof KudulaApiError
          ? err.problem.detail
          : L({
              pt: 'Não foi possível gerar o currículo. Os seus dados actuais foram preservados.',
              en: 'Could not generate curriculum. Your current inputs were preserved.',
              fr: 'Impossible de générer le programme. Vos saisies actuelles ont été préservées.',
            });
      setAiError(msg);
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Falha na geração do currículo',
          en: 'Curriculum generation failed',
          fr: 'Échec de la génération du programme',
        }),
        description: msg,
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const buildSavePayload = (
    targetStatus: Exclude<CourseStatus, 'generating'>,
  ): SaveCoursePayload => ({
    workspaceId,
    title: title.trim(),
    description: description.trim(),
    topic: topic.trim() || title.trim(),
    targetAudience,
    difficultyLevel,
    learningObjectives: learningObjectives.map((o) => o.trim()).filter(Boolean),
    sourceDocumentIds,
    sourceGaps,
    status: targetStatus,
    locale,
    modelUsed,
    modules: modules.map((mod) => ({
      id: mod.id.startsWith('cmod_tmp_') ? undefined : mod.id,
      title: mod.title.trim(),
      description: mod.description.trim(),
      objectives: mod.objectives.map((o) => o.trim()).filter(Boolean),
      bloomFocus: mod.bloomFocus?.trim() || undefined,
      estimatedMinutes: mod.estimatedMinutes,
      lessons: mod.lessons.map((les) => ({
        id: les.id.startsWith('cles_tmp_') ? undefined : les.id,
        title: les.title.trim(),
        description: les.description.trim(),
        pedagogicalObjective: les.pedagogicalObjective.trim(),
        keyConcepts: les.keyConcepts.map((c) => c.trim()).filter(Boolean),
        sourceReferences: les.sourceReferences,
        practicalActivity: les.practicalActivity?.trim() || undefined,
        estimatedMinutes: les.estimatedMinutes,
      })),
    })),
  });

  const handleSaveDraft = async () => {
    if (isSavingDraft || isApproving) return;
    setIsSavingDraft(true);
    setSaveError(null);
    try {
      const payload = buildSavePayload(modules.length > 0 ? 'ready_for_review' : 'draft');
      const res = persistedCourseId
        ? await kudulaApi.updateCourse(persistedCourseId, payload)
        : await kudulaApi.createCourse(payload);
      hydrateFromCourseDetail(res.data, true);
      await loadSavedCourses();
      pushToast({
        tone: 'success',
        title: L({
          pt: 'Rascunho do curso guardado',
          en: 'Course draft saved',
          fr: 'Brouillon du cours enregistré',
        }),
        description: res.data.course.title,
      });
    } catch (err) {
      const msg =
        err instanceof KudulaApiError
          ? err.problem.detail
          : L({
              pt: 'Não foi possível guardar o rascunho. As suas alterações continuam no editor.',
              en: 'Could not save draft. Your edits remain in the editor.',
              fr: 'Impossible d’enregistrer le brouillon. Vos modifications restent dans l’éditeur.',
            });
      setSaveError(msg);
      pushToast({
        tone: 'error',
        title: L({ pt: 'Erro ao guardar rascunho', en: 'Failed to save draft', fr: 'Échec de sauvegarde' }),
        description: msg,
      });
    } finally {
      setIsSavingDraft(false);
    }
  };

  const handleApproveAndSave = async () => {
    if (isApproving || isSavingDraft) return;
    setIsApproving(true);
    setSaveError(null);
    setApprovedConfirmationId(null);
    try {
      const payload = buildSavePayload('approved');
      const res = persistedCourseId
        ? await kudulaApi.approveCourse(persistedCourseId, payload)
        : await kudulaApi.createCourse(payload);
      // Confirm success ONLY after backend persistence succeeds
      hydrateFromCourseDetail(res.data, true);
      setApprovedConfirmationId(res.data.course.id);
      await loadSavedCourses();
      emitKuduEvent({
        type: 'learning_milestone_reached',
        source: 'CourseBuilderTab:approve',
        confirmed: true,
      });
      pushToast({
        tone: 'success',
        title: L({
          pt: 'Curso aprovado e guardado!',
          en: 'Course approved and saved!',
          fr: 'Cours approuvé et enregistré !',
        }),
        description: L({
          pt: `"${res.data.course.title}" (${res.data.modules.length} módulos) persistido com sucesso.`,
          en: `"${res.data.course.title}" (${res.data.modules.length} modules) persisted successfully.`,
          fr: `« ${res.data.course.title} » (${res.data.modules.length} modules) enregistré avec succès.`,
        }),
      });
    } catch (err) {
      const msg =
        err instanceof KudulaApiError
          ? err.problem.detail
          : L({
              pt: 'Erro ao aprovar e guardar o curso. Nenhuma alteração local foi perdida.',
              en: 'Failed to approve and save course. No local edits were lost.',
              fr: 'Erreur lors de l’approbation et de l’enregistrement. Aucune modification locale n’a été perdue.',
            });
      setSaveError(msg);
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Falha na aprovação do curso',
          en: 'Course approval failed',
          fr: 'Échec de l’approbation du cours',
        }),
        description: msg,
      });
    } finally {
      setIsApproving(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto bg-[var(--color-bg-canvas)]">
      <div className="mx-auto w-full max-w-5xl px-4 sm:px-6 py-5 space-y-5">
        {/* Top SCR-24 Bar: Title, Step Switcher, Saved Courses Toggle, New Course */}
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-4 border-b border-[var(--color-border-default)]">
          <div className="space-y-0.5 min-w-0">
            <div className="flex items-center gap-2 text-xs text-[var(--color-text-muted)]">
              <GraduationCap className="h-4 w-4 text-[var(--color-action-primary)] shrink-0" />
              <span className="font-semibold text-[var(--color-text-primary)]">
                {L({
                  pt: 'AI Course Builder',
                  en: 'AI Course Builder',
                  fr: 'Générateur de Cours IA',
                })}
              </span>
              <span aria-hidden="true">·</span>
              <span>SCR-24</span>
            </div>
            <p className="text-xs text-[var(--color-text-secondary)]">
              {L({
                pt: 'Transforme documentos da Smart Library em percursos pedagógicos estruturados, editáveis e persistidos.',
                en: 'Transform Smart Library documents into structured, editable, persisted learning pathways.',
                fr: 'Transformez vos documents Smart Library en parcours pédagogiques structurés, modifiables et persistés.',
              })}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Segmented Step Switcher */}
            <div className="inline-flex items-center rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-0.5">
              <button
                type="button"
                onClick={() => setStep('configure')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  step === 'configure'
                    ? 'bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] font-semibold shadow-2xs'
                    : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                {L({
                  pt: '1. Configuração e Objetivos',
                  en: '1. Config & Objectives',
                  fr: '1. Config & Objectifs',
                })}
              </button>
              <button
                type="button"
                onClick={() => setStep('editor')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  step === 'editor'
                    ? 'bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] font-semibold shadow-2xs'
                    : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                {L({
                  pt: '2. Currículo e Aprovação',
                  en: '2. Curriculum & Approval',
                  fr: '2. Programme & Approbation',
                })}
                {modules.length > 0 && (
                  <span className="ml-1 font-mono text-[10px] tabular-nums opacity-75">
                    ({modules.length})
                  </span>
                )}
              </button>
            </div>

            <Button
              size="sm"
              variant="secondary"
              leftIcon={<FolderOpen className="h-3.5 w-3.5" />}
              onClick={() => setCoursesDrawerOpen((v) => !v)}
              className="whitespace-nowrap"
            >
              {L({ pt: 'Meus cursos', en: 'My courses', fr: 'Mes cours' })} ({savedCourses.length})
            </Button>

            <Button
              size="sm"
              variant="secondary"
              leftIcon={<Plus className="h-3.5 w-3.5" />}
              onClick={handleStartNewCourse}
              className="whitespace-nowrap"
            >
              {L({ pt: 'Novo curso', en: 'New course', fr: 'Nouveau cours' })}
            </Button>
          </div>
        </header>

        {/* Collapsible Saved Courses Library Panel */}
        {coursesDrawerOpen && (
          <section className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-semibold text-[var(--color-text-primary)]">
                {L({
                  pt: 'Cursos guardados na sua conta',
                  en: 'Saved courses in your account',
                  fr: 'Cours enregistrés sur votre compte',
                })}
              </h2>
              <button
                type="button"
                onClick={() => setCoursesDrawerOpen(false)}
                className="text-xs text-[var(--color-text-muted)] hover:text-[var(--color-text-primary)] cursor-pointer"
              >
                {L({ pt: 'Fechar', en: 'Close', fr: 'Fermer' })}
              </button>
            </div>

            {loadingCourses ? (
              <div className="flex items-center gap-2 py-4 text-xs text-[var(--color-text-muted)]">
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>{L({ pt: 'A carregar cursos...', en: 'Loading courses...', fr: 'Chargement des cours...' })}</span>
              </div>
            ) : savedCourses.length === 0 ? (
              <p className="text-xs text-[var(--color-text-muted)] py-3">
                {L({
                  pt: 'Ainda não guardou nenhum curso. Gere uma proposta com IA e clique em "Aprovar e guardar curso".',
                  en: 'You have not saved any courses yet. Generate an AI proposal and click "Approve & save course".',
                  fr: 'Vous n’avez pas encore enregistré de cours. Générez une proposition IA et cliquez sur « Approuver et enregistrer le cours ».',
                })}
              </p>
            ) : (
              <div className="divide-y divide-[var(--color-border-default)]">
                {savedCourses.map((course) => {
                  const isCurrent = persistedCourseId === course.id;
                  const statusText =
                    course.status === 'approved'
                      ? L({ pt: 'Aprovado', en: 'Approved', fr: 'Approuvé' })
                      : course.status === 'ready_for_review'
                        ? L({ pt: 'Em revisão', en: 'In review', fr: 'En révision' })
                        : L({ pt: 'Rascunho', en: 'Draft', fr: 'Brouillon' });

                  return (
                    <div
                      key={course.id}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-3 first:pt-1 last:pb-1"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-semibold text-[var(--color-text-primary)]">
                            {course.title}
                          </span>
                          {course.status === 'approved' && (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                          )}
                        </div>
                        <p className="mt-0.5 text-[11px] text-[var(--color-text-muted)] tabular-nums">
                          {statusText} · {formatNumber(locale, course.moduleCount)}{' '}
                          {L({ pt: 'módulos', en: 'modules', fr: 'modules' })} ·{' '}
                          {formatNumber(locale, course.lessonCount)}{' '}
                          {L({ pt: 'lições', en: 'lessons', fr: 'leçons' })} ·{' '}
                          {formatDate(course.updatedAt, locale)}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          size="sm"
                          variant={isCurrent ? 'secondary' : 'primary'}
                          disabled={loadingCourseId === course.id}
                          leftIcon={
                            loadingCourseId === course.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <BookOpen className="h-3.5 w-3.5" />
                            )
                          }
                          onClick={() => void handleOpenCourse(course.id)}
                          className="whitespace-nowrap"
                        >
                          {isCurrent
                            ? L({ pt: 'Recarregar', en: 'Reload', fr: 'Recharger' })
                            : L({ pt: 'Abrir', en: 'Open', fr: 'Ouvrir' })}
                        </Button>
                        <button
                          type="button"
                          disabled={deletingCourseId === course.id}
                          onClick={() => void handleDeleteCourse(course.id)}
                          aria-label={L({ pt: 'Eliminar curso', en: 'Delete course', fr: 'Supprimer le cours' })}
                          className="rounded-lg p-2 text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)] hover:text-rose-600 cursor-pointer"
                        >
                          {deletingCourseId === course.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* Active Stage Content */}
        {step === 'configure' ? (
          <CourseConfigStage
            title={title}
            description={description}
            topic={topic}
            targetAudience={targetAudience}
            difficultyLevel={difficultyLevel}
            learningObjectives={learningObjectives}
            sourceDocumentIds={sourceDocumentIds}
            detectedConcepts={detectedConcepts}
            sourceGaps={sourceGaps}
            sourceCoverageWarning={sourceCoverageWarning}
            availableDocuments={availableDocuments}
            linkedDocumentIds={linkedDocumentIds}
            isSuggesting={isSuggesting}
            isGenerating={isGenerating}
            hasExistingStructure={modules.length > 0}
            aiError={aiError}
            onChangeTitle={setTitle}
            onChangeDescription={setDescription}
            onChangeTopic={setTopic}
            onChangeAudience={setTargetAudience}
            onChangeDifficulty={setDifficultyLevel}
            onChangeObjectives={setLearningObjectives}
            onChangeSources={setSourceDocumentIds}
            onSuggestObjectives={() => void handleSuggestObjectives()}
            onGenerateCurriculum={() => void handleGenerateCurriculum()}
            onGoToEditor={() => setStep('editor')}
            onNavigateImport={onNavigateImport}
          />
        ) : (
          <CourseCurriculumEditor
            courseId={persistedCourseId}
            status={status}
            title={title}
            description={description}
            topic={topic}
            targetAudience={targetAudience}
            difficultyLevel={difficultyLevel}
            learningObjectives={learningObjectives}
            sourceDocumentIds={sourceDocumentIds}
            sourceGaps={sourceGaps}
            modules={modules}
            availableDocuments={availableDocuments}
            isGenerating={isGenerating}
            isSavingDraft={isSavingDraft}
            isApproving={isApproving}
            saveError={saveError}
            approvedConfirmationId={approvedConfirmationId}
            onChangeTitle={setTitle}
            onChangeDescription={setDescription}
            onChangeObjectives={setLearningObjectives}
            onChangeModules={setModules}
            onBackToConfig={() => setStep('configure')}
            onRegenerateAi={() => void handleGenerateCurriculum()}
            onSaveDraft={() => void handleSaveDraft()}
            onApproveAndSave={() => void handleApproveAndSave()}
            onOpenSavedCourse={(id) => void handleOpenCourse(id)}
            onOpenSourceDocument={onOpenSourceDocument}
            onRefineWithTutor={onRefineWithTutor}
            lessonProgressById={lessonProgressById}
            onLaunchPractice={(tab, moduleId, lessonId) => {
              if (!persistedCourseId) return;
              emitKuduEvent({
                type: 'course_started',
                source: 'CourseBuilderTab:launch_practice',
              });
              openPracticeTab(tab, { courseId: persistedCourseId, moduleId, lessonId });
            }}
          />
        )}

        {/* Quiet footer note */}
        <div className="flex items-center justify-between pt-2 text-[11px] text-[var(--color-text-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <Layers className="h-3 w-3" />
            <span>
              {L({
                pt: 'SCR-24 · Persistência normalizada em courses, course_modules e course_lessons',
                en: 'SCR-24 · Normalized persistence across courses, course_modules, and course_lessons',
                fr: 'SCR-24 · Persistance normalisée dans courses, course_modules et course_lessons',
              })}
            </span>
          </span>
          {persistedCourseId && (
            <span className="font-mono tabular-nums">ID: {persistedCourseId}</span>
          )}
        </div>
      </div>
    </div>
  );
}
