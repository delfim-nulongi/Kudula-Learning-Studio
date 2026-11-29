import React, { useEffect, useState } from 'react';
import { Brain, CheckCircle2, Compass, Loader2, Sparkles, X } from 'lucide-react';
import { getReadableApiError, kudulaApi } from '@/src/lib/api/client';
import { pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
import type { KuiAssessmentKind, KuiAssessmentRecord } from '@/src/types/contracts';

interface KuiQuickExplorerModalProps {
  kind: KuiAssessmentKind | null;
  onClose: () => void;
}

export function KuiQuickExplorerModal({ kind, onClose }: KuiQuickExplorerModalProps) {
  const { locale, kuiOverview, setKuiOverview, pushToast } = useApp();
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [resultRecord, setResultRecord] = useState<KuiAssessmentRecord | null>(null);

  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  const ratingOptions = [
    { value: 1, label: L({ pt: 'Pouco', en: 'Rarely', fr: 'Peu' }) },
    { value: 2, label: L({ pt: 'Às vezes', en: 'Sometimes', fr: 'Parfois' }) },
    { value: 3, label: L({ pt: 'Muito', en: 'Often', fr: 'Beaucoup' }) },
  ];

  const definition = kind ? kuiOverview?.catalog.assessments[kind] : undefined;

  useEffect(() => {
    if (!kind || !kuiOverview) return;
    setResultRecord(null);
    const existing =
      kind === 'multiple_intelligences'
        ? kuiOverview.profile.declared.multipleIntelligences
        : kuiOverview.profile.declared.riasec;
    if (existing?.answers) {
      setAnswers(existing.answers);
    } else {
      const defaults: Record<string, number> = {};
      for (const item of kuiOverview.catalog.assessments[kind].items) {
        defaults[item.id] = 2;
      }
      setAnswers(defaults);
    }
  }, [kind, kuiOverview]);

  if (!kind || !definition) return null;

  const handleSubmit = async () => {
    const complete: Record<string, number> = {};
    for (const item of definition.items) {
      complete[item.id] = answers[item.id] ?? 2;
    }
    setSubmitting(true);
    try {
      const res = await kudulaApi.submitKuiAssessment({ kind, answers: complete });
      setKuiOverview(res.data);
      const saved =
        kind === 'multiple_intelligences'
          ? res.data.profile.declared.multipleIntelligences
          : res.data.profile.declared.riasec;
      setResultRecord(saved);
      pushToast({
        tone: 'success',
        title: L({
          pt: 'Exploração guardada',
          en: 'Exploration saved',
          fr: 'Exploration enregistrée',
        }),
        description: L({
          pt: 'O Tutor Kudu e os teus insights foram actualizados.',
          en: 'Tutor Kudu and your insights have been updated.',
          fr: 'Le Tuteur Kudu et vos analyses ont été mis à jour.',
        }),
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Não foi possível guardar',
          en: 'Could not save',
          fr: "Impossible d'enregistrer",
        }),
        description: getReadableApiError(
          err,
          L({ pt: 'Tente novamente.', en: 'Please try again.', fr: 'Veuillez réessayer.' }),
        ),
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-label={definition.title}
    >
      <div className="w-full max-w-2xl rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--color-border-default)] flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-[var(--color-bg-container)] text-[var(--color-action-primary)] flex items-center justify-center shrink-0">
              {kind === 'multiple_intelligences' ? (
                <Brain className="w-4.5 h-4.5" />
              ) : (
                <Compass className="w-4.5 h-4.5" />
              )}
            </div>
            <div>
              <h2 className="text-[16px] font-bold text-[var(--color-text-primary)]">
                {definition.title}
              </h2>
              <p className="text-[12.5px] text-[var(--color-text-secondary)]">
                {definition.subtitle} · ~{definition.estimatedSeconds}s
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--color-text-muted)] hover:bg-[var(--color-bg-container)] hover:text-[var(--color-text-primary)] cursor-pointer"
            aria-label={L({ pt: 'Fechar', en: 'Close', fr: 'Fermer' })}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-3">
          {resultRecord ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-4 space-y-2">
                <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 text-[12px] font-semibold">
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {L({
                      pt: 'Insight imediato gerado',
                      en: 'Immediate insight generated',
                      fr: 'Analyse immédiate générée',
                    })}
                    {resultRecord.riasecCode
                      ? L({
                          pt: ` · Código exploratório ${resultRecord.riasecCode}`,
                          en: ` · Exploratory code ${resultRecord.riasecCode}`,
                          fr: ` · Code exploratoire ${resultRecord.riasecCode}`,
                        })
                      : ''}
                  </span>
                </div>
                <p className="text-[13.5px] text-[var(--color-text-primary)] leading-relaxed">
                  {resultRecord.summaryInsight}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {resultRecord.topDimensions.map((dim) => (
                  <div
                    key={dim.key}
                    className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12.5px] font-bold text-[var(--color-text-primary)]">
                        {dim.label}
                      </span>
                      <span className="text-[11.5px] font-semibold text-[var(--color-action-primary)]">
                        {dim.score}%
                      </span>
                    </div>
                    <p className="mt-1.5 text-[11.5px] text-[var(--color-text-secondary)] leading-snug">
                      {dim.insight}
                    </p>
                  </div>
                ))}
              </div>

              <p className="text-[11.5px] text-[var(--color-text-muted)]">
                {definition.exploratoryDisclaimer}
              </p>
            </div>
          ) : (
            <>
              <div className="space-y-2">
                {definition.items.map((item) => {
                  const val = answers[item.id] ?? 2;
                  return (
                    <div
                      key={item.id}
                      className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0">
                        <p className="text-[13px] font-medium text-[var(--color-text-primary)] leading-snug">
                          {item.prompt}
                        </p>
                        <p className="text-[11px] text-[var(--color-text-muted)]">
                          {item.exampleHint}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {ratingOptions.map((opt) => {
                          const active = val === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              onClick={() =>
                                setAnswers((prev) => ({ ...prev, [item.id]: opt.value }))
                              }
                              className={`px-2.5 py-1.5 rounded-lg text-[11.5px] font-medium border transition-colors cursor-pointer ${
                                active
                                  ? 'border-[var(--color-action-primary)] bg-[var(--color-action-primary)] text-[var(--color-action-text)]'
                                  : 'border-[var(--color-border-default)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
              <p className="text-[11px] text-[var(--color-text-muted)] pt-1">
                {definition.exploratoryDisclaimer}
              </p>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/60 flex items-center justify-end gap-2">
          {resultRecord ? (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-[var(--color-action-primary)] text-[var(--color-action-text)] px-4 py-2 text-[13px] font-semibold hover:opacity-95 cursor-pointer"
            >
              {L({
                pt: 'Continuar a estudar',
                en: 'Continue studying',
                fr: 'Continuer à étudier',
              })}
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="rounded-lg border border-[var(--color-border-default)] px-3.5 py-2 text-[12.5px] font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
              >
                {L({ pt: 'Fazer depois', en: 'Do it later', fr: 'Plus tard' })}
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={handleSubmit}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-action-primary)] text-[var(--color-action-text)] px-4 py-2 text-[13px] font-semibold hover:opacity-95 disabled:opacity-60 cursor-pointer"
              >
                {submitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Sparkles className="w-3.5 h-3.5" />
                )}
                {L({
                  pt: 'Guardar e ver insight',
                  en: 'Save and view insight',
                  fr: "Enregistrer et voir l'analyse",
                })}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
