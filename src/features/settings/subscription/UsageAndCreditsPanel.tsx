import React from 'react';
import { CheckCircle2, Info, ShieldCheck, Sparkles } from 'lucide-react';
import {
  COMMERCIAL_FEATURE_META,
  CREDIT_OPERATIONS_CATALOG,
  FEATURE_DISPLAY_ORDER,
} from '@/src/lib/commercial/planCatalog';
import { useCommercial } from '@/src/lib/commercial/commercialContext';
import { pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';

function formatShortDate(iso: string | undefined, locale: string): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat(locale, {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

export function UsageAndCreditsPanel() {
  const { locale } = useApp();
  const { currentPlan, creditWallet, entitlements } = useCommercial();

  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  const creditPolicies = [
    {
      pt: 'Os créditos de IA renovam-se mensalmente conforme o plano activo.',
      ptPT: 'Os créditos de IA renovam-se mensalmente conforme o plano ativo.',
      en: 'AI credits renew monthly according to your active plan.',
      fr: 'Les crédits IA se renouvellent chaque mois selon votre plan actif.',
    },
    {
      pt: 'Os créditos não utilizados não acumulam automaticamente para o mês seguinte.',
      en: 'Unused credits do not automatically roll over to the next month.',
      fr: 'Les crédits non utilisés ne sont pas reportés automatiquement au mois suivant.',
    },
    {
      pt: 'O débito ocorre apenas após a conclusão bem-sucedida da operação de IA.',
      en: 'Credits are debited only after an AI operation completes successfully.',
      fr: 'Le débit n’intervient qu’après l’exécution réussie de l’opération IA.',
    },
    {
      pt: 'Operações com falha técnica não consomem créditos do utilizador.',
      en: 'Failed operations do not consume user credits.',
      fr: 'Les opérations échouées ne consomment pas de crédits.',
    },
    {
      pt: 'Saldo disponível e histórico de movimentos serão visíveis nesta secção.',
      en: 'Available balance and credit movement history will be visible here.',
      fr: 'Le solde disponible et l’historique des mouvements seront visibles ici.',
    },
    {
      pt: 'Avisos claros serão apresentados ao aproximar ou atingir o limite mensal.',
      en: 'Clear notices will appear when approaching or reaching the monthly allowance.',
      fr: 'Des avertissements clairs apparaîtront à l’approche ou à l’atteinte de la limite mensuelle.',
    },
  ];

  return (
    <div className="space-y-6">
      {/* A. AI Credit Wallet Summary */}
      <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-[var(--color-border-default)] pb-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[var(--color-action-primary)]" />
              <h3 className="text-base font-bold text-[var(--color-text-primary)]">
                {L({
                  pt: 'Carteira de Créditos de IA',
                  en: 'AI Credit Wallet',
                  fr: 'Portefeuille de Crédits IA',
                })}
              </h3>
            </div>
            <p className="text-xs text-[var(--color-text-secondary)]">
              {L({
                pt: 'Estrutura preparada para contabilização mensal de créditos de IA. Nenhum crédito está a ser debitado nesta fase inicial.',
                en: 'Architecture prepared for monthly AI credit accounting. No credits are being debited during early access.',
                fr: 'Structure prête pour la comptabilisation mensuelle des crédits IA. Aucun crédit n’est débité durant cette phase initiale.',
              })}
            </p>
          </div>
          <span className="font-mono text-[11px] text-[var(--color-text-muted)] shrink-0">
            {L({
              pt: 'Medição: pendente de backend',
              en: 'Metering: pending backend',
              fr: 'Mesure : en attente serveur',
            })}
          </span>
        </div>

        {/* 3 Clean KPI Cells (No Fake Numbers) */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-xl bg-[var(--color-bg-subtle)] p-4">
            <p className="text-[11px] font-medium text-[var(--color-text-muted)]">
              {L({
                pt: 'Quota mensal de referência',
                en: 'Monthly reference allowance',
                fr: 'Quota mensuel de référence',
              })}
            </p>
            <p className="mt-1.5 text-xl font-bold text-[var(--color-text-primary)] tabular-nums">
              {new Intl.NumberFormat(locale).format(
                creditWallet?.monthlyAllowance ?? currentPlan.limits.ai_credits_monthly,
              )}{' '}
              <span className="text-xs font-normal text-[var(--color-text-muted)]">
                {L({ pt: 'créditos/mês', en: 'credits/mo', fr: 'crédits/mois' })}
              </span>
            </p>
            <p className="mt-1 text-[11px] text-[var(--color-text-muted)]">
              {L({
                pt: `Plano ${currentPlan.name}`,
                en: `${currentPlan.name} plan`,
                fr: `Plan ${currentPlan.name}`,
              })}
            </p>
          </div>

          <div className="rounded-xl bg-[var(--color-bg-subtle)] p-4">
            <p className="text-[11px] font-medium text-[var(--color-text-muted)]">
              {L({
                pt: 'Consumo registado neste ciclo',
                en: 'Recorded usage this cycle',
                fr: 'Consommation enregistrée ce cycle',
              })}
            </p>
            <p className="mt-1.5 text-base font-semibold text-[var(--color-text-primary)]">
              {L({
                pt: 'Sem débitos activos',
                ptPT: 'Sem débitos ativos',
                en: 'No active debits',
                fr: 'Aucun débit actif',
              })}
            </p>
            <p className="mt-1 text-[11px] text-[var(--color-text-muted)]">
              {L({
                pt: 'Contabilização real será ligada no backend',
                en: 'Live accounting will connect via backend',
                fr: 'La mesure réelle sera reliée au backend',
              })}
            </p>
          </div>

          <div className="rounded-xl bg-[var(--color-bg-subtle)] p-4">
            <p className="text-[11px] font-medium text-[var(--color-text-muted)]">
              {L({
                pt: 'Ciclo mensal de referência',
                en: 'Reference monthly cycle',
                fr: 'Cycle mensuel de référence',
              })}
            </p>
            <p className="mt-1.5 text-xs font-semibold text-[var(--color-text-primary)] tabular-nums">
              {formatShortDate(creditWallet?.periodStart, locale)} —{' '}
              {formatShortDate(creditWallet?.periodEnd, locale)}
            </p>
            <p className="mt-1 text-[11px] text-[var(--color-text-muted)]">
              {L({
                pt: 'Sem acumulação automática entre ciclos',
                en: 'No automatic rollover between cycles',
                fr: 'Sans report automatique entre cycles',
              })}
            </p>
          </div>
        </div>

        {/* Policy Rules */}
        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] p-4 space-y-2.5">
          <p className="text-xs font-semibold text-[var(--color-text-primary)]">
            {L({
              pt: 'Regras previstas para os créditos de IA',
              en: 'Planned AI credit rules',
              fr: 'Règles prévues pour les crédits IA',
            })}
          </p>
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {creditPolicies.map((rule, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2 text-xs text-[var(--color-text-secondary)]"
              >
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--color-action-primary)]" />
                <span>{L(rule)}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* B. Prepared AI Operations Registry */}
      <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] overflow-hidden">
        <div className="border-b border-[var(--color-border-default)] px-5 py-4">
          <h4 className="text-sm font-bold text-[var(--color-text-primary)]">
            {L({
              pt: 'Operações de IA preparadas para contabilização',
              en: 'AI operations prepared for credit accounting',
              fr: 'Opérations IA préparées pour la comptabilisation',
            })}
          </h4>
          <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
            {L({
              pt: 'Catálogo de operações que futuramente consumirão créditos. Os pesos de consumo serão definidos e validados no backend comercial.',
              en: 'Catalog of operations eligible for future credit accounting. Consumption weights will be finalized on the commercial backend.',
              fr: 'Catalogue des opérations éligibles au futur décompte de crédits. Les pondérations seront définies côté serveur.',
            })}
          </p>
        </div>

        <div className="divide-y divide-[var(--color-border-default)]">
          {CREDIT_OPERATIONS_CATALOG.map((op) => (
            <div
              key={op.code}
              className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[var(--color-text-primary)]">
                  {L(op.label)}
                </p>
                <p className="text-[11px] text-[var(--color-text-muted)]">{L(op.description)}</p>
              </div>
              <span className="shrink-0 font-mono text-[11px] text-[var(--color-text-muted)]">
                {op.creditWeight !== null
                  ? `${op.creditWeight} ${L({ pt: 'créditos', en: 'credits', fr: 'crédits' })}`
                  : L({
                      pt: 'Peso por definir no backend',
                      en: 'Weight TBD on backend',
                      fr: 'Poids à définir serveur',
                    })}
              </span>
            </div>
          ))}
        </div>
      </section>

      {/* C. Centralized Entitlements Overview */}
      <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] overflow-hidden">
        <div className="border-b border-[var(--color-border-default)] px-5 py-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-sm font-bold text-[var(--color-text-primary)]">
              {L({
                pt: 'Permissões do plano (Entitlements)',
                en: 'Plan permissions (Entitlements)',
                fr: 'Autorisations du plan (Entitlements)',
              })}
            </h4>
            <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
              {L({
                pt: 'Avaliação centralizada dos limites do plano actual.',
                ptPT: 'Avaliação centralizada dos limites do plano atual.',
                en: 'Centralized evaluation of your current plan limits.',
                fr: 'Évaluation centralisée des limites de votre plan actuel.',
              })}
            </p>
          </div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--color-text-secondary)]">
            <ShieldCheck className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
            {L({
              pt: 'Modo informativo (sem bloqueio)',
              en: 'Advisory mode (non-blocking)',
              fr: 'Mode informatif (sans blocage)',
            })}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]">
                <th className="px-5 py-2.5 font-semibold text-[var(--color-text-secondary)]">
                  {L({ pt: 'Funcionalidade', en: 'Feature', fr: 'Fonctionnalité' })}
                </th>
                <th className="px-4 py-2.5 text-right font-semibold text-[var(--color-text-secondary)]">
                  {L({ pt: 'Limite do plano', en: 'Plan limit', fr: 'Limite du plan' })}
                </th>
                <th className="px-4 py-2.5 text-right font-semibold text-[var(--color-text-secondary)]">
                  {L({ pt: 'Uso actual', ptPT: 'Uso atual', en: 'Current usage', fr: 'Usage actuel' })}
                </th>
                <th className="px-5 py-2.5 text-right font-semibold text-[var(--color-text-secondary)]">
                  {L({ pt: 'Estado', en: 'Status', fr: 'Statut' })}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border-default)]">
              {FEATURE_DISPLAY_ORDER.map((featureCode) => {
                const meta = COMMERCIAL_FEATURE_META[featureCode];
                const evalResult = entitlements?.[featureCode];
                const isMeasured =
                  evalResult?.meteringStatus === 'live_measured' &&
                  evalResult.currentUsage !== null;

                const stateText =
                  evalResult?.availability === 'pending_metering'
                    ? L({
                        pt: 'Pendente de medição',
                        en: 'Pending metering',
                        fr: 'Mesure en attente',
                      })
                    : evalResult?.availability === 'limit_reached'
                      ? L({
                          pt: 'Limite de referência atingido (sem bloqueio)',
                          en: 'Reference limit reached (unblocked)',
                          fr: 'Limite atteinte (non bloqué)',
                        })
                      : L({
                          pt: 'Disponível',
                          en: 'Available',
                          fr: 'Disponible',
                        });

                return (
                  <tr key={featureCode}>
                    <td className="px-5 py-3 font-medium text-[var(--color-text-primary)]">
                      {L(meta.label)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-[var(--color-text-secondary)]">
                      {meta.formatLimit(currentPlan.limits[featureCode], locale)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-[var(--color-text-primary)]">
                      {isMeasured && evalResult.currentUsage !== null
                        ? meta.formatUsage(evalResult.currentUsage, locale)
                        : '—'}
                    </td>
                    <td
                      className={`px-5 py-3 text-right font-medium ${
                        evalResult?.availability === 'limit_reached'
                          ? 'text-[var(--color-status-warning)]'
                          : evalResult?.availability === 'available'
                            ? 'text-[var(--color-status-success)]'
                            : 'text-[var(--color-text-muted)]'
                      }`}
                    >
                      {stateText}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="border-t border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/60 px-5 py-3 flex items-start gap-2 text-[11px] text-[var(--color-text-secondary)]">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--color-action-primary)]" />
          <p>
            {L({
              pt: 'Nota de arquitectura: as validações apresentadas no cliente têm carácter informativo para a experiência do utilizador. A validação definitiva de permissões, subscrições e débito de créditos será executada no backend comercial.',
              ptPT: 'Nota de arquitetura: as validações apresentadas no cliente têm caráter informativo para a experiência do utilizador. A validação definitiva de permissões, subscrições e débito de créditos será executada no backend comercial.',
              en: 'Architecture note: client-side entitlement checks are informational for UI guidance only. Authoritative permission validation, subscriptions, and credit debits will be enforced on the commercial backend.',
              fr: 'Note d’architecture : les vérifications côté client sont purement informatives. La validation définitive des droits, abonnements et crédits sera appliquée par le backend commercial.',
            })}
          </p>
        </div>
      </section>
    </div>
  );
}
