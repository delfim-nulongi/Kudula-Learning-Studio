import React from 'react';
import { BarChart3, CreditCard, Layers, ReceiptText } from 'lucide-react';
import { useCommercial } from '@/src/lib/commercial/commercialContext';
import type { SubscriptionSubTab } from '@/src/lib/commercial/types';
import { pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
import { MyPlanPanel } from './MyPlanPanel';
import { PaymentHistoryPanel } from './PaymentHistoryPanel';
import { PlansComparisonPanel } from './PlansComparisonPanel';
import { UsageAndCreditsPanel } from './UsageAndCreditsPanel';

interface SubscriptionHubViewProps {
  subTab: SubscriptionSubTab;
  onChangeSubTab: (tab: SubscriptionSubTab) => void;
}

export function SubscriptionHubView({ subTab, onChangeSubTab }: SubscriptionHubViewProps) {
  const { locale } = useApp();
  const { currentPlan } = useCommercial();

  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  const tabs: Array<{ id: SubscriptionSubTab; label: string; icon: React.ReactNode }> = [
    {
      id: 'my-plan',
      label: L({ pt: 'Meu Plano', en: 'My Plan', fr: 'Mon Plan' }),
      icon: <CreditCard className="h-3.5 w-3.5" />,
    },
    {
      id: 'plans',
      label: L({ pt: 'Planos e Preços', en: 'Plans & Pricing', fr: 'Plans & Tarifs' }),
      icon: <Layers className="h-3.5 w-3.5" />,
    },
    {
      id: 'usage',
      label: L({ pt: 'Consumo e Créditos', en: 'Usage & Credits', fr: 'Consommation & Crédits' }),
      icon: <BarChart3 className="h-3.5 w-3.5" />,
    },
    {
      id: 'payments',
      label: L({ pt: 'Histórico de Pagamentos', en: 'Payment History', fr: 'Historique des paiements' }),
      icon: <ReceiptText className="h-3.5 w-3.5" />,
    },
  ];

  return (
    <div className="space-y-5">
      {/* Header + 4-Tab Segmented Control */}
      <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-[var(--color-text-primary)]">
              {L({
                pt: 'Plano e Subscrição',
                en: 'Plan & Subscription',
                fr: 'Plan et Abonnement',
              })}
            </h2>
            <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
              {L({
                pt: 'Gere o teu plano actual, consulta os limites da tua conta e conhece os planos previstos para a Kudula.',
                ptPT: 'Gere o teu plano atual, consulta os limites da tua conta e conhece os planos previstos para a Kudula.',
                en: 'Manage your current plan, review your account limits, and explore Kudula’s commercial plans.',
                fr: 'Gérez votre plan actuel, consultez les limites de votre compte et découvrez les plans Kudula.',
              })}
            </p>
          </div>
          <span className="font-mono text-[11px] font-semibold text-[var(--color-text-secondary)]">
            {L({ pt: 'Plano actual:', ptPT: 'Plano atual:', en: 'Current plan:', fr: 'Plan actuel :' })}{' '}
            <strong className="text-[var(--color-action-primary)]">{currentPlan.name}</strong>
          </span>
        </div>

        <div
          role="tablist"
          aria-label={L({
            pt: 'Secções de plano e subscrição',
            en: 'Plan and subscription sections',
            fr: 'Sections plan et abonnement',
          })}
          className="flex flex-wrap items-center gap-1 rounded-xl bg-[var(--color-bg-subtle)] p-1"
        >
          {tabs.map((tab) => {
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => onChangeSubTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[var(--color-bg-surface)] text-[var(--color-text-primary)] shadow-xs'
                    : 'text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]'
                }`}
              >
                <span className={active ? 'text-[var(--color-action-primary)]' : 'opacity-75'}>
                  {tab.icon}
                </span>
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Sub-Tab Panel */}
      {subTab === 'my-plan' && <MyPlanPanel onSelectSubTab={onChangeSubTab} />}
      {subTab === 'plans' && <PlansComparisonPanel />}
      {subTab === 'usage' && <UsageAndCreditsPanel />}
      {subTab === 'payments' && <PaymentHistoryPanel />}
    </div>
  );
}
