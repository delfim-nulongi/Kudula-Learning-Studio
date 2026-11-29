import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  HelpCircle,
  Info,
  Lightbulb,
  MessageCircleQuestion,
  PenTool,
  Quote,
} from 'lucide-react';
import { pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
import type {
  KuduVoiceSessionRecord,
  LearningVoiceCriterionStatus,
} from '@/src/types/contracts';

interface LearningVoiceSummaryCardProps {
  record: KuduVoiceSessionRecord;
}

export function LearningVoiceSummaryCard({ record }: LearningVoiceSummaryCardProps) {
  const { locale } = useApp();
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  const lv = record.learningVoice;
  const evaluation = lv?.evaluation;
  const summary = lv?.summary;

  if (!lv || !evaluation || !summary) return null;

  const activityMeta = {
    oral_practice: {
      label: L({
        pt: 'Prática Oral · Explicar para Aprender',
        en: 'Oral Practice · Explain to Learn',
        fr: 'Pratique orale · Expliquer pour apprendre',
      }),
      icon: <MessageCircleQuestion className="h-3.5 w-3.5" />,
    },
    guided_exercise: {
      label: L({
        pt: 'Exercícios Guiados · Aprender a Resolver',
        en: 'Guided Exercises · Learn by Solving',
        fr: 'Exercices guidés · Apprendre en résolvant',
      }),
      icon: <PenTool className="h-3.5 w-3.5" />,
    },
    oral_knowledge_check: {
      label: L({
        pt: 'Verificação Oral · Demonstrar Conhecimento',
        en: 'Oral Knowledge Check · Demonstrate Learning',
        fr: 'Vérification orale · Démontrer ses acquis',
      }),
      icon: <ClipboardCheck className="h-3.5 w-3.5" />,
    },
  }[lv.activityType];

  const stateBadge =
    evaluation.learningState === 'demonstrated_understanding'
      ? {
          label: L({
            pt: 'Compreensão Demonstrada',
            en: 'Demonstrated Understanding',
            fr: 'Compréhension démontrée',
          }),
          cls: 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200',
        }
      : {
          label: L({
            pt: 'Exposição',
            en: 'Exposure',
            fr: 'Exposition',
          }),
          cls: 'border-sky-300 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-200',
        };

  const criterionStatusMeta = (
    status: LearningVoiceCriterionStatus,
  ): { label: string; cls: string } => {
    switch (status) {
      case 'demonstrated':
        return {
          label: L({ pt: 'Demonstrado', en: 'Demonstrated', fr: 'Démontré' }),
          cls: 'text-emerald-700 dark:text-emerald-300',
        };
      case 'partial':
        return {
          label: L({ pt: 'Parcial', en: 'Partial', fr: 'Partiel' }),
          cls: 'text-amber-700 dark:text-amber-300',
        };
      case 'misconception':
        return {
          label: L({ pt: 'Equívoco', en: 'Misconception', fr: 'Confusion' }),
          cls: 'text-red-700 dark:text-red-300',
        };
      case 'missing':
        return {
          label: L({ pt: 'Em falta', en: 'Missing', fr: 'Manquant' }),
          cls: 'text-amber-700 dark:text-amber-300',
        };
      default:
        return {
          label: L({
            pt: 'Evidência insuficiente',
            en: 'Insufficient evidence',
            fr: 'Preuves insuffisantes',
          }),
          cls: 'text-[var(--color-text-muted)]',
        };
    }
  };

  return (
    <div className="rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-3 space-y-2.5 text-[11px]">
      {/* Activity + Learning State Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[var(--color-border-default)]">
        <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--color-action-primary)]">
          {activityMeta.icon}
          <span>{activityMeta.label}</span>
        </span>
        <span
          className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold ${stateBadge.cls}`}
        >
          {stateBadge.label}
        </span>
      </div>

      {/* Topic & Counters */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[var(--color-text-muted)]">
        <span className="truncate font-medium text-[var(--color-text-primary)]">
          {lv.context.label}
        </span>
        <span className="font-mono tabular-nums">
          {L({
            pt: `${lv.hintsUsed} pista(s) · ${lv.directExplanationsUsed} directa(s)`,
            ptPT: `${lv.hintsUsed} pista(s) · ${lv.directExplanationsUsed} direta(s)`,
            en: `${lv.hintsUsed} hint(s) · ${lv.directExplanationsUsed} direct`,
            fr: `${lv.hintsUsed} indice(s) · ${lv.directExplanationsUsed} directe(s)`,
          })}
        </span>
      </div>

      {/* Conceptual Understanding */}
      <div className="space-y-1">
        <p className="font-semibold text-[var(--color-text-primary)]">
          {L({
            pt: 'Compreensão Conceptual',
            en: 'Conceptual Understanding',
            fr: 'Compréhension conceptuelle',
          })}
        </p>
        <p className="leading-relaxed text-[var(--color-text-secondary)]">
          {evaluation.conceptualUnderstanding}
        </p>
      </div>

      {/* Correct Elements */}
      {evaluation.correctElements.length > 0 && (
        <div className="space-y-1">
          <p className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-3 w-3" />
            <span>
              {L({
                pt: 'Elementos Correctos',
                ptPT: 'Elementos Corretos',
                en: 'Correct Elements',
                fr: 'Éléments corrects',
              })}
            </span>
          </p>
          <ul className="list-disc pl-4 space-y-0.5 text-[var(--color-text-secondary)]">
            {evaluation.correctElements.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Missing Elements */}
      {evaluation.missingElements.length > 0 && (
        <div className="space-y-1">
          <p className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-300">
            <HelpCircle className="h-3 w-3" />
            <span>
              {L({
                pt: 'Elementos em Falta ou Incompletos',
                en: 'Missing or Incomplete Elements',
                fr: 'Éléments manquants ou incomplets',
              })}
            </span>
          </p>
          <ul className="list-disc pl-4 space-y-0.5 text-[var(--color-text-secondary)]">
            {evaluation.missingElements.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Misconceptions */}
      {evaluation.misconceptions.length > 0 && (
        <div className="space-y-1">
          <p className="inline-flex items-center gap-1 font-semibold text-red-700 dark:text-red-300">
            <AlertTriangle className="h-3 w-3" />
            <span>
              {L({
                pt: 'Equívocos Identificados',
                en: 'Misconceptions Identified',
                fr: 'Confusions identifiées',
              })}
            </span>
          </p>
          <ul className="list-disc pl-4 space-y-0.5 text-[var(--color-text-secondary)]">
            {evaluation.misconceptions.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Explicit Criteria Assessments */}
      {evaluation.criteriaAssessments.length > 0 && (
        <div className="space-y-1.5 pt-1 border-t border-[var(--color-border-default)]">
          <p className="inline-flex items-center gap-1 font-semibold text-[var(--color-text-primary)]">
            <Compass className="h-3 w-3 text-[var(--color-action-primary)]" />
            <span>
              {L({
                pt: 'Critérios Explícitos Avaliados',
                en: 'Explicit Criteria Assessed',
                fr: 'Critères explicites évalués',
              })}
            </span>
          </p>
          <div className="space-y-1">
            {evaluation.criteriaAssessments.map((crit) => {
              const meta = criterionStatusMeta(crit.status);
              return (
                <div
                  key={crit.criterionId}
                  className="rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/70 px-2 py-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[var(--color-text-primary)]">
                      {crit.label}
                    </span>
                    <span className={`shrink-0 text-[10px] font-bold ${meta.cls}`}>
                      {meta.label}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[10px] leading-snug text-[var(--color-text-secondary)]">
                    {crit.observation}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Real Student Evidence Excerpts */}
      {summary.studentEvidence.length > 0 && (
        <div className="space-y-1 pt-1 border-t border-[var(--color-border-default)]">
          <p className="inline-flex items-center gap-1 font-semibold text-[var(--color-text-primary)]">
            <Quote className="h-3 w-3 text-[var(--color-action-primary)]" />
            <span>
              {L({
                pt: 'Evidências da tua explicação',
                en: 'Evidence from your explanation',
                fr: 'Preuves issues de votre explication',
              })}
            </span>
          </p>
          <div className="space-y-1">
            {summary.studentEvidence.slice(0, 3).map((ev, idx) => (
              <p
                key={idx}
                className="rounded-md bg-[var(--color-bg-subtle)] px-2 py-1 text-[10px] text-[var(--color-text-secondary)]"
              >
                <span className="font-semibold text-[var(--color-text-primary)]">
                  {ev.concept}:{' '}
                </span>
                “{ev.excerpt}”
              </p>
            ))}
          </div>
        </div>
      )}

      {/* Recommended Next Step */}
      <div className="rounded-md border border-[var(--color-action-primary)]/30 bg-[var(--color-action-primary)]/5 p-2 space-y-0.5">
        <p className="inline-flex items-center gap-1 font-semibold text-[var(--color-action-primary)]">
          <Lightbulb className="h-3 w-3" />
          <span>
            {L({
              pt: 'Próximo Passo Recomendado',
              en: 'Recommended Next Step',
              fr: 'Prochaine étape recommandée',
            })}
          </span>
        </p>
        <p className="text-[10px] leading-relaxed text-[var(--color-text-primary)]">
          {evaluation.recommendedNextStep}
        </p>
      </div>

      {/* Learning State Integrity Note (Single session != Consolidated Mastery) */}
      <div className="flex items-start gap-1.5 text-[10px] leading-snug text-[var(--color-text-muted)] pt-0.5">
        <Info className="h-3 w-3 shrink-0 mt-0.5" />
        <span>{evaluation.masteryBoundaryNote}</span>
      </div>
    </div>
  );
}
