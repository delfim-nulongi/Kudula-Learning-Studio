import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  FileText,
  FolderKanban,
  GraduationCap,
  Layers,
  Loader2,
  Trash2,
} from 'lucide-react';
import { kudulaApi } from '@/src/lib/api/client';
import { pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
import type {
  CourseDetail,
  CourseSummary,
  LearningExerciseClientView,
  LearningExerciseOriginType,
  LearningExerciseType,
  LessonProgressRecord,
  LibraryDocument,
} from '@/src/types/contracts';

export interface ActiveLearningSelection {
  originType: LearningExerciseOriginType;
  courseId: string | null;
  moduleId: string | null;
  lessonId: string | null;
  sourceDocumentIds: string[];
}

interface ActiveLearningOriginBarProps {
  workspaceId: string;
  exerciseType: LearningExerciseType;
  availableDocuments: LibraryDocument[];
  linkedDocumentIds: string[];
  selection: ActiveLearningSelection;
  onChangeSelection: (next: ActiveLearningSelection) => void;
  savedExercises: LearningExerciseClientView[];
  selectedExerciseId: string | null;
  onSelectExercise: (exercise: LearningExerciseClientView) => void;
  onDeleteExercise: (exerciseId: string) => void;
  lessonProgress: LessonProgressRecord | null;
  loadingExercises?: boolean;
}

export function ActiveLearningOriginBar({
  workspaceId,
  exerciseType,
  availableDocuments,
  linkedDocumentIds,
  selection,
  onChangeSelection,
  savedExercises,
  selectedExerciseId,
  onSelectExercise,
  onDeleteExercise,
  lessonProgress,
  loadingExercises = false,
}: ActiveLearningOriginBarProps) {
  const { locale } = useApp();
  const L = useCallback(
    <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map),
    [locale],
  );

  const [courses, setCourses] = useState<CourseSummary[]>([]);
  const [courseDetail, setCourseDetail] = useState<CourseDetail | null>(null);
  const [loadingCourses, setLoadingCourses] = useState(false);

  const readyDocs = useMemo(
    () => availableDocuments.filter((d) => d.status === 'ready'),
    [availableDocuments],
  );

  useEffect(() => {
    let cancelled = false;
    setLoadingCourses(true);
    kudulaApi
      .listCourses()
      .then((res) => {
        if (!cancelled) {
          setCourses(res.data);
          // Auto-select first course if in course/module/lesson mode and none selected
          if (
            selection.originType !== 'document' &&
            !selection.courseId &&
            res.data.length > 0
          ) {
            onChangeSelection({
              ...selection,
              courseId: res.data[0].id,
            });
          } else if (
            selection.originType !== 'document' &&
            res.data.length === 0 &&
            readyDocs.length > 0
          ) {
            onChangeSelection({
              originType: 'document',
              courseId: null,
              moduleId: null,
              lessonId: null,
              sourceDocumentIds:
                linkedDocumentIds.length > 0 ? [linkedDocumentIds[0]] : [readyDocs[0].id],
            });
          }
        }
      })
      .catch(() => {
        // Silent fallback if no courses yet
      })
      .finally(() => {
        if (!cancelled) setLoadingCourses(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspaceId]);

  useEffect(() => {
    if (!selection.courseId || selection.originType === 'document') {
      setCourseDetail(null);
      return;
    }
    let cancelled = false;
    kudulaApi
      .getCourse(selection.courseId)
      .then((res) => {
        if (cancelled) return;
        setCourseDetail(res.data);
        const mods = res.data.modules;
        if (selection.originType === 'module' || selection.originType === 'lesson') {
          const validMod = mods.find((m) => m.id === selection.moduleId) ?? mods[0];
          const validLesson =
            selection.originType === 'lesson'
              ? validMod?.lessons.find((l) => l.id === selection.lessonId) ?? validMod?.lessons[0]
              : null;
          if (
            validMod &&
            (validMod.id !== selection.moduleId ||
              (selection.originType === 'lesson' && validLesson?.id !== selection.lessonId))
          ) {
            onChangeSelection({
              ...selection,
              moduleId: validMod.id,
              lessonId: selection.originType === 'lesson' ? validLesson?.id ?? null : null,
            });
          }
        }
      })
      .catch(() => {
        if (!cancelled) setCourseDetail(null);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selection.courseId, selection.originType]);

  const activeModule = useMemo(
    () => courseDetail?.modules.find((m) => m.id === selection.moduleId) ?? courseDetail?.modules[0] ?? null,
    [courseDetail, selection.moduleId],
  );

  const originTabs: Array<{ id: LearningExerciseOriginType; label: string; icon: React.ReactNode }> = [
    {
      id: 'lesson',
      label: L({ pt: 'Lição de Curso', en: 'Course Lesson', fr: 'Leçon de cours' }),
      icon: <BookOpen className="h-3.5 w-3.5" />,
    },
    {
      id: 'module',
      label: L({ pt: 'Módulo', en: 'Module', fr: 'Module' }),
      icon: <Layers className="h-3.5 w-3.5" />,
    },
    {
      id: 'course',
      label: L({ pt: 'Curso Completo', en: 'Full Course', fr: 'Cours complet' }),
      icon: <GraduationCap className="h-3.5 w-3.5" />,
    },
    {
      id: 'document',
      label: L({ pt: 'Documento', en: 'Document', fr: 'Document' }),
      icon: <FileText className="h-3.5 w-3.5" />,
    },
  ];

  const handleOriginTabClick = (nextOrigin: LearningExerciseOriginType) => {
    if (nextOrigin === 'document') {
      const defaultDocId =
        selection.sourceDocumentIds[0] ?? linkedDocumentIds[0] ?? readyDocs[0]?.id;
      onChangeSelection({
        originType: 'document',
        courseId: null,
        moduleId: null,
        lessonId: null,
        sourceDocumentIds: defaultDocId ? [defaultDocId] : [],
      });
      return;
    }

    const firstCourseId = selection.courseId ?? courses[0]?.id ?? null;
    const firstMod = courseDetail?.course.id === firstCourseId ? courseDetail.modules[0] : null;
    const firstLesson = firstMod?.lessons[0] ?? null;

    onChangeSelection({
      originType: nextOrigin,
      courseId: firstCourseId,
      moduleId: nextOrigin === 'course' ? null : selection.moduleId ?? firstMod?.id ?? null,
      lessonId: nextOrigin === 'lesson' ? selection.lessonId ?? firstLesson?.id ?? null : null,
      sourceDocumentIds: [],
    });
  };

  const progressStatusLabel = lessonProgress
    ? lessonProgress.status === 'completed'
      ? L({ pt: 'Lição Concluída', en: 'Lesson Completed', fr: 'Leçon terminée' })
      : lessonProgress.status === 'in_progress'
        ? L({ pt: 'Em Progresso', en: 'In Progress', fr: 'En cours' })
        : lessonProgress.status === 'not_started'
          ? L({ pt: 'Por Iniciar', en: 'Not Started', fr: 'Non commencée' })
          : L({ pt: 'Sem atividades obrigatórias', en: 'No required activities', fr: 'Aucune activité requise' })
    : null;

  return (
    <div className="space-y-3 border-b border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-4 sm:px-6 py-4">
      {/* Row 1: Origin Type Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)] mr-1 whitespace-nowrap">
            {L({ pt: 'Origem:', en: 'Source:', fr: 'Source :' })}
          </span>
          {originTabs.map((tab) => {
            const active = selection.originType === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleOriginTabClick(tab.id)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[var(--color-bg-navy)] text-white dark:bg-[var(--color-action-primary)]'
                    : 'border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] hover:border-[var(--color-action-primary)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Live Lesson Progress Indicator when bound to a Lesson */}
        {selection.originType === 'lesson' && selection.lessonId && lessonProgress && (
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <div className="flex items-center gap-2">
              <CheckCircle2
                className={`h-4 w-4 shrink-0 ${
                  lessonProgress.status === 'completed'
                    ? 'text-emerald-600 dark:text-emerald-400'
                    : 'text-[var(--color-action-primary)]'
                }`}
              />
              <span className="font-semibold text-[var(--color-text-primary)] whitespace-nowrap">
                {L({ pt: 'Progresso da Lição:', en: 'Lesson Progress:', fr: 'Progrès de la leçon :' })}{' '}
                <span className="font-mono tabular-nums">
                  {Math.round(lessonProgress.progressPercent)}%
                </span>
              </span>
              <span className="text-[var(--color-text-muted)] whitespace-nowrap">
                · {lessonProgress.requiredExercisesCompleted}/{lessonProgress.totalRequiredExercises}{' '}
                {L({ pt: 'obrigatórias', en: 'required', fr: 'requises' })} · {progressStatusLabel}
              </span>
            </div>
            <div className="h-1.5 w-24 overflow-hidden rounded-full bg-[var(--color-border-default)]">
              <div
                className={`h-full transition-all duration-300 ${
                  lessonProgress.status === 'completed'
                    ? 'bg-emerald-500'
                    : 'bg-[var(--color-action-primary)]'
                }`}
                style={{ width: `${Math.min(100, Math.max(0, lessonProgress.progressPercent))}%` }}
              />
            </div>
            {(lessonProgress.bestQuizScorePercent !== null ||
              lessonProgress.flashcardMasteryPercent !== null) && (
              <span className="text-[11px] text-[var(--color-text-muted)] font-mono tabular-nums whitespace-nowrap">
                {lessonProgress.bestQuizScorePercent !== null &&
                  `${L({ pt: 'Quiz', en: 'Quiz', fr: 'Quiz' })} ${lessonProgress.bestQuizScorePercent}%`}
                {lessonProgress.bestQuizScorePercent !== null &&
                  lessonProgress.flashcardMasteryPercent !== null &&
                  ' · '}
                {lessonProgress.flashcardMasteryPercent !== null &&
                  `${L({ pt: 'Flashcards', en: 'Flashcards', fr: 'Flashcards' })} ${lessonProgress.flashcardMasteryPercent}%`}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Row 2: Cascading Origin Selectors */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {selection.originType === 'document' ? (
          <div className="sm:col-span-2 lg:col-span-3">
            <label className="block text-[11px] font-semibold text-[var(--color-text-muted)] mb-1">
              {L({
                pt: 'Documento da Smart Library',
                en: 'Smart Library Document',
                fr: 'Document de la Smart Library',
              })}
            </label>
            <select
              value={selection.sourceDocumentIds[0] ?? ''}
              onChange={(e) =>
                onChangeSelection({
                  ...selection,
                  sourceDocumentIds: e.target.value ? [e.target.value] : [],
                })
              }
              className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3 py-2 text-xs font-medium text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
            >
              {readyDocs.length === 0 && (
                <option value="">
                  {L({
                    pt: 'Nenhum documento pronto na Smart Library',
                    en: 'No ready documents in Smart Library',
                    fr: 'Aucun document prêt dans la Smart Library',
                  })}
                </option>
              )}
              {readyDocs.map((doc) => (
                <option key={doc.id} value={doc.id}>
                  {doc.title} ({doc.discipline} · {doc.pageCount}p)
                </option>
              ))}
            </select>
          </div>
        ) : (
          <>
            <div>
              <label className="block text-[11px] font-semibold text-[var(--color-text-muted)] mb-1">
                {L({ pt: 'Curso', en: 'Course', fr: 'Cours' })}
              </label>
              <select
                value={selection.courseId ?? ''}
                disabled={loadingCourses}
                onChange={(e) =>
                  onChangeSelection({
                    ...selection,
                    courseId: e.target.value || null,
                    moduleId: null,
                    lessonId: null,
                  })
                }
                className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3 py-2 text-xs font-medium text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
              >
                {courses.length === 0 && (
                  <option value="">
                    {L({
                      pt: 'Nenhum curso guardado — crie um em Cursos ou escolha Documento',
                      en: 'No saved courses — create one in Courses or choose Document',
                      fr: 'Aucun cours enregistré — créez-en un ou choisissez Document',
                    })}
                  </option>
                )}
                {courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title} ({c.moduleCount}M · {c.lessonCount}L)
                  </option>
                ))}
              </select>
            </div>

            {(selection.originType === 'module' || selection.originType === 'lesson') && (
              <div>
                <label className="block text-[11px] font-semibold text-[var(--color-text-muted)] mb-1">
                  {L({ pt: 'Módulo', en: 'Module', fr: 'Module' })}
                </label>
                <select
                  value={selection.moduleId ?? ''}
                  disabled={!courseDetail}
                  onChange={(e) => {
                    const nextMod = courseDetail?.modules.find((m) => m.id === e.target.value);
                    onChangeSelection({
                      ...selection,
                      moduleId: e.target.value || null,
                      lessonId:
                        selection.originType === 'lesson'
                          ? nextMod?.lessons[0]?.id ?? null
                          : null,
                    });
                  }}
                  className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3 py-2 text-xs font-medium text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                >
                  {!courseDetail && (
                    <option value="">
                      {L({ pt: 'A carregar módulos...', en: 'Loading modules...', fr: 'Chargement...' })}
                    </option>
                  )}
                  {courseDetail?.modules.map((m, idx) => (
                    <option key={m.id} value={m.id}>
                      {idx + 1}. {m.title}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {selection.originType === 'lesson' && (
              <div>
                <label className="block text-[11px] font-semibold text-[var(--color-text-muted)] mb-1">
                  {L({ pt: 'Lição', en: 'Lesson', fr: 'Leçon' })}
                </label>
                <select
                  value={selection.lessonId ?? ''}
                  disabled={!activeModule}
                  onChange={(e) =>
                    onChangeSelection({
                      ...selection,
                      lessonId: e.target.value || null,
                    })
                  }
                  className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3 py-2 text-xs font-medium text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none"
                >
                  {!activeModule && (
                    <option value="">
                      {L({ pt: 'Seleccione um módulo', en: 'Select a module', fr: 'Sélectionnez un module' })}
                    </option>
                  )}
                  {activeModule?.lessons.map((l, idx) => (
                    <option key={l.id} value={l.id}>
                      {idx + 1}. {l.title}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </>
        )}
      </div>

      {/* Row 3: Saved Exercises Switcher (persist & resume anytime) */}
      {(loadingExercises || savedExercises.length > 0) && (
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-1">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--color-text-muted)] shrink-0 whitespace-nowrap">
            <FolderKanban className="h-3.5 w-3.5" />
            {exerciseType === 'flashcards'
              ? L({ pt: 'Decks guardados:', en: 'Saved decks:', fr: 'Paquets enregistrés :' })
              : L({ pt: 'Quizzes guardados:', en: 'Saved quizzes:', fr: 'Quiz enregistrés :' })}
          </span>
          {loadingExercises && <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--color-text-muted)]" />}
          {savedExercises.map((ex) => {
            const isSelected = ex.id === selectedExerciseId;
            const completed = ex.completedAttemptCount > 0;
            return (
              <div
                key={ex.id}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs transition-colors ${
                  isSelected
                    ? 'border-[var(--color-action-primary)] bg-[var(--color-action-primary)]/10 text-[var(--color-action-primary)]'
                    : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] hover:border-[var(--color-action-primary)]/50'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectExercise(ex)}
                  className="inline-flex items-center gap-1.5 font-semibold cursor-pointer whitespace-nowrap max-w-[220px]"
                >
                  {completed && <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />}
                  <span className="truncate">{ex.title}</span>
                  <span className="font-mono text-[10px] opacity-75">
                    ({ex.itemCount}
                    {ex.bestScorePercent !== null ? ` · ${ex.bestScorePercent}%` : ''})
                  </span>
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteExercise(ex.id);
                  }}
                  aria-label={L({ pt: 'Eliminar atividade', en: 'Delete activity', fr: 'Supprimer l’activité' })}
                  className="rounded p-0.5 text-[var(--color-text-muted)] hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
