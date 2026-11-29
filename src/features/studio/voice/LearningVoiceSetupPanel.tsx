import React from 'react';
import {
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  FileText,
  GraduationCap,
  History,
  MessageCircleQuestion,
  PenTool,
} from 'lucide-react';
import { pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
import type {
  KuduVoiceSessionRecord,
  LearningVoiceActivityType,
  LearningVoiceAvailableContextsResponse,
} from '@/src/types/contracts';

export type LearningVoiceContextPickerKind = 'topic' | 'document' | 'course' | 'exercise';

export interface LearningVoiceSetupState {
  activityType: LearningVoiceActivityType;
  contextKind: LearningVoiceContextPickerKind;
  topic: string;
  documentId: string;
  courseId: string;
  lessonId: string;
  exerciseId: string;
  socraticEnabled: boolean;
}

interface LearningVoiceSetupPanelProps {
  value: LearningVoiceSetupState;
  onChange: (next: LearningVoiceSetupState) => void;
  availableContexts: LearningVoiceAvailableContextsResponse | null;
  loadingContexts: boolean;
  pastSessions: KuduVoiceSessionRecord[];
  onInspectPastSession: (record: KuduVoiceSessionRecord) => void;
}

export function LearningVoiceSetupPanel({
  value,
  onChange,
  availableContexts,
  loadingContexts,
  pastSessions,
  onInspectPastSession,
}: LearningVoiceSetupPanelProps) {
  const { locale } = useApp();
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  const activities: Array<{
    id: LearningVoiceActivityType;
    title: string;
    subtitle: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'oral_practice',
      title: L({
        pt: 'Prática Oral',
        en: 'Oral Practice',
        fr: 'Pratique orale',
      }),
      subtitle: L({
        pt: 'Explicar por palavras próprias e aprofundar com perguntas.',
        en: 'Explain in your own words and refine with follow-ups.',
        fr: 'Expliquer avec vos propres mots et affiner par questions.',
      }),
      icon: <MessageCircleQuestion className="h-3.5 w-3.5 shrink-0" />,
    },
    {
      id: 'guided_exercise',
      title: L({
        pt: 'Exercícios Guiados',
        en: 'Guided Exercises',
        fr: 'Exercices guidés',
      }),
      subtitle: L({
        pt: 'Resolver passo a passo com pistas progressivas.',
        en: 'Solve step by step with progressive hints.',
        fr: 'Résoudre étape par étape avec indices progressifs.',
      }),
      icon: <PenTool className="h-3.5 w-3.5 shrink-0" />,
    },
    {
      id: 'oral_knowledge_check',
      title: L({
        pt: 'Verificação Oral',
        en: 'Oral Knowledge Check',
        fr: 'Vérification orale',
      }),
      subtitle: L({
        pt: 'Demonstrar aprendizagem com critérios explícitos.',
        en: 'Demonstrate understanding against explicit criteria.',
        fr: 'Démontrer vos acquis selon des critères explicites.',
      }),
      icon: <ClipboardCheck className="h-3.5 w-3.5 shrink-0" />,
    },
  ];

  const documents = availableContexts?.documents ?? [];
  const courses = availableContexts?.courses ?? [];
  const exercises = availableContexts?.exercises ?? [];

  const selectedCourse = courses.find((c) => c.id === value.courseId) ?? null;
  const lessonsInCourse = selectedCourse
    ? selectedCourse.modules.flatMap((m) =>
        m.lessons.map((l) => ({
          id: l.id,
          moduleId: m.id,
          label: `${m.title} · ${l.title}`,
        })),
      )
    : [];

  const contextTabs: Array<{
    id: LearningVoiceContextPickerKind;
    label: string;
    count?: number;
    disabled?: boolean;
    icon: React.ReactNode;
  }> = [
    {
      id: 'topic',
      label: L({ pt: 'Tema', en: 'Topic', fr: 'Sujet' }),
      icon: <Compass className="h-3 w-3 shrink-0" />,
    },
    {
      id: 'document',
      label: L({ pt: 'Doc', en: 'Doc', fr: 'Doc' }),
      count: documents.length,
      disabled: documents.length === 0,
      icon: <FileText className="h-3 w-3 shrink-0" />,
    },
    {
      id: 'course',
      label: L({ pt: 'Curso', en: 'Course', fr: 'Cours' }),
      count: courses.length,
      disabled: courses.length === 0,
      icon: <GraduationCap className="h-3 w-3 shrink-0" />,
    },
    {
      id: 'exercise',
      label: L({ pt: 'Exercício', en: 'Exercise', fr: 'Exercice' }),
      count: exercises.length,
      disabled: exercises.length === 0,
      icon: <BookOpen className="h-3 w-3 shrink-0" />,
    },
  ];

  const lvHistory = pastSessions
    .filter((s) => s.mode === 'oral_assessment' && s.learningVoice?.evaluation)
    .slice(0, 3);

  return (
    <div className="space-y-3">
      {/* 1. Choose 1 of 3 Learning Voice V3 Experiences */}
      <div className="space-y-1.5">
        <p className="text-[11px] font-semibold text-[var(--color-text-secondary)]">
          {L({
            pt: '1. Escolhe a actividade de aprendizagem oral',
            ptPT: '1. Escolhe a atividade de aprendizagem oral',
            en: '1. Choose your oral learning activity',
            fr: '1. Choisissez votre activité d’apprentissage oral',
          })}
        </p>
        <div className="grid grid-cols-1 gap-1.5">
          {activities.map((act) => {
            const active = value.activityType === act.id;
            return (
              <button
                key={act.id}
                type="button"
                onClick={() => onChange({ ...value, activityType: act.id })}
                className={`flex items-start gap-2.5 rounded-lg border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                  active
                    ? 'border-[var(--color-action-primary)] bg-[var(--color-action-primary)]/10 text-[var(--color-text-primary)]'
                    : 'border-[var(--color-border-default)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:border-[var(--color-border-strong)]'
                }`}
              >
                <span
                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md ${
                    active
                      ? 'bg-[var(--color-action-primary)] text-white'
                      : 'bg-[var(--color-bg-subtle)] text-[var(--color-action-primary)]'
                  }`}
                >
                  {act.icon}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-bold text-[var(--color-text-primary)]">
                      {act.title}
                    </span>
                    {active && (
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--color-action-primary)]" />
                    )}
                  </div>
                  <p className="text-[10px] leading-snug text-[var(--color-text-secondary)]">
                    {act.subtitle}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Choose Real Learning Context */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-semibold text-[var(--color-text-secondary)]">
            {L({
              pt: '2. Contexto de estudo',
              en: '2. Learning context',
              fr: '2. Contexte d’étude',
            })}
          </p>
          {loadingContexts && (
            <span className="text-[10px] text-[var(--color-text-muted)]">
              {L({ pt: 'A carregar...', en: 'Loading...', fr: 'Chargement...' })}
            </span>
          )}
        </div>

        <div className="grid grid-cols-4 gap-1 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-1">
          {contextTabs.map((tab) => {
            const active = value.contextKind === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                disabled={tab.disabled}
                onClick={() => {
                  const next: LearningVoiceSetupState = { ...value, contextKind: tab.id };
                  if (tab.id === 'document' && !next.documentId && documents[0]) {
                    next.documentId = documents[0].id;
                  }
                  if (tab.id === 'course' && !next.courseId && courses[0]) {
                    next.courseId = courses[0].id;
                  }
                  if (tab.id === 'exercise' && !next.exerciseId && exercises[0]) {
                    next.exerciseId = exercises[0].id;
                  }
                  onChange(next);
                }}
                className={`inline-flex items-center justify-center gap-1 rounded-md px-1.5 py-1 text-[10px] font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  active
                    ? 'bg-[var(--color-bg-navy)] text-white'
                    : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                {tab.icon}
                <span className="truncate">{tab.label}</span>
                {typeof tab.count === 'number' && tab.count > 0 && (
                  <span className="opacity-75">({tab.count})</span>
                )}
              </button>
            );
          })}
        </div>

        {value.contextKind === 'topic' && (
          <input
            type="text"
            value={value.topic}
            onChange={(e) => onChange({ ...value, topic: e.target.value })}
            maxLength={180}
            placeholder={L({
              pt: 'Ex.: Fotossíntese, Lei da Procura, Equações de 1º grau...',
              en: 'e.g., Photosynthesis, Law of Demand, Linear equations...',
              fr: 'Ex. : Photosynthèse, Loi de la demande, Équations linéaires...',
            })}
            className="h-9 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-2.5 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
          />
        )}

        {value.contextKind === 'document' && (
          <select
            value={value.documentId}
            onChange={(e) => onChange({ ...value, documentId: e.target.value })}
            className="h-9 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-2.5 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none cursor-pointer"
          >
            {documents.map((doc) => (
              <option key={doc.id} value={doc.id}>
                {doc.title} ({doc.format.toUpperCase()})
              </option>
            ))}
          </select>
        )}

        {value.contextKind === 'course' && (
          <div className="space-y-1.5">
            <select
              value={value.courseId}
              onChange={(e) =>
                onChange({ ...value, courseId: e.target.value, lessonId: '' })
              }
              className="h-9 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-2.5 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none cursor-pointer"
            >
              {courses.map((course) => (
                <option key={course.id} value={course.id}>
                  {course.title}
                </option>
              ))}
            </select>
            {lessonsInCourse.length > 0 && (
              <select
                value={value.lessonId}
                onChange={(e) => onChange({ ...value, lessonId: e.target.value })}
                className="h-8 w-full rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-2.5 text-[11px] text-[var(--color-text-secondary)] focus:border-[var(--color-action-primary)] focus:outline-none cursor-pointer"
              >
                <option value="">
                  {L({
                    pt: 'Todo o curso (visão geral)',
                    en: 'Entire course (overview)',
                    fr: 'Tout le cours (vue générale)',
                  })}
                </option>
                {lessonsInCourse.map((les) => (
                  <option key={les.id} value={les.id}>
                    {les.label}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}

        {value.contextKind === 'exercise' && (
          <select
            value={value.exerciseId}
            onChange={(e) => onChange({ ...value, exerciseId: e.target.value })}
            className="h-9 w-full rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-2.5 text-xs text-[var(--color-text-primary)] focus:border-[var(--color-action-primary)] focus:outline-none cursor-pointer"
          >
            {exercises.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {ex.title} ({ex.itemCount}{' '}
                {ex.exerciseType === 'multiple_choice_quiz'
                  ? L({ pt: 'questões', en: 'questions', fr: 'questions' })
                  : 'flashcards'}
                )
              </option>
            ))}
          </select>
        )}
      </div>

      {/* 3. Socratic Strategy Toggle (Reuses existing Socratic Mode) */}
      <label className="flex items-start justify-between gap-2.5 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 py-2 cursor-pointer">
        <div className="space-y-0.5">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[var(--color-text-primary)]">
            <Compass className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
            <span>
              {L({
                pt: 'Orientação Socrática (perguntas primeiro)',
                en: 'Socratic Guidance (question-first)',
                fr: 'Guidage socratique (questions d’abord)',
              })}
            </span>
          </span>
          <p className="text-[10px] leading-snug text-[var(--color-text-muted)]">
            {L({
              pt: 'Kudu guia com pistas graduais e dá explicação directa sempre que pedires.',
              ptPT: 'Kudu guia com pistas graduais e dá explicação direta sempre que pedires.',
              en: 'Kudu guides with progressive hints and gives a direct explanation whenever you ask.',
              fr: 'Kudu guide avec des indices progressifs et donne une explication directe sur demande.',
            })}
          </p>
        </div>
        <input
          type="checkbox"
          checked={value.socraticEnabled}
          onChange={(e) => onChange({ ...value, socraticEnabled: e.target.checked })}
          className="mt-1 h-4 w-4 accent-[var(--color-action-primary)] cursor-pointer"
        />
      </label>

      {/* Optional Past Learning Voice Sessions Quick Access */}
      {lvHistory.length > 0 && (
        <div className="space-y-1.5 pt-1 border-t border-[var(--color-border-default)]">
          <p className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--color-text-muted)]">
            <History className="h-3 w-3" />
            <span>
              {L({
                pt: 'Sessões Learning Voice recentes',
                en: 'Recent Learning Voice sessions',
                fr: 'Sessions Learning Voice récentes',
              })}
            </span>
          </p>
          <div className="space-y-1">
            {lvHistory.map((item) => {
              const lv = item.learningVoice!;
              const stateBadge =
                lv.evaluation?.learningState === 'demonstrated_understanding'
                  ? L({ pt: 'Compreensão', en: 'Demonstrated', fr: 'Démontrée' })
                  : L({ pt: 'Exposição', en: 'Exposure', fr: 'Exposition' });
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onInspectPastSession(item)}
                  className="flex w-full items-center justify-between gap-2 rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-2.5 py-1.5 text-left text-[11px] hover:border-[var(--color-action-primary)] transition-colors cursor-pointer"
                >
                  <span className="truncate font-medium text-[var(--color-text-primary)]">
                    {lv.context.topic}
                  </span>
                  <span className="shrink-0 text-[10px] font-semibold text-[var(--color-action-primary)]">
                    {stateBadge}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
