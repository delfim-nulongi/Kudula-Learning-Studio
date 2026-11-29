import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  HelpCircle,
  Loader2,
  Lock,
  MessageSquare,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { KuduCompanion } from '@/src/components/kudu/KuduCompanion';
import { Button } from '@/src/components/ui/Button';
import { kudulaApi, KudulaApiError } from '@/src/lib/api/client';
import { pickLocale } from '@/src/lib/i18n';
import { emitKuduEvent } from '@/src/lib/kudu/kuduEventBus';
import { useApp } from '@/src/stores/appContext';
import type {
  CourseDifficultyLevel,
  LearningExerciseAttemptRecord,
  LearningExerciseClientView,
  LessonProgressRecord,
  LibraryDocument,
  QuizConfidenceLevel,
  QuizOptionId,
  QuizQuestionFeedback,
} from '@/src/types/contracts';
import {
  ActiveLearningOriginBar,
  type ActiveLearningSelection,
} from './ActiveLearningOriginBar';

interface QuizEngineViewProps {
  workspaceId: string;
  availableDocuments: LibraryDocument[];
  linkedDocumentIds: string[];
  onOpenSourceDocument: (docId: string) => void;
  onAskTutor: (prompt: string) => void;
}

export function QuizEngineView({
  workspaceId,
  availableDocuments,
  linkedDocumentIds,
  onOpenSourceDocument,
  onAskTutor,
}: QuizEngineViewProps) {
  const { locale, pushToast, practiceContext, clearPracticeContext } = useApp();
  const L = useCallback(
    <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map),
    [locale],
  );

  const [selection, setSelection] = useState<ActiveLearningSelection>(() => {
    if (practiceContext?.lessonId && practiceContext.courseId) {
      return {
        originType: 'lesson',
        courseId: practiceContext.courseId,
        moduleId: practiceContext.moduleId ?? null,
        lessonId: practiceContext.lessonId,
        sourceDocumentIds: [],
      };
    }
    if (practiceContext?.documentId) {
      return {
        originType: 'document',
        courseId: null,
        moduleId: null,
        lessonId: null,
        sourceDocumentIds: [practiceContext.documentId],
      };
    }
    return {
      originType: 'lesson',
      courseId: null,
      moduleId: null,
      lessonId: null,
      sourceDocumentIds: linkedDocumentIds.slice(0, 1),
    };
  });

  useEffect(() => {
    if (!practiceContext) return;
    if (practiceContext.lessonId && practiceContext.courseId) {
      setSelection({
        originType: 'lesson',
        courseId: practiceContext.courseId,
        moduleId: practiceContext.moduleId ?? null,
        lessonId: practiceContext.lessonId,
        sourceDocumentIds: [],
      });
      clearPracticeContext();
    } else if (practiceContext.documentId) {
      setSelection({
        originType: 'document',
        courseId: null,
        moduleId: null,
        lessonId: null,
        sourceDocumentIds: [practiceContext.documentId],
      });
      clearPracticeContext();
    }
  }, [practiceContext, clearPracticeContext]);

  // Generation config
  const [questionCount, setQuestionCount] = useState<number>(5);
  const [difficultyLevel, setDifficultyLevel] = useState<CourseDifficultyLevel>('intermediate');
  const [requiredForCompletion, setRequiredForCompletion] = useState<boolean>(true);
  const [showConfigPanel, setShowConfigPanel] = useState<boolean>(false);

  // Persisted quizzes & active state
  const [savedQuizzes, setSavedQuizzes] = useState<LearningExerciseClientView[]>([]);
  const [loadingQuizzes, setLoadingQuizzes] = useState<boolean>(false);
  const [activeQuiz, setActiveQuiz] = useState<LearningExerciseClientView | null>(null);
  const [activeAttempt, setActiveAttempt] = useState<LearningExerciseAttemptRecord | null>(null);
  const [lessonProgress, setLessonProgress] = useState<LessonProgressRecord | null>(null);

  // Question interaction state
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [selectedOption, setSelectedOption] = useState<QuizOptionId | null>(null);
  const [confidenceLevel, setConfidenceLevel] = useState<QuizConfidenceLevel | undefined>(undefined);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [isCompleting, setIsCompleting] = useState<boolean>(false);
  const [showFinalSummary, setShowFinalSummary] = useState<boolean>(false);
  const [completionConcepts, setCompletionConcepts] = useState<{
    demonstrated: string[];
    toReview: string[];
  } | null>(null);

  const questionShownAtRef = useRef<number>(Date.now());
  const sessionStartedAtRef = useRef<number>(Date.now());

  const loadQuizzes = useCallback(async () => {
    setLoadingQuizzes(true);
    try {
      const filters: Parameters<typeof kudulaApi.listExercises>[0] = {
        exerciseType: 'multiple_choice_quiz',
      };
      if (selection.originType === 'lesson' && selection.lessonId) {
        filters.lessonId = selection.lessonId;
      } else if (selection.originType === 'module' && selection.moduleId) {
        filters.moduleId = selection.moduleId;
      } else if (selection.originType === 'course' && selection.courseId) {
        filters.courseId = selection.courseId;
      } else {
        filters.workspaceId = workspaceId;
      }
      const res = await kudulaApi.listExercises(filters);
      setSavedQuizzes(res.data);
      setActiveQuiz((prev) => {
        if (prev && res.data.some((q) => q.id === prev.id)) {
          return res.data.find((q) => q.id === prev.id) ?? null;
        }
        return res.data[0] ?? null;
      });
    } catch {
      // Silent fallback
    } finally {
      setLoadingQuizzes(false);
    }
  }, [selection.originType, selection.lessonId, selection.moduleId, selection.courseId, workspaceId]);

  useEffect(() => {
    void loadQuizzes();
  }, [loadQuizzes]);

  useEffect(() => {
    if (selection.originType !== 'lesson' || !selection.lessonId) {
      setLessonProgress(null);
      return;
    }
    let cancelled = false;
    kudulaApi
      .getLessonProgress(selection.lessonId)
      .then((res) => {
        if (!cancelled) setLessonProgress(res.data);
      })
      .catch(() => {
        if (!cancelled) setLessonProgress(null);
      });
    return () => {
      cancelled = true;
    };
  }, [selection.originType, selection.lessonId]);

  useEffect(() => {
    if (!activeQuiz) {
      setActiveAttempt(null);
      setShowFinalSummary(false);
      setCompletionConcepts(null);
      return;
    }
    const latest = activeQuiz.latestAttempt ?? null;
    setActiveAttempt(latest);
    setCurrentIndex(0);
    setSelectedOption(null);
    setConfidenceLevel(undefined);
    setShowFinalSummary(latest?.status === 'completed');
    if (latest?.status === 'completed') {
      setCompletionConcepts({
        demonstrated: Array.from(
          new Set(latest.quizAnswers.filter((a) => a.isCorrect).map((a) => a.feedback.evaluatedConcept)),
        ),
        toReview: Array.from(
          new Set(latest.quizAnswers.filter((a) => !a.isCorrect).map((a) => a.feedback.evaluatedConcept)),
        ),
      });
    } else {
      setCompletionConcepts(null);
    }
    questionShownAtRef.current = Date.now();
    sessionStartedAtRef.current = Date.now();
  }, [activeQuiz?.id]);

  const questions = activeQuiz?.quizQuestions ?? [];
  const currentQuestion = questions[Math.min(currentIndex, Math.max(0, questions.length - 1))] ?? null;

  // Record question_presented telemetry when advancing to an unanswered question
  useEffect(() => {
    if (!activeQuiz || !currentQuestion || showFinalSummary) return;
    questionShownAtRef.current = Date.now();
    void kudulaApi
      .recordLearningTelemetry({
        courseId: activeQuiz.courseId,
        moduleId: activeQuiz.moduleId,
        lessonId: activeQuiz.lessonId,
        exerciseId: activeQuiz.id,
        eventType: 'question_presented',
        result: currentQuestion.id,
      })
      .catch(() => {});
  }, [activeQuiz?.id, currentQuestion?.id, showFinalSummary]);

  const feedbackByQuestionId = useMemo(() => {
    const map = new Map<string, QuizQuestionFeedback>();
    for (const ans of activeAttempt?.quizAnswers ?? []) {
      map.set(ans.questionId, ans.feedback);
    }
    return map;
  }, [activeAttempt]);

  const currentFeedback = currentQuestion ? feedbackByQuestionId.get(currentQuestion.id) ?? null : null;
  const allQuestionsAnswered =
    questions.length > 0 && (activeAttempt?.quizAnswers.length ?? 0) >= questions.length;

  const canGenerate =
    (selection.originType === 'document' && selection.sourceDocumentIds.length > 0) ||
    (selection.originType === 'course' && Boolean(selection.courseId)) ||
    (selection.originType === 'module' && Boolean(selection.courseId && selection.moduleId)) ||
    (selection.originType === 'lesson' &&
      Boolean(selection.courseId && selection.moduleId && selection.lessonId));

  const handleGenerateQuiz = async () => {
    if (!canGenerate) return;
    setIsGenerating(true);
    try {
      const res = await kudulaApi.generateQuiz({
        workspaceId,
        originType: selection.originType,
        courseId: selection.courseId,
        moduleId: selection.moduleId,
        lessonId: selection.lessonId,
        sourceDocumentIds: selection.sourceDocumentIds,
        questionCount,
        difficultyLevel,
        locale,
        requiredForCompletion,
      });
      const created = res.data;
      setSavedQuizzes((prev) => [created, ...prev]);
      setActiveQuiz(created);
      setActiveAttempt(null);
      setShowFinalSummary(false);
      setCompletionConcepts(null);
      setShowConfigPanel(false);
      setCurrentIndex(0);
      setSelectedOption(null);
      setConfidenceLevel(undefined);

      if (selection.originType === 'lesson' && selection.lessonId) {
        const progRes = await kudulaApi.getLessonProgress(selection.lessonId);
        setLessonProgress(progRes.data);
      }

      pushToast({
        tone: 'success',
        title: L({
          pt: 'Quiz gerado com gabarito validado',
          en: 'Answer-key verified quiz ready',
          fr: 'Quiz généré avec corrigé vérifié',
        }),
        description: L({
          pt: `${created.itemCount} perguntas validadas com justificações pedagógicas.`,
          en: `${created.itemCount} validated questions with pedagogical explanations.`,
          fr: `${created.itemCount} questions validées avec justifications pédagogiques.`,
        }),
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Erro ao gerar quiz',
          en: 'Failed to generate quiz',
          fr: 'Échec de la génération du quiz',
        }),
        description:
          err instanceof KudulaApiError
            ? err.problem.detail
            : L({ pt: 'Tente novamente.', en: 'Please try again.', fr: 'Veuillez réessayer.' }),
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleSelectOption = (optionId: QuizOptionId) => {
    if (currentFeedback || isSubmitting) return;
    setSelectedOption(optionId);
    if (activeQuiz && currentQuestion) {
      void kudulaApi
        .recordLearningTelemetry({
          courseId: activeQuiz.courseId,
          moduleId: activeQuiz.moduleId,
          lessonId: activeQuiz.lessonId,
          exerciseId: activeQuiz.id,
          eventType: 'answer_selected',
          result: `${currentQuestion.id}:${optionId}`,
        })
        .catch(() => {});
    }
  };

  const handleSubmitAnswer = async () => {
    if (!activeQuiz || !currentQuestion || !selectedOption || currentFeedback || isSubmitting) return;
    setIsSubmitting(true);
    try {
      let attemptId = activeAttempt?.status === 'in_progress' ? activeAttempt.id : undefined;
      if (!attemptId) {
        const started = await kudulaApi.startExerciseAttempt(activeQuiz.id);
        attemptId = started.data.id;
        setActiveAttempt(started.data);
        sessionStartedAtRef.current = Date.now();
      }
      const res = await kudulaApi.submitQuizAnswer(activeQuiz.id, {
        attemptId,
        questionId: currentQuestion.id,
        selectedOptionId: selectedOption,
        confidenceLevel,
        responseTimeMs: Math.max(0, Date.now() - questionShownAtRef.current),
      });
      setActiveAttempt(res.data.attempt);
      if (res.data.lessonProgress) setLessonProgress(res.data.lessonProgress);
      const graded = res.data.attempt.quizAnswers.find((a) => a.questionId === currentQuestion.id);
      if (graded && graded.isCorrect === false) {
        emitKuduEvent({
          type: 'quiz_answer_validated',
          source: 'QuizEngineView',
          isCorrect: false,
          needsGuidance: true,
        });
      }
    } catch (err) {
      emitKuduEvent({ type: 'operation_failed', source: 'QuizEngineView' });
      pushToast({
        tone: 'error',
        title: L({ pt: 'Erro ao submeter resposta', en: 'Failed to submit answer', fr: 'Échec de la soumission' }),
        description: err instanceof KudulaApiError ? err.problem.detail : undefined,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCompleteQuiz = async () => {
    if (!activeQuiz || !activeAttempt || isCompleting) return;
    setIsCompleting(true);
    try {
      const durationSeconds = Math.max(
        1,
        Math.round((Date.now() - sessionStartedAtRef.current) / 1000),
      );
      const res = await kudulaApi.completeQuizAttempt(activeQuiz.id, {
        attemptId: activeAttempt.id,
        durationSeconds,
      });
      setActiveAttempt(res.data.attempt);
      setCompletionConcepts({
        demonstrated: res.data.conceptsDemonstrated,
        toReview: res.data.conceptsToReview,
      });
      if (res.data.lessonProgress) setLessonProgress(res.data.lessonProgress);
      setShowFinalSummary(true);
      await loadQuizzes();

      emitKuduEvent({
        type: 'quiz_completed',
        source: 'QuizEngineView',
        confirmed: true,
        scorePercent: res.data.attempt.scorePercent,
      });

      pushToast({
        tone: 'success',
        title: L({ pt: 'Quiz concluído', en: 'Quiz completed', fr: 'Quiz terminé' }),
        description: res.data.lessonProgress
          ? L({
              pt: `Pontuação: ${res.data.attempt.scorePercent}% · Progresso da lição: ${Math.round(res.data.lessonProgress.progressPercent)}%.`,
              en: `Score: ${res.data.attempt.scorePercent}% · Lesson progress: ${Math.round(res.data.lessonProgress.progressPercent)}%.`,
              fr: `Score : ${res.data.attempt.scorePercent} % · Progrès : ${Math.round(res.data.lessonProgress.progressPercent)} %.`,
            })
          : `${L({ pt: 'Pontuação', en: 'Score', fr: 'Score' })}: ${res.data.attempt.scorePercent}%`,
      });
    } catch (err) {
      emitKuduEvent({ type: 'operation_failed', source: 'QuizEngineView' });
      pushToast({
        tone: 'error',
        title: L({ pt: 'Não foi possível concluir o quiz', en: 'Could not finish quiz', fr: 'Impossible de terminer le quiz' }),
        description: err instanceof KudulaApiError ? err.problem.detail : undefined,
      });
    } finally {
      setIsCompleting(false);
    }
  };

  const handleStartNewAttempt = async () => {
    if (!activeQuiz) return;
    try {
      const res = await kudulaApi.startExerciseAttempt(activeQuiz.id);
      setActiveAttempt(res.data);
      setShowFinalSummary(false);
      setCompletionConcepts(null);
      setCurrentIndex(0);
      setSelectedOption(null);
      setConfidenceLevel(undefined);
      sessionStartedAtRef.current = Date.now();
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({ pt: 'Erro ao iniciar nova tentativa', en: 'Could not start new attempt', fr: 'Impossible de démarrer' }),
        description: err instanceof KudulaApiError ? err.problem.detail : undefined,
      });
    }
  };

  const handleDeleteQuiz = async (exerciseId: string) => {
    try {
      const res = await kudulaApi.deleteExercise(exerciseId);
      setSavedQuizzes((prev) => prev.filter((q) => q.id !== exerciseId));
      if (activeQuiz?.id === exerciseId) {
        setActiveQuiz(null);
        setActiveAttempt(null);
      }
      if (res.data.lessonProgress) setLessonProgress(res.data.lessonProgress);
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({ pt: 'Erro ao eliminar quiz', en: 'Failed to delete quiz', fr: 'Échec de la suppression' }),
        description: err instanceof KudulaApiError ? err.problem.detail : undefined,
      });
    }
  };

  const handleSelectQuiz = async (ex: LearningExerciseClientView) => {
    try {
      const fresh = await kudulaApi.getExercise(ex.id);
      setActiveQuiz(fresh.data);
      setShowConfigPanel(false);
    } catch {
      setActiveQuiz(ex);
      setShowConfigPanel(false);
    }
  };

  const goToQuestion = (idx: number) => {
    setCurrentIndex(idx);
    setSelectedOption(null);
    setConfidenceLevel(undefined);
  };

  const confidenceOptions: Array<{ id: QuizConfidenceLevel; label: string }> = [
    { id: 'certain', label: L({ pt: 'Tenho a certeza', en: 'Certain', fr: 'Certain' }) },
    { id: 'fairly_sure', label: L({ pt: 'Acho que sim', en: 'Fairly sure', fr: 'Plutôt sûr' }) },
    { id: 'guessing', label: L({ pt: 'Estou a adivinhar', en: 'Guessing', fr: 'Au hasard' }) },
  ];

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[var(--color-bg-subtle)]">
      <ActiveLearningOriginBar
        workspaceId={workspaceId}
        exerciseType="multiple_choice_quiz"
        availableDocuments={availableDocuments}
        linkedDocumentIds={linkedDocumentIds}
        selection={selection}
        onChangeSelection={setSelection}
        savedExercises={savedQuizzes}
        selectedExerciseId={activeQuiz?.id ?? null}
        onSelectExercise={handleSelectQuiz}
        onDeleteExercise={handleDeleteQuiz}
        lessonProgress={lessonProgress}
        loadingExercises={loadingQuizzes}
      />

      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
        <div className="mx-auto max-w-4xl space-y-5">
          {/* Header & Generator Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold tracking-tight text-[var(--color-text-primary)]">
                {activeQuiz
                  ? activeQuiz.title
                  : L({
                      pt: 'Quiz Formativo com Feedback Justificado',
                      en: 'Formative Quiz with Justified Feedback',
                      fr: 'Quiz formatif avec feedback justifié',
                    })}
              </h2>
              <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
                {activeQuiz
                  ? `${activeQuiz.originTitle} · ${activeQuiz.itemCount} ${L({ pt: 'perguntas', en: 'questions', fr: 'questions' })} · ${L({
                      pt: 'Gabarito validado por verificação dupla',
                      en: 'Dual-verified answer key',
                      fr: 'Corrigé doublement vérifié',
                    })}`
                  : L({
                      pt: 'Perguntas de escolha múltipla com validação rigorosa de gabarito, explicação de todas as alternativas e reflexão socrática.',
                      en: 'Multiple-choice quizzes with verified answer keys, explanations for every alternative, and optional Socratic reflection.',
                      fr: 'Quiz à choix multiples avec corrigé vérifié, explication de chaque option et réflexion socratique facultative.',
                    })}
              </p>
            </div>

            <Button
              size="sm"
              variant={activeQuiz ? 'secondary' : 'primary'}
              onClick={() => setShowConfigPanel((v) => !v)}
              className="whitespace-nowrap shrink-0"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>
                {showConfigPanel
                  ? L({ pt: 'Fechar gerador', en: 'Close generator', fr: 'Fermer le générateur' })
                  : L({ pt: 'Gerar novo Quiz', en: 'Generate Quiz', fr: 'Générer un Quiz' })}
              </span>
            </Button>
          </div>

          {/* Generator Config Card */}
          {(showConfigPanel || !activeQuiz) && (
            <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 shadow-xs space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1.5">
                    {L({ pt: 'Número de perguntas', en: 'Number of questions', fr: 'Nombre de questions' })}
                  </label>
                  <select
                    value={questionCount}
                    onChange={(e) => setQuestionCount(Number(e.target.value))}
                    className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3 py-2 text-xs font-semibold text-[var(--color-text-primary)]"
                  >
                    {[3, 4, 5, 6, 8, 10].map((n) => (
                      <option key={n} value={n}>
                        {n} {L({ pt: 'perguntas', en: 'questions', fr: 'questions' })}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1.5">
                    {L({ pt: 'Nível de dificuldade', en: 'Difficulty level', fr: 'Niveau de difficulté' })}
                  </label>
                  <select
                    value={difficultyLevel}
                    onChange={(e) => setDifficultyLevel(e.target.value as CourseDifficultyLevel)}
                    className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3 py-2 text-xs font-semibold text-[var(--color-text-primary)]"
                  >
                    <option value="beginner">{L({ pt: 'Iniciante', en: 'Beginner', fr: 'Débutant' })}</option>
                    <option value="intermediate">{L({ pt: 'Intermédio', en: 'Intermediate', fr: 'Intermédiaire' })}</option>
                    <option value="advanced">{L({ pt: 'Avançado', en: 'Advanced', fr: 'Avancé' })}</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-[var(--color-text-secondary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={requiredForCompletion}
                    onChange={(e) => setRequiredForCompletion(e.target.checked)}
                    className="h-4 w-4 rounded border-[var(--color-border-strong)] accent-[var(--color-action-primary)]"
                  />
                  <span>
                    {L({
                      pt: 'Atividade obrigatória para conclusão da lição',
                      en: 'Required activity for lesson completion',
                      fr: 'Activité requise pour la complétion de la leçon',
                    })}
                  </span>
                </label>

                <Button
                  size="sm"
                  variant="primary"
                  disabled={!canGenerate || isGenerating}
                  onClick={handleGenerateQuiz}
                >
                  {isGenerating ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>
                        {L({
                          pt: 'A gerar e validar gabarito...',
                          en: 'Generating & verifying answer key...',
                          fr: 'Génération et vérification du corrigé...',
                        })}
                      </span>
                    </>
                  ) : (
                    <>
                      <ShieldCheck className="h-4 w-4" />
                      <span>
                        {L({
                          pt: 'Gerar Quiz Validado com IA',
                          en: 'Generate Verified Quiz',
                          fr: 'Générer un Quiz vérifié',
                        })}
                      </span>
                    </>
                  )}
                </Button>
              </div>
            </div>
          )}

          {/* Coverage Warning if source had gaps */}
          {activeQuiz?.sourceCoverageWarning && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-300/70 bg-amber-50/70 dark:border-amber-700/60 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{activeQuiz.sourceCoverageWarning}</span>
            </div>
          )}

          {/* Final Results Summary Screen (Separates Completion from Performance!) */}
          {activeQuiz && showFinalSummary && activeAttempt && (
            <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 shadow-xs space-y-6">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>
                      {L({
                        pt: 'Atividade Concluída',
                        en: 'Activity Completed',
                        fr: 'Activité terminée',
                      })}
                    </span>
                    <span className="text-[var(--color-text-muted)] font-normal">
                      · {L({ pt: 'Tentativa', en: 'Attempt', fr: 'Tentative' })} #{activeAttempt.attemptNumber}
                    </span>
                  </div>
                  <h3 className="text-xl font-bold text-[var(--color-text-primary)]">
                    {L({
                      pt: 'Relatório de Desempenho & Consolidação',
                      en: 'Performance & Mastery Summary',
                      fr: 'Bilan de performance et maîtrise',
                    })}
                  </h3>
                </div>

                <div className="flex items-center gap-3">
                  <KuduCompanion size="sm" surface="quiz_summary" />
                  <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setShowFinalSummary(false)}
                  >
                    <span>
                      {L({ pt: 'Rever respostas', en: 'Review answers', fr: 'Revoir les réponses' })}
                    </span>
                  </Button>
                  <Button size="sm" variant="primary" onClick={handleStartNewAttempt}>
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>{L({ pt: 'Nova tentativa', en: 'New attempt', fr: 'Nouvelle tentative' })}</span>
                  </Button>
                </div>
                </div>
              </div>

              {/* 3 Clear KPIs separating Completion vs Score vs Lesson Progress */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                    {L({ pt: 'Desempenho / Pontuação', en: 'Performance Score', fr: 'Score de performance' })}
                  </p>
                  <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-[var(--color-text-primary)]">
                    {activeAttempt.scorePercent}%
                  </p>
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    {activeAttempt.correctItems} {L({ pt: 'de', en: 'of', fr: 'sur' })} {activeAttempt.totalItems}{' '}
                    {L({ pt: 'respostas corretas', en: 'correct answers', fr: 'réponses correctes' })}
                  </p>
                </div>

                <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                    {L({ pt: 'Estado da Atividade', en: 'Activity Status', fr: 'Statut de l’activité' })}
                  </p>
                  <p className="mt-1 text-lg font-bold text-emerald-700 dark:text-emerald-400">
                    {L({ pt: 'Concluída', en: 'Completed', fr: 'Terminée' })}
                  </p>
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    {L({
                      pt: 'Concluir conta para o progresso, separado da nota.',
                      en: 'Completion counts separately from score.',
                      fr: 'La complétion est distincte du score.',
                    })}
                  </p>
                </div>

                <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                    {L({ pt: 'Progresso da Lição', en: 'Lesson Progress', fr: 'Progrès de la leçon' })}
                  </p>
                  <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-[var(--color-action-primary)]">
                    {lessonProgress ? `${Math.round(lessonProgress.progressPercent)}%` : '—'}
                  </p>
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    {lessonProgress
                      ? `${lessonProgress.requiredExercisesCompleted}/${lessonProgress.totalRequiredExercises} ${L({
                          pt: 'obrigatórias concluídas',
                          en: 'required completed',
                          fr: 'requises terminées',
                        })}`
                      : L({ pt: 'Atividade avulsa', en: 'Standalone activity', fr: 'Activité autonome' })}
                  </p>
                </div>
              </div>

              {/* Demonstrated vs Needs Review Concepts */}
              {completionConcepts && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4 space-y-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-400">
                      <CheckCircle2 className="h-4 w-4" />
                      <span>
                        {L({
                          pt: 'Conceitos Demonstrados',
                          en: 'Concepts Demonstrated',
                          fr: 'Concepts maîtrisés',
                        })}
                      </span>
                    </div>
                    {completionConcepts.demonstrated.length === 0 ? (
                      <p className="text-xs text-[var(--color-text-muted)]">
                        {L({
                          pt: 'Nenhum conceito confirmado nesta tentativa.',
                          en: 'No concepts demonstrated in this attempt.',
                          fr: 'Aucun concept validé dans cette tentative.',
                        })}
                      </p>
                    ) : (
                      <ul className="space-y-1 text-xs text-[var(--color-text-primary)]">
                        {completionConcepts.demonstrated.map((c) => (
                          <li key={c}>· {c}</li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-400">
                        <HelpCircle className="h-4 w-4" />
                        <span>
                          {L({
                            pt: 'Conceitos Recomendados para Revisão',
                            en: 'Recommended for Review',
                            fr: 'Concepts à réviser',
                          })}
                        </span>
                      </div>
                      {completionConcepts.toReview.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            onAskTutor(
                              L({
                                pt: `Acabei o quiz "${activeQuiz.title}" e preciso de reforçar estes conceitos: ${completionConcepts.toReview.join(', ')}. Podes ajudar-me com uma explicação guiada?`,
                                en: `I just finished the quiz "${activeQuiz.title}" and need to strengthen these concepts: ${completionConcepts.toReview.join(', ')}. Can you guide me through them?`,
                                fr: `Je viens de terminer le quiz « ${activeQuiz.title} » et je dois renforcer ces concepts : ${completionConcepts.toReview.join(', ')}. Peux-tu m’aider ?`,
                              }),
                            )
                          }
                          className="text-[11px] font-semibold text-[var(--color-action-primary)] hover:underline cursor-pointer"
                        >
                          {L({ pt: 'Rever com Tutor Kudu', en: 'Review with Tutor Kudu', fr: 'Revoir avec Kudu' })}
                        </button>
                      )}
                    </div>
                    {completionConcepts.toReview.length === 0 ? (
                      <p className="text-xs text-[var(--color-text-muted)]">
                        {L({
                          pt: 'Excelente! Nenhuma lacuna identificada nesta tentativa.',
                          en: 'Great work! No concept gaps identified in this attempt.',
                          fr: 'Excellent ! Aucune lacune identifiée dans cette tentative.',
                        })}
                      </p>
                    ) : (
                      <ul className="space-y-1 text-xs text-[var(--color-text-primary)]">
                        {completionConcepts.toReview.map((c) => (
                          <li key={c}>· {c}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Active Quiz Stepper + Question + SCR-37 Feedback */}
          {activeQuiz && !showFinalSummary && currentQuestion && (
            <div className="space-y-4">
              {/* Question Stepper Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-4 py-3">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {questions.map((q, idx) => {
                    const fb = feedbackByQuestionId.get(q.id);
                    const isCurrent = idx === currentIndex;
                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => goToQuestion(idx)}
                        className={`inline-flex h-8 min-w-[2rem] items-center justify-center gap-1 rounded-lg px-2 text-xs font-mono font-bold transition-colors cursor-pointer ${
                          isCurrent
                            ? 'bg-[var(--color-bg-navy)] text-white dark:bg-[var(--color-action-primary)]'
                            : fb
                              ? fb.isCorrect
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300'
                              : 'border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                        }`}
                      >
                        <span>{idx + 1}</span>
                        {fb &&
                          (fb.isCorrect ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : (
                            <XCircle className="h-3 w-3" />
                          ))}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2 text-xs font-mono text-[var(--color-text-muted)]">
                  <span>
                    {L({ pt: 'Item', en: 'Item', fr: 'Question' })} {currentIndex + 1}/{questions.length}
                  </span>
                  {activeAttempt?.status === 'completed' && (
                    <Button size="sm" variant="secondary" onClick={() => setShowFinalSummary(true)}>
                      {L({ pt: 'Ver Relatório', en: 'View Summary', fr: 'Voir le bilan' })}
                    </Button>
                  )}
                </div>
              </div>

              {/* Question Card (SCR-36) */}
              <div className="rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] p-6 shadow-xs space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[var(--color-action-primary)]">
                    {currentQuestion.evaluatedConcept}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[var(--color-text-muted)]">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                    {L({ pt: 'Gabarito validado', en: 'Verified key', fr: 'Corrigé vérifié' })}
                  </span>
                </div>

                <h3 className="text-base sm:text-lg font-bold leading-snug text-[var(--color-text-primary)]">
                  {currentQuestion.prompt}
                </h3>

                {/* 4 Options (A, B, C, D) */}
                <div className="space-y-2.5" role="radiogroup" aria-label={currentQuestion.prompt}>
                  {currentQuestion.options.map((opt) => {
                    const locked = Boolean(currentFeedback);
                    const isSelected = locked
                      ? currentFeedback?.selectedOptionId === opt.id
                      : selectedOption === opt.id;
                    const isCorrectOption = locked && currentFeedback?.correctOptionId === opt.id;
                    const isWrongSelected =
                      locked && isSelected && currentFeedback && !currentFeedback.isCorrect;

                    let cardStyle =
                      'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] hover:border-[var(--color-action-primary)]/70';
                    if (isCorrectOption) {
                      cardStyle =
                        'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/35 dark:border-emerald-500/80';
                    } else if (isWrongSelected) {
                      cardStyle =
                        'border-amber-500 bg-amber-50/70 dark:bg-amber-950/35 dark:border-amber-500/80';
                    } else if (isSelected) {
                      cardStyle =
                        'border-[var(--color-action-primary)] bg-[var(--color-action-primary)]/10 ring-1 ring-[var(--color-action-primary)]';
                    }

                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="radio"
                        aria-checked={isSelected}
                        disabled={locked}
                        onClick={() => handleSelectOption(opt.id)}
                        className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${cardStyle} ${
                          locked ? 'cursor-default' : 'cursor-pointer'
                        }`}
                      >
                        <span
                          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-xs font-bold ${
                            isCorrectOption
                              ? 'bg-emerald-600 text-white'
                              : isWrongSelected
                                ? 'bg-amber-600 text-white'
                                : isSelected
                                  ? 'bg-[var(--color-action-primary)] text-white'
                                  : 'border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] text-[var(--color-text-primary)]'
                          }`}
                        >
                          {opt.id}
                        </span>
                        <span className="flex-1 text-sm leading-relaxed text-[var(--color-text-primary)]">
                          {opt.text}
                        </span>
                        {isCorrectOption && (
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400 mt-1" />
                        )}
                        {isWrongSelected && (
                          <XCircle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400 mt-1" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Optional Confidence Selector & Submit Button (before answering) */}
                {!currentFeedback && (
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border-default)] pt-4">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-[var(--color-text-muted)] mr-1">
                        {L({ pt: 'Certeza (opcional):', en: 'Confidence (optional):', fr: 'Certitude (facultatif) :' })}
                      </span>
                      {confidenceOptions.map((c) => {
                        const active = confidenceLevel === c.id;
                        return (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => setConfidenceLevel(active ? undefined : c.id)}
                            className={`rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                              active
                                ? 'border-[var(--color-action-primary)] bg-[var(--color-action-primary)]/10 text-[var(--color-action-primary)]'
                                : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                            }`}
                          >
                            {c.label}
                          </button>
                        );
                      })}
                    </div>

                    <Button
                      size="sm"
                      variant="primary"
                      disabled={!selectedOption || isSubmitting}
                      onClick={handleSubmitAnswer}
                    >
                      {isSubmitting ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4" />
                      )}
                      <span>
                        {L({ pt: 'Submeter resposta', en: 'Submit answer', fr: 'Soumettre la réponse' })}
                      </span>
                    </Button>
                  </div>
                )}
              </div>

              {/* SCR-37: Justified Pedagogical Feedback & Optional Socratic Reflection */}
              {currentFeedback && (
                <div className="rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] overflow-hidden shadow-xs">
                  {/* Result Banner (Icon + Text, constructive tone) */}
                  <div
                    className={`flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-[var(--color-border-default)] ${
                      currentFeedback.isCorrect
                        ? 'bg-emerald-50/80 dark:bg-emerald-950/35 text-emerald-900 dark:text-emerald-200'
                        : 'bg-amber-50/80 dark:bg-amber-950/35 text-amber-950 dark:text-amber-200'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-sm font-bold">
                      {currentFeedback.isCorrect ? (
                        <>
                          <CheckCircle2 className="h-4 w-4 shrink-0" />
                          <span>
                            {L({
                              pt: `Resposta Correta (${currentFeedback.correctOptionId})`,
                              en: `Correct Answer (${currentFeedback.correctOptionId})`,
                              fr: `Bonne réponse (${currentFeedback.correctOptionId})`,
                            })}
                          </span>
                        </>
                      ) : (
                        <>
                          <XCircle className="h-4 w-4 shrink-0" />
                          <span>
                            {L({
                              pt: `Resposta Incorreta · Selecionou ${currentFeedback.selectedOptionId}, correta é ${currentFeedback.correctOptionId}`,
                              en: `Incorrect · You chose ${currentFeedback.selectedOptionId}, correct is ${currentFeedback.correctOptionId}`,
                              fr: `Incorrect · Vous avez choisi ${currentFeedback.selectedOptionId}, la bonne réponse est ${currentFeedback.correctOptionId}`,
                            })}
                          </span>
                        </>
                      )}
                    </div>

                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold opacity-90">
                      <Lock className="h-3.5 w-3.5" />
                      <span>
                        {currentFeedback.conceptStatus === 'demonstrated'
                          ? L({ pt: 'Conceito demonstrado', en: 'Concept demonstrated', fr: 'Concept maîtrisé' })
                          : L({ pt: 'Conceito a rever', en: 'Needs review', fr: 'Concept à réviser' })}
                      </span>
                    </div>
                  </div>

                  <div className="p-5 space-y-5">
                    {/* Justification of Correct Answer */}
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-action-primary)]">
                        {L({
                          pt: 'Justificação da Resposta Correta',
                          en: 'Why the Correct Answer Is Right',
                          fr: 'Justification de la bonne réponse',
                        })}
                      </p>
                      <p className="text-sm leading-relaxed text-[var(--color-text-primary)]">
                        {currentFeedback.correctJustification}
                      </p>
                    </div>

                    {/* Individual Explanations for ALL 4 Alternatives (A, B, C, D) */}
                    <div className="space-y-2">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                        {L({
                          pt: 'Análise de Cada Alternativa',
                          en: 'Breakdown of Every Alternative',
                          fr: 'Analyse de chaque option',
                        })}
                      </p>
                      <div className="grid grid-cols-1 gap-2">
                        {(['A', 'B', 'C', 'D'] as QuizOptionId[]).map((optId) => {
                          const isKey = optId === currentFeedback.correctOptionId;
                          const isPicked = optId === currentFeedback.selectedOptionId;
                          return (
                            <div
                              key={optId}
                              className={`flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed ${
                                isKey
                                  ? 'border-emerald-300/80 bg-emerald-50/50 dark:border-emerald-700/60 dark:bg-emerald-950/25'
                                  : isPicked
                                    ? 'border-amber-300/80 bg-amber-50/50 dark:border-amber-700/60 dark:bg-amber-950/25'
                                    : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]'
                              }`}
                            >
                              <span
                                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded font-mono text-[11px] font-bold ${
                                  isKey
                                    ? 'bg-emerald-600 text-white'
                                    : isPicked
                                      ? 'bg-amber-600 text-white'
                                      : 'bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] border border-[var(--color-border-default)]'
                                }`}
                              >
                                {optId}
                              </span>
                              <div className="flex-1 space-y-0.5">
                                <p className="font-semibold text-[var(--color-text-primary)]">
                                  {isKey
                                    ? L({ pt: 'Alternativa correta', en: 'Correct alternative', fr: 'Bonne option' })
                                    : isPicked
                                      ? L({ pt: 'A sua escolha (incorreta)', en: 'Your selection (incorrect)', fr: 'Votre choix (incorrect)' })
                                      : L({ pt: 'Alternativa incorreta', en: 'Incorrect alternative', fr: 'Option incorrecte' })}
                                </p>
                                <p className="text-[var(--color-text-secondary)]">
                                  {currentFeedback.optionExplanations[optId]}
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Optional Socratic Reflection (NEVER blocks progression) */}
                    {currentFeedback.socraticPrompt && (
                      <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-action-primary)]">
                            {L({
                              pt: 'Reflexão Socrática (Opcional)',
                              en: 'Socratic Reflection (Optional)',
                              fr: 'Réflexion socratique (Facultatif)',
                            })}
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              onAskTutor(
                                L({
                                  pt: `Sobre a pergunta do quiz "${currentQuestion.prompt}" (conceito: ${currentFeedback.evaluatedConcept}), quero explorar a reflexão socrática: "${currentFeedback.socraticPrompt}"`,
                                  en: `Regarding the quiz question "${currentQuestion.prompt}" (concept: ${currentFeedback.evaluatedConcept}), I'd like to explore the Socratic prompt: "${currentFeedback.socraticPrompt}"`,
                                  fr: `À propos de la question « ${currentQuestion.prompt} » (concept : ${currentFeedback.evaluatedConcept}), je souhaite explorer la réflexion socratique : « ${currentFeedback.socraticPrompt} »`,
                                }),
                              )
                            }
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-action-primary)] hover:underline cursor-pointer"
                          >
                            <MessageSquare className="h-3.5 w-3.5" />
                            <span>
                              {L({
                                pt: 'Discutir com o Tutor Kudu',
                                en: 'Discuss with Tutor Kudu',
                                fr: 'Discuter avec le Tuteur Kudu',
                              })}
                            </span>
                          </button>
                        </div>
                        <p className="text-xs leading-relaxed text-[var(--color-text-primary)]">
                          {currentFeedback.socraticPrompt}
                        </p>
                      </div>
                    )}

                    {/* Source Link + Next / Complete Quiz Footer */}
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border-default)] pt-4">
                      {currentFeedback.sourceReference ? (
                        <button
                          type="button"
                          onClick={() => onOpenSourceDocument(currentFeedback.sourceReference!.documentId)}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-action-primary)] hover:underline cursor-pointer"
                        >
                          <BookOpen className="h-3.5 w-3.5" />
                          <span>
                            {currentFeedback.sourceReference.documentTitle}
                            {currentFeedback.sourceReference.pageNumbers?.length
                              ? ` · p. ${currentFeedback.sourceReference.pageNumbers.join(', ')}`
                              : ''}
                          </span>
                        </button>
                      ) : (
                        <span className="text-xs text-[var(--color-text-muted)]">
                          {currentFeedback.nextRecommendedAction}
                        </span>
                      )}

                      <div className="flex items-center gap-2">
                        {currentIndex < questions.length - 1 && (
                          <Button
                            size="sm"
                            variant={allQuestionsAnswered ? 'secondary' : 'primary'}
                            onClick={() => goToQuestion(currentIndex + 1)}
                          >
                            <span>
                              {L({ pt: 'Próxima pergunta', en: 'Next question', fr: 'Question suivante' })}
                            </span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Button>
                        )}

                        {allQuestionsAnswered && activeAttempt?.status !== 'completed' && (
                          <Button
                            size="sm"
                            variant="primary"
                            disabled={isCompleting}
                            onClick={handleCompleteQuiz}
                          >
                            {isCompleting ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <CheckCircle2 className="h-3.5 w-3.5" />
                            )}
                            <span>
                              {L({ pt: 'Finalizar Quiz', en: 'Finish Quiz', fr: 'Terminer le quiz' })}
                            </span>
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {!activeQuiz && !isGenerating && (
            <div className="rounded-xl border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] p-8 text-center space-y-2">
              <ClipboardCheck className="mx-auto h-7 w-7 text-[var(--color-text-muted)]" />
              <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                {L({
                  pt: 'Nenhum quiz gerado para esta seleção',
                  en: 'No quiz generated for this selection yet',
                  fr: 'Aucun quiz généré pour cette sélection',
                })}
              </p>
              <p className="text-xs text-[var(--color-text-secondary)]">
                {L({
                  pt: 'Configure a quantidade de perguntas e clique em "Gerar Quiz Validado com IA" acima.',
                  en: 'Choose the question count and click "Generate Verified Quiz" above.',
                  fr: 'Choisissez le nombre de questions et cliquez sur « Générer un Quiz vérifié » ci-dessus.',
                })}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
