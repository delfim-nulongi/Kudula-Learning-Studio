import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Eye,
  Filter,
  Layers,
  Loader2,
  MessageSquare,
  RotateCcw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { Button } from '@/src/components/ui/Button';
import { kudulaApi, KudulaApiError } from '@/src/lib/api/client';
import { pickLocale } from '@/src/lib/i18n';
import { emitKuduEvent } from '@/src/lib/kudu/kuduEventBus';
import { useApp } from '@/src/stores/appContext';
import type {
  CourseDifficultyLevel,
  FlashcardItem,
  FlashcardKnowledgeFocus,
  FlashcardRecallRating,
  LearningExerciseAttemptRecord,
  LearningExerciseClientView,
  LessonProgressRecord,
  LibraryDocument,
} from '@/src/types/contracts';
import {
  ActiveLearningOriginBar,
  type ActiveLearningSelection,
} from './ActiveLearningOriginBar';

interface FlashcardsViewProps {
  workspaceId: string;
  availableDocuments: LibraryDocument[];
  linkedDocumentIds: string[];
  onOpenSourceDocument: (docId: string) => void;
  onAskTutor: (prompt: string) => void;
}

export function FlashcardsView({
  workspaceId,
  availableDocuments,
  linkedDocumentIds,
  onOpenSourceDocument,
  onAskTutor,
}: FlashcardsViewProps) {
  const { locale, pushToast, practiceContext, clearPracticeContext } = useApp();
  const L = useCallback(
    <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map),
    [locale],
  );

  // Origin selection state (honors deep-links from Course Builder lesson cards!)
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
  const [cardCount, setCardCount] = useState<number>(6);
  const [difficultyLevel, setDifficultyLevel] = useState<CourseDifficultyLevel>('intermediate');
  const [knowledgeFocus, setKnowledgeFocus] = useState<FlashcardKnowledgeFocus>('mixed');
  const [requiredForCompletion, setRequiredForCompletion] = useState<boolean>(true);
  const [showConfigPanel, setShowConfigPanel] = useState<boolean>(false);

  // Loaded data
  const [savedDecks, setSavedDecks] = useState<LearningExerciseClientView[]>([]);
  const [loadingDecks, setLoadingDecks] = useState<boolean>(false);
  const [activeDeck, setActiveDeck] = useState<LearningExerciseClientView | null>(null);
  const [activeAttempt, setActiveAttempt] = useState<LearningExerciseAttemptRecord | null>(null);
  const [lessonProgress, setLessonProgress] = useState<LessonProgressRecord | null>(null);

  // Study session UI state
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [isSubmittingRating, setIsSubmittingRating] = useState<boolean>(false);
  const [isCompleting, setIsCompleting] = useState<boolean>(false);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [isRevealed, setIsRevealed] = useState<boolean>(false);
  const [reviewOnlyMissed, setReviewOnlyMissed] = useState<boolean>(false);
  const [sessionCompletedView, setSessionCompletedView] = useState<boolean>(false);
  const cardShownAtRef = useRef<number>(Date.now());
  const sessionStartedAtRef = useRef<number>(Date.now());

  // Load saved flashcard decks matching current origin filter
  const loadDecks = useCallback(async () => {
    setLoadingDecks(true);
    try {
      const filters: Parameters<typeof kudulaApi.listExercises>[0] = {
        exerciseType: 'flashcards',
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
      setSavedDecks(res.data);
      setActiveDeck((prev) => {
        if (prev && res.data.some((d) => d.id === prev.id)) {
          return res.data.find((d) => d.id === prev.id) ?? null;
        }
        return res.data[0] ?? null;
      });
    } catch {
      // Non-blocking
    } finally {
      setLoadingDecks(false);
    }
  }, [selection.originType, selection.lessonId, selection.moduleId, selection.courseId, workspaceId]);

  useEffect(() => {
    void loadDecks();
  }, [loadDecks]);

  // Load authoritative lesson progress when a lesson is selected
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

  // Sync activeAttempt when switching activeDeck
  useEffect(() => {
    if (!activeDeck) {
      setActiveAttempt(null);
      setSessionCompletedView(false);
      return;
    }
    const latest = activeDeck.latestAttempt ?? null;
    setActiveAttempt(latest);
    setCurrentIndex(0);
    setIsRevealed(false);
    setReviewOnlyMissed(false);
    setSessionCompletedView(latest?.status === 'completed');
    cardShownAtRef.current = Date.now();
    sessionStartedAtRef.current = Date.now();
  }, [activeDeck?.id]);

  const ratingsByCardId = useMemo(() => {
    const map = new Map<string, FlashcardRecallRating>();
    for (const r of activeAttempt?.flashcardReviews ?? []) {
      map.set(r.cardId, r.rating);
    }
    return map;
  }, [activeAttempt]);

  const allCards: FlashcardItem[] = activeDeck?.flashcards ?? [];

  const visibleCards = useMemo(() => {
    if (!reviewOnlyMissed) return allCards;
    return allCards.filter((c) => ratingsByCardId.get(c.id) === 'needs_review');
  }, [allCards, reviewOnlyMissed, ratingsByCardId]);

  const currentCard = visibleCards[Math.min(currentIndex, Math.max(0, visibleCards.length - 1))] ?? null;

  const knownCount = useMemo(
    () => allCards.filter((c) => ratingsByCardId.get(c.id) === 'known').length,
    [allCards, ratingsByCardId],
  );
  const needsReviewCount = useMemo(
    () => allCards.filter((c) => ratingsByCardId.get(c.id) === 'needs_review').length,
    [allCards, ratingsByCardId],
  );
  const totalRatedCount = ratingsByCardId.size;
  const allCardsRated = allCards.length > 0 && totalRatedCount >= allCards.length;

  const canGenerate =
    (selection.originType === 'document' && selection.sourceDocumentIds.length > 0) ||
    (selection.originType === 'course' && Boolean(selection.courseId)) ||
    (selection.originType === 'module' && Boolean(selection.courseId && selection.moduleId)) ||
    (selection.originType === 'lesson' &&
      Boolean(selection.courseId && selection.moduleId && selection.lessonId));

  const handleGenerate = async () => {
    if (!canGenerate) return;
    setIsGenerating(true);
    try {
      const res = await kudulaApi.generateFlashcards({
        workspaceId,
        originType: selection.originType,
        courseId: selection.courseId,
        moduleId: selection.moduleId,
        lessonId: selection.lessonId,
        sourceDocumentIds: selection.sourceDocumentIds,
        cardCount,
        difficultyLevel,
        locale,
        knowledgeFocus,
        requiredForCompletion,
      });
      const created = res.data;
      setSavedDecks((prev) => [created, ...prev]);
      setActiveDeck(created);
      setActiveAttempt(null);
      setSessionCompletedView(false);
      setShowConfigPanel(false);
      setCurrentIndex(0);
      setIsRevealed(false);

      if (selection.originType === 'lesson' && selection.lessonId) {
        const progRes = await kudulaApi.getLessonProgress(selection.lessonId);
        setLessonProgress(progRes.data);
      }

      pushToast({
        tone: 'success',
        title: L({
          pt: 'Deck de flashcards gerado',
          en: 'Flashcard deck generated',
          fr: 'Paquet de flashcards généré',
        }),
        description: L({
          pt: `${created.itemCount} cartões prontos para revisão ativa.`,
          en: `${created.itemCount} cards ready for active recall.`,
          fr: `${created.itemCount} cartes prêtes pour la révision active.`,
        }),
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Erro ao gerar flashcards',
          en: 'Failed to generate flashcards',
          fr: 'Échec de la génération des flashcards',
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

  const handleStartNewSession = async () => {
    if (!activeDeck) return;
    try {
      const res = await kudulaApi.startExerciseAttempt(activeDeck.id);
      setActiveAttempt(res.data);
      setSessionCompletedView(false);
      setReviewOnlyMissed(false);
      setCurrentIndex(0);
      setIsRevealed(false);
      cardShownAtRef.current = Date.now();
      sessionStartedAtRef.current = Date.now();
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({ pt: 'Não foi possível iniciar sessão', en: 'Could not start session', fr: 'Impossible de démarrer la session' }),
        description: err instanceof KudulaApiError ? err.problem.detail : undefined,
      });
    }
  };

  const handleRevealCard = () => {
    if (!currentCard || !activeDeck) return;
    setIsRevealed((prev) => {
      const next = !prev;
      if (next) {
        void kudulaApi
          .recordLearningTelemetry({
            courseId: activeDeck.courseId,
            moduleId: activeDeck.moduleId,
            lessonId: activeDeck.lessonId,
            exerciseId: activeDeck.id,
            eventType: 'flashcard_revealed',
            result: currentCard.id,
            durationMs: Date.now() - cardShownAtRef.current,
          })
          .catch(() => {});
      }
      return next;
    });
  };

  const handleRateCard = async (rating: FlashcardRecallRating) => {
    if (!activeDeck || !currentCard || isSubmittingRating) return;
    setIsSubmittingRating(true);
    try {
      let attemptId = activeAttempt?.status === 'in_progress' ? activeAttempt.id : undefined;
      if (!attemptId) {
        const started = await kudulaApi.startExerciseAttempt(activeDeck.id);
        attemptId = started.data.id;
        setActiveAttempt(started.data);
        sessionStartedAtRef.current = Date.now();
      }
      const res = await kudulaApi.recordFlashcardReview(activeDeck.id, {
        attemptId,
        cardId: currentCard.id,
        rating,
        responseTimeMs: Math.max(0, Date.now() - cardShownAtRef.current),
      });
      setActiveAttempt(res.data.attempt);
      if (res.data.lessonProgress) setLessonProgress(res.data.lessonProgress);
      if (rating === 'needs_review') {
        emitKuduEvent({
          type: 'flashcard_reviewed',
          source: 'FlashcardsView',
          needsGuidance: true,
        });
      }

      // Advance smoothly to next card if available
      if (currentIndex < visibleCards.length - 1) {
        setCurrentIndex((i) => i + 1);
        setIsRevealed(false);
        cardShownAtRef.current = Date.now();
      } else if (reviewOnlyMissed) {
        // Stay at end of missed list or exit if none left
        const stillMissed = res.data.attempt.needsReviewItemIds.length;
        if (stillMissed === 0) {
          setReviewOnlyMissed(false);
          setCurrentIndex(0);
          setIsRevealed(false);
        } else {
          setCurrentIndex(0);
          setIsRevealed(false);
        }
      }
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({ pt: 'Erro ao registar avaliação', en: 'Failed to save rating', fr: 'Échec de l’enregistrement' }),
        description: err instanceof KudulaApiError ? err.problem.detail : undefined,
      });
    } finally {
      setIsSubmittingRating(false);
    }
  };

  const handleCompleteSession = async () => {
    if (!activeDeck || !activeAttempt || isCompleting) return;
    setIsCompleting(true);
    try {
      const durationSeconds = Math.max(
        1,
        Math.round((Date.now() - sessionStartedAtRef.current) / 1000),
      );
      const res = await kudulaApi.completeFlashcardSession(activeDeck.id, {
        attemptId: activeAttempt.id,
        durationSeconds,
      });
      setActiveAttempt(res.data.attempt);
      if (res.data.lessonProgress) setLessonProgress(res.data.lessonProgress);
      setSessionCompletedView(true);
      await loadDecks();

      if (res.data.attempt.scorePercent >= 70) {
        emitKuduEvent({
          type: 'flashcard_deck_mastered',
          source: 'FlashcardsView',
          confirmed: true,
          scorePercent: res.data.attempt.scorePercent,
        });
      } else {
        emitKuduEvent({
          type: 'flashcard_reviewed',
          source: 'FlashcardsView',
          needsGuidance: true,
        });
      }

      pushToast({
        tone: 'success',
        title: L({
          pt: 'Sessão de flashcards concluída',
          en: 'Flashcard session completed',
          fr: 'Session de flashcards terminée',
        }),
        description: res.data.lessonProgress
          ? L({
              pt: `Progresso da lição atualizado para ${Math.round(res.data.lessonProgress.progressPercent)}%.`,
              en: `Lesson progress updated to ${Math.round(res.data.lessonProgress.progressPercent)}%.`,
              fr: `Progression de la leçon mise à jour à ${Math.round(res.data.lessonProgress.progressPercent)} %.`,
            })
          : undefined,
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({ pt: 'Não foi possível concluir a sessão', en: 'Could not finish session', fr: 'Impossible de terminer la session' }),
        description: err instanceof KudulaApiError ? err.problem.detail : undefined,
      });
    } finally {
      setIsCompleting(false);
    }
  };

  const handleDeleteDeck = async (exerciseId: string) => {
    try {
      const res = await kudulaApi.deleteExercise(exerciseId);
      setSavedDecks((prev) => prev.filter((d) => d.id !== exerciseId));
      if (activeDeck?.id === exerciseId) {
        setActiveDeck(null);
        setActiveAttempt(null);
      }
      if (res.data.lessonProgress) setLessonProgress(res.data.lessonProgress);
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({ pt: 'Erro ao eliminar deck', en: 'Failed to delete deck', fr: 'Échec de la suppression' }),
        description: err instanceof KudulaApiError ? err.problem.detail : undefined,
      });
    }
  };

  const handleSelectDeck = async (ex: LearningExerciseClientView) => {
    try {
      const fresh = await kudulaApi.getExercise(ex.id);
      setActiveDeck(fresh.data);
      setShowConfigPanel(false);
    } catch {
      setActiveDeck(ex);
      setShowConfigPanel(false);
    }
  };

  const focusOptions: Array<{ value: FlashcardKnowledgeFocus; label: string }> = [
    { value: 'mixed', label: L({ pt: 'Equilibrado', en: 'Balanced', fr: 'Équilibré' }) },
    { value: 'definitions', label: L({ pt: 'Definições', en: 'Definitions', fr: 'Définitions' }) },
    { value: 'concepts', label: L({ pt: 'Conceitos', en: 'Concepts', fr: 'Concepts' }) },
    { value: 'relationships', label: L({ pt: 'Relações', en: 'Relationships', fr: 'Relations' }) },
    { value: 'application', label: L({ pt: 'Aplicação', en: 'Application', fr: 'Application' }) },
  ];

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[var(--color-bg-subtle)]">
      <ActiveLearningOriginBar
        workspaceId={workspaceId}
        exerciseType="flashcards"
        availableDocuments={availableDocuments}
        linkedDocumentIds={linkedDocumentIds}
        selection={selection}
        onChangeSelection={setSelection}
        savedExercises={savedDecks}
        selectedExerciseId={activeDeck?.id ?? null}
        onSelectExercise={handleSelectDeck}
        onDeleteExercise={handleDeleteDeck}
        lessonProgress={lessonProgress}
        loadingExercises={loadingDecks}
      />

      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
        <div className="mx-auto max-w-4xl space-y-5">
          {/* Header & Generator Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold tracking-tight text-[var(--color-text-primary)]">
                {activeDeck
                  ? activeDeck.title
                  : L({
                      pt: 'Flashcards de Revisão Ativa',
                      en: 'Active Recall Flashcards',
                      fr: 'Flashcards de révision active',
                    })}
              </h2>
              <p className="text-xs text-[var(--color-text-secondary)] mt-0.5">
                {activeDeck
                  ? `${activeDeck.originTitle} · ${activeDeck.itemCount} ${L({ pt: 'cartões', en: 'cards', fr: 'cartes' })}${
                      activeDeck.requiredForCompletion
                        ? ` · ${L({ pt: 'Conta para conclusão da lição', en: 'Counts toward lesson completion', fr: 'Compte pour la complétion' })}`
                        : ` · ${L({ pt: 'Prática opcional', en: 'Optional practice', fr: 'Pratique facultative' })}`
                    }`
                  : L({
                      pt: 'Transforme lições, módulos ou documentos em cartões estruturados de frente e verso com verificação de fontes.',
                      en: 'Turn lessons, modules, or documents into grounded front/back active-recall flashcards.',
                      fr: 'Transformez leçons, modules ou documents en flashcards recto/verso ancrées dans vos sources.',
                    })}
              </p>
            </div>

            <Button
              size="sm"
              variant={activeDeck ? 'secondary' : 'primary'}
              onClick={() => setShowConfigPanel((v) => !v)}
              className="whitespace-nowrap shrink-0"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>
                {showConfigPanel
                  ? L({ pt: 'Fechar gerador', en: 'Close generator', fr: 'Fermer le générateur' })
                  : L({ pt: 'Gerar novos Flashcards', en: 'Generate Flashcards', fr: 'Générer des Flashcards' })}
              </span>
            </Button>
          </div>

          {/* Generator Config Card */}
          {(showConfigPanel || !activeDeck) && (
            <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 shadow-xs space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1.5">
                    {L({ pt: 'Quantidade de cartões', en: 'Number of cards', fr: 'Nombre de cartes' })}
                  </label>
                  <select
                    value={cardCount}
                    onChange={(e) => setCardCount(Number(e.target.value))}
                    className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3 py-2 text-xs font-semibold text-[var(--color-text-primary)]"
                  >
                    {[3, 5, 6, 8, 10, 12].map((n) => (
                      <option key={n} value={n}>
                        {n} {L({ pt: 'cartões', en: 'cards', fr: 'cartes' })}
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

                <div>
                  <label className="block text-xs font-semibold text-[var(--color-text-secondary)] mb-1.5">
                    {L({ pt: 'Foco de conhecimento', en: 'Knowledge focus', fr: 'Axe de connaissance' })}
                  </label>
                  <select
                    value={knowledgeFocus}
                    onChange={(e) => setKnowledgeFocus(e.target.value as FlashcardKnowledgeFocus)}
                    className="w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3 py-2 text-xs font-semibold text-[var(--color-text-primary)]"
                  >
                    {focusOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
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
                  onClick={handleGenerate}
                >
                  {isGenerating ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>
                        {L({
                          pt: 'A estruturar flashcards com IA...',
                          en: 'Generating grounded flashcards...',
                          fr: 'Génération des flashcards...',
                        })}
                      </span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4" />
                      <span>
                        {L({
                          pt: 'Gerar Flashcards com IA',
                          en: 'Generate Flashcards with AI',
                          fr: 'Générer les Flashcards avec l’IA',
                        })}
                      </span>
                    </>
                  )}
                </Button>
              </div>
            </div>
          )}

          {/* Coverage Warning if source was thin */}
          {activeDeck?.sourceCoverageWarning && (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-300/70 bg-amber-50/70 dark:border-amber-700/60 dark:bg-amber-950/30 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{activeDeck.sourceCoverageWarning}</span>
            </div>
          )}

          {/* Session Completed Summary Screen */}
          {activeDeck && sessionCompletedView && activeAttempt && (
            <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 shadow-xs space-y-5">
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
                      pt: 'Resumo da Sessão de Revisão',
                      en: 'Review Session Summary',
                      fr: 'Résumé de la session de révision',
                    })}
                  </h3>
                </div>

                <div className="flex items-center gap-2">
                  <Button size="sm" variant="primary" onClick={handleStartNewSession}>
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>{L({ pt: 'Nova tentativa', en: 'New attempt', fr: 'Nouvelle tentative' })}</span>
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                    {L({ pt: 'Domínio na sessão', en: 'Session recall', fr: 'Maîtrise de la session' })}
                  </p>
                  <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-[var(--color-text-primary)]">
                    {activeAttempt.scorePercent}%
                  </p>
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    {activeAttempt.correctItems} {L({ pt: 'de', en: 'of', fr: 'sur' })} {activeAttempt.totalItems}{' '}
                    {L({ pt: 'lembrados', en: 'recalled', fr: 'retenus' })}
                  </p>
                </div>

                <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                    {L({ pt: 'Para rever', en: 'Needs review', fr: 'À réviser' })}
                  </p>
                  <p className="mt-1 text-2xl font-bold font-mono tabular-nums text-[var(--color-text-primary)]">
                    {activeAttempt.needsReviewItemIds.length}
                  </p>
                  <p className="text-xs text-[var(--color-text-secondary)]">
                    {activeAttempt.needsReviewItemIds.length === 0
                      ? L({ pt: 'Todos os conceitos consolidados', en: 'All concepts recalled', fr: 'Tous les concepts retenus' })
                      : L({ pt: 'Recomendado reforçar numa nova ronda', en: 'Recommended for another pass', fr: 'Recommandé pour une nouvelle passe' })}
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
                          pt: 'atividades obrigatórias',
                          en: 'required activities',
                          fr: 'activités requises',
                        })}`
                      : L({ pt: 'Atividade avulsa', en: 'Standalone activity', fr: 'Activité autonome' })}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Active Interactive Study Card */}
          {activeDeck && !sessionCompletedView && currentCard && (
            <div className="space-y-4">
              {/* Session Progress & Filter Strip */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-4 py-3">
                <div className="flex items-center gap-3 text-xs">
                  <span className="font-mono font-bold tabular-nums text-[var(--color-text-primary)]">
                    {L({ pt: 'Cartão', en: 'Card', fr: 'Carte' })} {currentIndex + 1}/{visibleCards.length}
                  </span>
                  <span className="text-[var(--color-text-muted)]">
                    · {knownCount} {L({ pt: 'sei', en: 'known', fr: 'acquis' })} · {needsReviewCount}{' '}
                    {L({ pt: 'rever', en: 'review', fr: 'à revoir' })}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {needsReviewCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setReviewOnlyMissed((v) => !v);
                        setCurrentIndex(0);
                        setIsRevealed(false);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        reviewOnlyMissed
                          ? 'border-[var(--color-action-primary)] bg-[var(--color-action-primary)]/10 text-[var(--color-action-primary)]'
                          : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                      }`}
                    >
                      <Filter className="h-3.5 w-3.5" />
                      <span>
                        {reviewOnlyMissed
                          ? L({ pt: 'Mostrar todos', en: 'Show all cards', fr: 'Afficher toutes' })
                          : L({
                              pt: `Rever apenas os que faltam (${needsReviewCount})`,
                              en: `Review missed only (${needsReviewCount})`,
                              fr: `Revoir ceux à réviser (${needsReviewCount})`,
                            })}
                      </span>
                    </button>
                  )}

                  {allCardsRated && (
                    <Button
                      size="sm"
                      variant="primary"
                      disabled={isCompleting}
                      onClick={handleCompleteSession}
                    >
                      {isCompleting ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {L({ pt: 'Concluir Sessão', en: 'Complete Session', fr: 'Terminer la session' })}
                      </span>
                    </Button>
                  )}
                </div>
              </div>

              {/* Progress Bar */}
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-border-default)]">
                <div
                  className="h-full bg-[var(--color-action-primary)] transition-all duration-300"
                  style={{
                    width: `${allCards.length > 0 ? Math.round((totalRatedCount / allCards.length) * 100) : 0}%`,
                  }}
                />
              </div>

              {/* Main Card Surface (Front + Revealable Back) */}
              <div className="rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] shadow-sm overflow-hidden">
                {/* Card Top Meta Bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-5 py-3">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-mono font-bold text-[var(--color-text-primary)]">
                      #{String(currentCard.orderIndex + 1).padStart(2, '0')}
                    </span>
                    <span className="text-[var(--color-text-muted)]">·</span>
                    <span className="font-semibold text-[var(--color-action-primary)]">
                      {currentCard.conceptTag}
                    </span>
                    {ratingsByCardId.has(currentCard.id) && (
                      <>
                        <span className="text-[var(--color-text-muted)]">·</span>
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            ratingsByCardId.get(currentCard.id) === 'known'
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-amber-700 dark:text-amber-400'
                          }`}
                        >
                          {ratingsByCardId.get(currentCard.id) === 'known' ? (
                            <>
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              {L({ pt: 'Sei', en: 'Known', fr: 'Acquis' })}
                            </>
                          ) : (
                            <>
                              <RotateCcw className="h-3.5 w-3.5" />
                              {L({ pt: 'Rever', en: 'Needs review', fr: 'À revoir' })}
                            </>
                          )}
                        </span>
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleRevealCard}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--color-text-primary)] hover:border-[var(--color-action-primary)] hover:text-[var(--color-action-primary)] transition-colors cursor-pointer"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    <span>
                      {isRevealed
                        ? L({ pt: 'Ocultar resposta', en: 'Hide answer', fr: 'Masquer la réponse' })
                        : L({ pt: 'Virar cartão', en: 'Reveal answer', fr: 'Retourner la carte' })}
                    </span>
                  </button>
                </div>

                {/* Two-part Editorial Front / Back Layout */}
                <div className="p-6 sm:p-8 space-y-6">
                  {/* Front (Always visible) */}
                  <div className="space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-text-muted)]">
                      {L({
                        pt: 'Frente · Pergunta de Recordação Ativa',
                        en: 'Front · Active Recall Prompt',
                        fr: 'Recto · Question de rappel actif',
                      })}
                    </p>
                    <p className="text-lg sm:text-xl font-bold leading-snug text-[var(--color-text-primary)]">
                      {currentCard.front}
                    </p>
                  </div>

                  {/* Back (Hidden until revealed) */}
                  {!isRevealed ? (
                    <div className="rounded-xl border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] p-6 text-center space-y-3">
                      <p className="text-xs text-[var(--color-text-secondary)]">
                        {L({
                          pt: 'Tente formular mentalmente a resposta antes de virar o cartão.',
                          en: 'Try to recall the answer mentally before revealing the back.',
                          fr: 'Essayez de formuler mentalement la réponse avant de retourner la carte.',
                        })}
                      </p>
                      <Button size="sm" variant="primary" onClick={handleRevealCard}>
                        <Eye className="h-4 w-4" />
                        <span>
                          {L({ pt: 'Mostrar resposta', en: 'Reveal answer', fr: 'Afficher la réponse' })}
                        </span>
                      </Button>
                    </div>
                  ) : (
                    <div className="space-y-4 rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-5">
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--color-action-primary)]">
                          {L({
                            pt: 'Verso · Resposta Fundamentada',
                            en: 'Back · Grounded Answer',
                            fr: 'Verso · Réponse fondée',
                          })}
                        </p>
                        <p className="text-sm sm:text-base font-medium leading-relaxed text-[var(--color-text-primary)]">
                          {currentCard.back}
                        </p>
                      </div>

                      {currentCard.briefExplanation && (
                        <div className="border-t border-[var(--color-border-default)] pt-3 space-y-1">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                            {L({ pt: 'Explicação pedagógica', en: 'Pedagogical note', fr: 'Note pédagogique' })}
                          </p>
                          <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                            {currentCard.briefExplanation}
                          </p>
                        </div>
                      )}

                      {currentCard.simpleExample && (
                        <div className="border-t border-[var(--color-border-default)] pt-3 space-y-1">
                          <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                            {L({ pt: 'Exemplo prático', en: 'Concrete example', fr: 'Exemple concret' })}
                          </p>
                          <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                            {currentCard.simpleExample}
                          </p>
                        </div>
                      )}

                      {/* Source & Tutor Kudu quick actions */}
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border-default)] pt-3">
                        {currentCard.sourceReference ? (
                          <button
                            type="button"
                            onClick={() => onOpenSourceDocument(currentCard.sourceReference!.documentId)}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-action-primary)] hover:underline cursor-pointer"
                          >
                            <BookOpen className="h-3.5 w-3.5" />
                            <span>
                              {currentCard.sourceReference.documentTitle}
                              {currentCard.sourceReference.pageNumbers?.length
                                ? ` · p. ${currentCard.sourceReference.pageNumbers.join(', ')}`
                                : ''}
                            </span>
                          </button>
                        ) : (
                          <span />
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            onAskTutor(
                              L({
                                pt: `Estou a rever o flashcard sobre "${currentCard.conceptTag}": "${currentCard.front}". Podes dar-me outro exemplo ou ajudar-me a fixar melhor este conceito?`,
                                en: `I'm reviewing a flashcard on "${currentCard.conceptTag}": "${currentCard.front}". Can you give me another example to solidify this concept?`,
                                fr: `Je révise une flashcard sur « ${currentCard.conceptTag} » : « ${currentCard.front} ». Peux-tu me donner un autre exemple pour mieux retenir ce concept ?`,
                              }),
                            )
                          }
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-action-primary)] cursor-pointer"
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                          <span>
                            {L({
                              pt: 'Aprofundar com Tutor Kudu',
                              en: 'Explore with Tutor Kudu',
                              fr: 'Approfondir avec le Tuteur Kudu',
                            })}
                          </span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                {/* Self-Evaluation Action Bar (MVP 2 states: Known / Needs Review) */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-5 py-3.5">
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={currentIndex === 0}
                      onClick={() => {
                        setCurrentIndex((i) => Math.max(0, i - 1));
                        setIsRevealed(false);
                        cardShownAtRef.current = Date.now();
                      }}
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>{L({ pt: 'Anterior', en: 'Previous', fr: 'Précédent' })}</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={currentIndex >= visibleCards.length - 1}
                      onClick={() => {
                        setCurrentIndex((i) => Math.min(visibleCards.length - 1, i + 1));
                        setIsRevealed(false);
                        cardShownAtRef.current = Date.now();
                      }}
                    >
                      <span>{L({ pt: 'Próximo', en: 'Next', fr: 'Suivant' })}</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>

                  {isRevealed && (
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isSubmittingRating}
                        onClick={() => handleRateCard('needs_review')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/70 bg-amber-50 dark:bg-amber-950/40 dark:border-amber-600/60 px-3.5 py-2 text-xs font-bold text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/50 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <XCircle className="h-4 w-4" />
                        <span>
                          {L({
                            pt: 'Não sei / Preciso de rever',
                            en: 'Don’t know / Needs review',
                            fr: 'Je ne sais pas / À revoir',
                          })}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={isSubmittingRating}
                        onClick={() => handleRateCard('known')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/70 bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-700 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        <span>
                          {L({
                            pt: 'Sei / Lembrei-me',
                            en: 'I know / Recalled',
                            fr: 'Je sais / Retenu',
                          })}
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {!activeDeck && !isGenerating && (
            <div className="rounded-xl border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] p-8 text-center space-y-2">
              <Layers className="mx-auto h-7 w-7 text-[var(--color-text-muted)]" />
              <p className="text-sm font-semibold text-[var(--color-text-primary)]">
                {L({
                  pt: 'Nenhum deck de flashcards para esta seleção',
                  en: 'No flashcard decks for this selection yet',
                  fr: 'Aucun paquet de flashcards pour cette sélection',
                })}
              </p>
              <p className="text-xs text-[var(--color-text-secondary)]">
                {L({
                  pt: 'Configure o número de cartões e clique em "Gerar Flashcards com IA" acima.',
                  en: 'Choose the number of cards and click "Generate Flashcards with AI" above.',
                  fr: 'Choisissez le nombre de cartes et cliquez sur « Générer les Flashcards avec l’IA » ci-dessus.',
                })}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
