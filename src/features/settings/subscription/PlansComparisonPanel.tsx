import React, { useState } from 'react';
import { Check, Info } from 'lucide-react';
import {
  COMMERCIAL_FEATURE_META,
  FEATURE_DISPLAY_ORDER,
  formatPlanPriceKz,
} from '@/src/lib/commercial/planCatalog';
import { useCommercial } from '@/src/lib/commercial/commercialContext';
import type { Plan, PlanCode } from '@/src/lib/commercial/types';
import { pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';

export function PlansComparisonPanel() {
  const { locale, pushToast } = useApp();
  const { plans, currentPlan, activateFreePlan } = useCommercial();

  const [selectedInfoPlan, setSelectedInfoPlan] = useState<Plan | null>(null);

  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  const handlePlanAction = (plan: Plan) => {
    if (plan.code === 'free') {
      if (currentPlan.code === 'free') {
        setSelectedInfoPlan(null);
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

    // Paid plans: never simulate checkout, upgrade, or payment — inform calmly.
    setSelectedInfoPlan(plan);
  };

  const isCurrent = (code: PlanCode) => currentPlan.code === code;

  return (
    <div className="space-y-6">
      {/* Section Header */}
      <div className="space-y-1">
        <h3 className="text-base font-bold text-[var(--color-text-primary)]">
          {L({
            pt: 'Planos da Kudula',
            en: 'Kudula Plans',
            fr: 'Plans Kudula',
          })}
        </h3>
        <p className="max-w-3xl text-xs leading-relaxed text-[var(--color-text-secondary)]">
          {L({
            pt: 'Conhece os quatro planos comerciais previstos para a Kudula. Os valores em Kwanzas (Kz) são preços de referência mensais. Durante esta fase inicial, todos os utilizadores acedem gratuitamente através do plano Free.',
            en: 'Review the four commercial plans planned for Kudula. Values in Angolan Kwanza (Kz) are monthly reference prices. During this early-access phase, all users access Kudula free on the Free plan.',
            fr: 'Découvrez les quatre plans commerciaux prévus pour Kudula. Les montants en Kwanzas (Kz) sont des prix mensuels de référence. Durant cette phase initiale, tous les utilisateurs accèdent gratuitement via le plan Free.',
          })}
        </p>
      </div>

      {/* Calm Pre-Billing Notice when a paid plan is selected */}
      {selectedInfoPlan && (
        <div
          role="status"
          className="rounded-2xl border border-[var(--color-action-primary)]/40 bg-[var(--color-bg-subtle)] p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
        >
          <div className="flex items-start gap-2.5">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-action-primary)]" />
            <div className="space-y-1">
              <p className="text-xs font-bold text-[var(--color-text-primary)]">
                {selectedInfoPlan.name} ·{' '}
                <span className="tabular-nums">
                  {formatPlanPriceKz(selectedInfoPlan.monthlyPrice, locale)} /{' '}
                  {L({ pt: 'mês', en: 'month', fr: 'mois' })}
                </span>
              </p>
              <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
                {L({
                  pt: 'Os planos pagos estarão disponíveis numa próxima fase. Neste momento, podes continuar a utilizar gratuitamente a Kudula.',
                  en: 'Paid plans will be available in an upcoming phase. Right now, you can continue using Kudula free of charge.',
                  fr: 'Les plans payants seront disponibles dans une prochaine phase. Pour le moment, vous pouvez continuer à utiliser Kudula gratuitement.',
                })}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSelectedInfoPlan(null)}
            className="shrink-0 text-xs font-semibold text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] cursor-pointer"
          >
            {L({ pt: 'Fechar', en: 'Dismiss', fr: 'Fermer' })}
          </button>
        </div>
      )}

      {/* 4 Responsive Plan Cards */}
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
                          : L({
                              pt: 'Disponível em breve',
                              en: 'Available soon',
                              fr: 'Bientôt disponible',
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
                          pt: 'Por mês · Preço de referência',
                          en: 'Per month · Reference price',
                          fr: 'Par mois · Prix de référence',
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
                    className="flex h-9 w-full items-center justify-center rounded-xl bg-[var(--color-action-primary)] text-xs font-semibold text-[var(--color-action-text)] hover:bg-[var(--color-action-hover)] transition-colors cursor-pointer"
                  >
                    {L({
                      pt: 'Activar plano Free',
                      ptPT: 'Ativar plano Free',
                      en: 'Activate Free plan',
                      fr: 'Activer le plan Free',
                    })}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handlePlanAction(plan)}
                    className={`flex h-9 w-full items-center justify-center rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                      isPro
                        ? 'bg-[var(--color-action-primary)] text-[var(--color-action-text)] hover:bg-[var(--color-action-hover)]'
                        : 'border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)]'
                    }`}
                  >
                    {L({
                      pt: 'Disponível em breve · Ver detalhes',
                      en: 'Available soon · View details',
                      fr: 'Bientôt disponible · Voir détails',
                    })}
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
