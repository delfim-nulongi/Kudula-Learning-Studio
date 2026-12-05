import React from 'react';
import { ArrowRight, Check, Clock, ShieldCheck, Zap } from 'lucide-react';
import {
  COMMERCIAL_FEATURE_META,
  FEATURE_DISPLAY_ORDER,
  formatPlanPriceKz,
} from '@/src/lib/commercial/planCatalog';
import { useCommercial } from '@/src/lib/commercial/commercialContext';
import type { Plan, PlanCode } from '@/src/lib/commercial/types';
import { pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
import type { PaidMonetizationPlanId } from '@/src/types/contracts';

export function PlansComparisonPanel() {
  const { locale, pushToast } = useApp();
  const {
    plans,
    examPassPlan,
    currentPlan,
    billingStatus,
    activateFreePlan,
    openCheckoutModal,
  } = useCommercial();

  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  const handlePlanAction = (plan: Plan) => {
    if (plan.code === 'free') {
      if (currentPlan.code === 'free') {
        return;
      }
      activateFreePlan();
      pushToast({
        tone: 'success',
        title: L({
          pt: 'Plano Free activo',
          ptPT: 'Plano Free ativo',
          en: 'Free plan active',
          fr: 'Plan Free actif',
        }),
        description: L({
          pt: 'A tua conta está associada ao plano gratuito da Kudula.',
          en: 'Your account is set to the Kudula Free plan.',
          fr: 'Votre compte est associé au plan gratuit de Kudula.',
        }),
      });
      return;
    }

    openCheckoutModal({
      planId: plan.code as PaidMonetizationPlanId,
    });
  };

  const isCurrent = (code: PlanCode) => currentPlan.code === code;
  const isExamPassActive = currentPlan.code === 'exam_pass_7d';
  const isPendingVerification = billingStatus?.status === 'pending_verification';

  return (
    <div className="space-y-6">
      {/* Section Header */}
      <div className="space-y-1">
        <h3 className="text-base font-bold text-[var(--color-text-primary)]">
          {L({
            pt: 'Planos da Kudula Learning Studio',
            en: 'Kudula Learning Studio Plans',
            fr: 'Plans Kudula Learning Studio',
          })}
        </h3>
        <p className="max-w-3xl text-xs leading-relaxed text-[var(--color-text-secondary)]">
          {L({
            pt: 'Escolhe entre o Passe Rápido de Exame de 7 dias (pagamento avulso) ou os quatro planos originais da Kudula. Activação imediata via Multicaixa Express ou Transferência Bancária.',
            en: 'Choose between the standalone 7-Day Exam Pass or Kudula’s four core plans. Immediate activation via Multicaixa Express or Bank Transfer.',
            fr: 'Choisissez entre le Pass Examen 7 jours (paiement unique) ou les quatre plans principaux de Kudula. Activation immédiate via Multicaixa Express ou Virement Bancaire.',
          })}
        </p>
      </div>

      {/* Isolated Featured Option: Passe Rápido de Exame — 7 Dias (1.500 Kz) */}
      <section className="rounded-2xl border-2 border-[var(--color-action-primary)] bg-[var(--color-bg-surface)] p-5 sm:p-6 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="space-y-3 max-w-2xl">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-action-primary)] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--color-action-text)]">
                <Zap className="h-3 w-3" />
                {L({
                  pt: 'Mais Escolhido em Época de Provas',
                  en: 'Most Popular During Exam Season',
                  fr: 'Le Plus Choisi en Période d’Examens',
                })}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-bg-subtle)] px-2.5 py-0.5 text-[10px] font-semibold text-[var(--color-text-secondary)]">
                <Clock className="h-3 w-3" />
                {L({
                  pt: 'Pagamento único · 7 dias corridos · Sem renovação automática',
                  en: 'One-time · 7 consecutive days · No auto-renewal',
                  fr: 'Paiement unique · 7 jours consécutifs · Sans renouvellement auto',
                })}
              </span>
            </div>

            <div>
              <h4 className="text-lg font-bold text-[var(--color-text-primary)]">
                {examPassPlan.name}
              </h4>
              <p className="mt-0.5 text-xs leading-relaxed text-[var(--color-text-secondary)]">
                {L(examPassPlan.description)}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-1.5 pt-1">
              {examPassPlan.features.map((feat, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-2 text-xs text-[var(--color-text-primary)]"
                >
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--color-action-primary)]" />
                  <span>{L(feat)}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-col items-start lg:items-end justify-between gap-3 border-t lg:border-t-0 lg:border-l border-[var(--color-border-default)] pt-4 lg:pt-0 lg:pl-6 shrink-0">
            <div className="lg:text-right">
              <p className="text-3xl font-bold tracking-tight text-[var(--color-text-primary)] tabular-nums">
                {formatPlanPriceKz(examPassPlan.monthlyPrice, locale)}
              </p>
              <p className="text-[11px] font-medium text-[var(--color-text-muted)]">
                {L({
                  pt: 'Avulso · Válido por 7 dias (168h)',
                  en: 'Standalone · Valid for 7 days (168h)',
                  fr: 'Forfait unique · Valable 7 jours (168h)',
                })}
              </p>
            </div>

            {isExamPassActive ? (
              <div className="inline-flex h-10 items-center justify-center gap-2 rounded-xl border border-[var(--color-action-primary)]/40 bg-[var(--color-bg-subtle)] px-4 text-xs font-semibold text-[var(--color-text-primary)]">
                <ShieldCheck className="h-4 w-4 text-[var(--color-action-primary)]" />
                <span>
                  {isPendingVerification
                    ? L({
                        pt: 'Passe Activo (Em verificação)',
                        en: 'Pass Active (Pending review)',
                        fr: 'Pass Actif (En vérification)',
                      })
                    : L({
                        pt: `Passe Activo · ${billingStatus?.remainingDays ?? 7}d restantes`,
                        en: `Pass Active · ${billingStatus?.remainingDays ?? 7}d left`,
                        fr: `Pass Actif · ${billingStatus?.remainingDays ?? 7}j restants`,
                      })}
                </span>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => openCheckoutModal({ planId: 'exam_pass_7d' })}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-[var(--color-action-primary)] px-5 text-xs font-semibold text-[var(--color-action-text)] hover:bg-[var(--color-action-hover)] transition-colors cursor-pointer"
              >
                <span>
                  {L({
                    pt: 'Activar Passe com Multicaixa Express',
                    en: 'Activate Pass with Multicaixa Express',
                    fr: 'Activer le Pass avec Multicaixa Express',
                  })}
                </span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 4 Original Plan Cards (Free 0 Kz, Essential 5.000 Kz, Pro 10.000 Kz, Premium 14.900 Kz) */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {plans.map((plan) => {
          const active = isCurrent(plan.code);
          const isPro = plan.recommended;

          return (
            <article
              key={plan.id}
              className={`rounded-2xl border bg-[var(--color-bg-surface)] p-5 flex flex-col justify-between gap-5 ${
                isPro
                  ? 'border-[var(--color-action-primary)] ring-1 ring-[var(--color-action-primary)]/20'
                  : 'border-[var(--color-border-default)]'
              }`}
            >
              <div className="space-y-4">
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2 min-h-[18px]">
                    <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
                      {active
                        ? L({ pt: 'Plano actual', ptPT: 'Plano atual', en: 'Current plan', fr: 'Plan actuel' })
                        : isPro
                          ? L({
                              pt: 'Plano recomendado',
                              en: 'Recommended plan',
                              fr: 'Plan recommandé',
                            })
                          : plan.code === 'free'
                            ? L({
                                pt: 'Plano gratuito',
                                en: 'Free tier',
                                fr: 'Forfait gratuit',
                              })
                            : L({
                                pt: 'Plano mensal · 30 dias',
                                en: 'Monthly plan · 30 days',
                                fr: 'Plan mensuel · 30 jours',
                              })}
                    </span>
                    {isPro && (
                      <span className="h-1.5 w-1.5 rounded-full bg-[var(--color-action-primary)]" />
                    )}
                  </div>

                  <h4 className="text-lg font-bold text-[var(--color-text-primary)]">
                    {plan.name}
                  </h4>
                  <p className="text-xs text-[var(--color-text-secondary)]">{L(plan.audience)}</p>
                </div>

                {/* Price */}
                <div className="border-y border-[var(--color-border-default)] py-3.5">
                  <p className="text-2xl font-bold tracking-tight text-[var(--color-text-primary)] tabular-nums">
                    {formatPlanPriceKz(plan.monthlyPrice, locale)}
                  </p>
                  <p className="text-[11px] text-[var(--color-text-muted)]">
                    {plan.monthlyPrice === 0
                      ? L({
                          pt: 'Por mês · Sem custos',
                          en: 'Per month · No charge',
                          fr: 'Par mois · Gratuit',
                        })
                      : L({
                          pt: 'Por mês · Multicaixa Express / IBAN',
                          en: 'Per month · Multicaixa Express / IBAN',
                          fr: 'Par mois · Multicaixa Express / IBAN',
                        })}
                  </p>
                </div>

                {/* Short Description */}
                <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                  {L(plan.description)}
                </p>

                {/* Features Checklist */}
                <ul className="space-y-2">
                  {plan.features.map((feat, idx) => (
                    <li
                      key={idx}
                      className="flex items-start gap-2 text-xs text-[var(--color-text-primary)]"
                    >
                      <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--color-action-primary)]" />
                      <span>{L(feat)}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Action CTA */}
              <div className="pt-2">
                {active ? (
                  <div className="flex h-9 w-full items-center justify-center rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] text-xs font-semibold text-[var(--color-text-primary)]">
                    {L({ pt: 'Plano actual', ptPT: 'Plano atual', en: 'Current plan', fr: 'Plan actuel' })}
                  </div>
                ) : plan.code === 'free' ? (
                  <button
                    type="button"
                    onClick={() => handlePlanAction(plan)}
                    className="flex h-9 w-full items-center justify-center rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] transition-colors cursor-pointer"
                  >
                    {L({
                      pt: 'Voltar ao plano Free',
                      ptPT: 'Voltar ao plano Free',
                      en: 'Switch to Free plan',
                      fr: 'Passer au plan Free',
                    })}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handlePlanAction(plan)}
                    className={`flex h-9 w-full items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                      isPro
                        ? 'bg-[var(--color-action-primary)] text-[var(--color-action-text)] hover:bg-[var(--color-action-hover)]'
                        : 'border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)]'
                    }`}
                  >
                    <span>
                      {L({
                        pt: 'Activar via Express',
                        ptPT: 'Ativar via Express',
                        en: 'Activate via Express',
                        fr: 'Activer via Express',
                      })}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {/* Detailed Comparison Table */}
      <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] overflow-hidden">
        <div className="border-b border-[var(--color-border-default)] px-5 py-4">
          <h4 className="text-sm font-bold text-[var(--color-text-primary)]">
            {L({
              pt: 'Comparação detalhada de limites por plano',
              en: 'Detailed plan limits comparison',
              fr: 'Comparaison détaillée des limites par plan',
            })}
          </h4>
          <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
            {L({
              pt: 'Limites configurados no catálogo comercial da Kudula, prontos para ajuste posterior via backend.',
              en: 'Limits configured in the Kudula commercial catalog, structured for future backend management.',
              fr: 'Limites configurées dans le catalogue commercial Kudula, prêtes pour une gestion backend ultérieure.',
            })}
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]">
                <th className="px-5 py-3 font-semibold text-[var(--color-text-secondary)]">
                  {L({ pt: 'Recurso / Capacidade', en: 'Resource / Capability', fr: 'Ressource / Capacité' })}
                </th>
                {plans.map((plan) => (
                  <th
                    key={plan.id}
                    className={`px-4 py-3 text-right font-semibold ${
                      plan.recommended
                        ? 'text-[var(--color-action-primary)]'
                        : 'text-[var(--color-text-primary)]'
                    }`}
                  >
                    <div>{plan.name}</div>
                    <div className="font-mono text-[11px] font-normal text-[var(--color-text-muted)] tabular-nums">
                      {formatPlanPriceKz(plan.monthlyPrice, locale)}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border-default)]">
              {FEATURE_DISPLAY_ORDER.map((featureCode) => {
                const meta = COMMERCIAL_FEATURE_META[featureCode];
                return (
                  <tr
                    key={featureCode}
                    className="hover:bg-[var(--color-bg-subtle)]/50 transition-colors"
                  >
                    <td className="px-5 py-3">
                      <p className="font-medium text-[var(--color-text-primary)]">
                        {L(meta.label)}
                      </p>
                      <p className="text-[11px] text-[var(--color-text-muted)]">{L(meta.area)}</p>
                    </td>
                    {plans.map((plan) => (
                      <td
                        key={plan.id}
                        className={`px-4 py-3 text-right tabular-nums ${
                          plan.code === currentPlan.code
                            ? 'font-semibold text-[var(--color-text-primary)]'
                            : 'text-[var(--color-text-secondary)]'
                        }`}
                      >
                        {meta.formatLimit(plan.limits[featureCode], locale)}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <p className="text-[11px] text-[var(--color-text-muted)]">
        {L({
          pt: 'Nota: Os valores e limites acima constituem a configuração comercial inicial de referência da Kudula e poderão ser ajustados antes do lançamento da facturação.',
          en: 'Note: The prices and limits above are Kudula’s initial commercial reference configuration and may be refined prior to billing launch.',
          fr: 'Note : Les tarifs et limites ci-dessus constituent la configuration commerciale initiale de référence de Kudula et pourront être ajustés avant le lancement de la facturation.',
        })}
      </p>
    </div>
  );
}
