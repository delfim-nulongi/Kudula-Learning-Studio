import React, { useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {
  COMMERCIAL_FEATURE_META,
  FEATURE_DISPLAY_ORDER,
  formatPlanPriceKz,
  formatPrepaidExpiryDatePt,
  PREPAID_BADGE_COPY,
  PREPAID_EXPIRY_NOTE_COPY,
} from '@/src/lib/commercial/planCatalog';
import { useCommercial } from '@/src/lib/commercial/commercialContext';
import type { SubscriptionSubTab } from '@/src/lib/commercial/types';
import { pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
import type { PaidMonetizationPlanId } from '@/src/types/contracts';

interface MyPlanPanelProps {
  onSelectSubTab: (tab: SubscriptionSubTab) => void;
}

function formatDateByLocale(iso: string | null | undefined, locale: string): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat(locale, {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

export function MyPlanPanel({ onSelectSubTab }: MyPlanPanelProps) {
  const { locale } = useApp();
  const {
    currentPlan,
    subscription,
    billingStatus,
    entitlements,
    loadingUsage,
    refreshUsage,
    openCheckoutModal,
  } = useCommercial();

  const [showIncludedFeatures, setShowIncludedFeatures] = useState(false);

  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  const isFree = currentPlan.code === 'free';
  const isUnlimited = Boolean(billingStatus?.isUnlimited);
  const isPending = billingStatus?.status === 'pending_verification';
  const wasPreviouslyPaid = Boolean(billingStatus?.wasPreviouslyPaid && isFree);
  const expiresAtIso = billingStatus?.expiresAt ?? subscription?.currentPeriodEnd ?? null;
  const formattedExpiryPt = formatPrepaidExpiryDatePt(expiresAtIso);

  const statusLabel = isUnlimited
    ? L({
        pt: 'Activo · Acesso Ilimitado (Vitalício)',
        en: 'Active · Unlimited Access',
        fr: 'Actif · Accès Illimité',
      })
    : isPending
      ? L({
          pt: 'Em verificação · Acesso provisório 24h',
          en: 'Pending review · 24h provisional access',
          fr: 'En vérification · Accès provisoire 24h',
        })
      : !isFree
        ? L({
            pt: formattedExpiryPt ? `Pré-pago activo · Válido até ${formattedExpiryPt}` : 'Pré-pago activo',
            en: formattedExpiryPt ? `Prepaid active · Valid until ${formattedExpiryPt}` : 'Prepaid active',
            fr: formattedExpiryPt ? `Prépayé actif · Valable jusqu’au ${formattedExpiryPt}` : 'Prépayé actif',
          })
        : wasPreviouslyPaid
          ? L({
              pt: 'Plano Grátis · Ciclo anterior concluído (sem dívida)',
              en: 'Free Plan · Previous pass ended (zero debt)',
              fr: 'Plan Gratuit · Cycle précédent terminé (sans dette)',
            })
          : L({
              pt: 'Plano Grátis · Activo sem custos',
              ptPT: 'Plano Grátis · Ativo sem custos',
              en: 'Free Plan · Active at no cost',
              fr: 'Plan Gratuit · Actif sans frais',
            });

  const cycleUnitLabel =
    currentPlan.code === 'exam_pass_7d'
      ? L({ pt: '7 dias', en: '7 days', fr: '7 jours' })
      : currentPlan.code === 'free'
        ? L({ pt: 'acesso base', en: 'core access', fr: 'accès de base' })
        : L({ pt: '30 dias', en: '30 days', fr: '30 jours' });

  const validityDisplay = isUnlimited
    ? L({ pt: 'Acesso vitalício (sem expiração)', en: 'Lifetime access (no expiry)', fr: 'Accès illimité (sans expiration)' })
    : !isFree && formattedExpiryPt
      ? `Válido até ${formattedExpiryPt}`
      : L({
          pt: 'Sem data de expiração (Plano Grátis)',
          en: 'No expiration date (Free Plan)',
          fr: 'Sans date d’expiration (Plan Gratuit)',
        });

  const handlePrimaryRenewalAction = () => {
    if (!isFree && currentPlan.code !== 'free') {
      openCheckoutModal({ planId: currentPlan.code as PaidMonetizationPlanId });
      return;
    }
    const lastTier = billingStatus?.lastPaidPlanTier;
    const suggestedPlan: PaidMonetizationPlanId | undefined =
      lastTier === 'exam_mode'
        ? 'exam_pass_7d'
        : lastTier === 'academic'
          ? 'essential'
          : lastTier === 'pro'
            ? 'pro'
            : lastTier === 'premium'
              ? 'premium'
              : undefined;
    openCheckoutModal(suggestedPlan ? { planId: suggestedPlan } : undefined);
  };

  return (
    <div className="space-y-6">
      {/* A. Plano Actual */}
      <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-[var(--color-border-default)] pb-5">
          <div className="space-y-1.5 min-w-0">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[var(--color-text-muted)]">
              {L({
                pt: 'Plano actual · Acesso pré-pago',
                ptPT: 'Plano atual · Acesso pré-pago',
                en: 'Current plan · Prepaid pass',
                fr: 'Plan actuel · Accès prépayé',
              })}
            </p>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <h3 className="text-2xl font-bold tracking-tight text-[var(--color-text-primary)]">
                {billingStatus?.planName || currentPlan.name}
              </h3>
              <span
                className={`text-sm font-medium ${
                  isPending
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-[var(--color-status-success)]'
                }`}
              >
                {statusLabel}
              </span>
            </div>
            <p className="max-w-2xl text-sm text-[var(--color-text-secondary)]">
              {L(currentPlan.description)}
            </p>
            <p className="text-xs font-medium text-[var(--color-action-primary)]">
              {PREPAID_BADGE_COPY}
            </p>
          </div>

          <div className="sm:text-right shrink-0">
            <p className="text-2xl font-bold tracking-tight text-[var(--color-text-primary)] tabular-nums">
              {formatPlanPriceKz(currentPlan.monthlyPrice, locale)}
              <span className="text-xs font-normal text-[var(--color-text-muted)]">
                {' '}
                / {cycleUnitLabel}
              </span>
            </p>
            <p className="mt-0.5 text-xs text-[var(--color-text-muted)]">
              {isFree
                ? L({
                    pt: 'Sem renovação automática · 0 Kz',
                    en: 'No auto-renewal · 0 Kz',
                    fr: 'Sans renouvellement auto · 0 Kz',
                  })
                : L({
                    pt: 'Pré-pago · Sem dívida acumulada',
                    en: 'Prepaid · Zero accumulated debt',
                    fr: 'Prépayé · Sans dette accumulée',
                  })}
            </p>
          </div>
        </div>

        {/* Calm Zero-Debt Banner when a previous paid pass expired */}
        {wasPreviouslyPaid && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[var(--color-action-primary)]/30 bg-[var(--color-bg-subtle)] p-4">
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-action-primary)]" />
              <div className="space-y-0.5 text-xs">
                <p className="font-semibold text-[var(--color-text-primary)]">
                  O teu passe anterior terminou e a tua conta voltou automaticamente para o Plano Grátis.
                </p>
                <p className="text-[var(--color-text-secondary)]">
                  Todos os teus documentos, conversas com o Tutor Kudu e histórico de simulados continuam guardados, sem qualquer dívida ou bloqueio.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handlePrimaryRenewalAction}
              className="shrink-0 inline-flex h-9 items-center justify-center gap-1.5 rounded-xl bg-[var(--color-action-primary)] px-4 text-xs font-semibold text-[var(--color-action-text)] hover:bg-[var(--color-action-hover)] transition-colors cursor-pointer"
            >
              <span>Reativar Plano</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Subscription Key Metadata Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-xl bg-[var(--color-bg-subtle)] p-3.5">
            <p className="text-[11px] font-medium text-[var(--color-text-muted)]">
              {L({ pt: 'Modalidade', en: 'Billing model', fr: 'Modèle' })}
            </p>
            <p className="mt-1 text-sm font-semibold text-[var(--color-text-primary)]">
              {L({
                pt: 'Pré-pago · Sem renovação automática',
                en: 'Prepaid · No auto-renewal',
                fr: 'Prépayé · Sans renouvellement auto',
              })}
            </p>
          </div>
          <div className="rounded-xl bg-[var(--color-bg-subtle)] p-3.5">
            <p className="text-[11px] font-medium text-[var(--color-text-muted)] flex items-center gap-1.5">
              <Calendar className="h-3 w-3" />
              <span>{L({ pt: 'Início do ciclo', en: 'Cycle start', fr: 'Début du cycle' })}</span>
            </p>
            <p className="mt-1 text-sm font-semibold text-[var(--color-text-primary)] tabular-nums">
              {formatDateByLocale(billingStatus?.startedAt ?? subscription?.startedAt, locale)}
            </p>
          </div>
          <div className="rounded-xl bg-[var(--color-bg-subtle)] p-3.5">
            <p className="text-[11px] font-medium text-[var(--color-text-muted)] flex items-center gap-1.5">
              <Clock className="h-3 w-3" />
              <span>{L({ pt: 'Validade do acesso', en: 'Access validity', fr: 'Validité de l’accès' })}</span>
            </p>
            <p className="mt-1 text-sm font-semibold text-[var(--color-text-primary)] tabular-nums">
              {validityDisplay}
            </p>
          </div>
        </div>

        {/* C. Gestão do Plano */}
        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          {!isUnlimited && (
            <button
              type="button"
              disabled={isPending}
              onClick={handlePrimaryRenewalAction}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[var(--color-action-primary)] px-4 text-xs font-semibold text-[var(--color-action-text)] hover:bg-[var(--color-action-hover)] transition-colors cursor-pointer disabled:opacity-60"
            >
              <span>
                {!isFree
                  ? L({ pt: 'Renovar', en: 'Renew', fr: 'Renouveler' })
                  : wasPreviouslyPaid
                    ? L({ pt: 'Reativar Plano', en: 'Reactivate Plan', fr: 'Réactiver le Plan' })
                    : L({ pt: 'Escolher Plano Pré-Pago', en: 'Choose Prepaid Plan', fr: 'Choisir un Plan Prépayé' })}
              </span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => onSelectSubTab('plans')}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3.5 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] transition-colors cursor-pointer"
          >
            <span>
              {L({ pt: 'Comparar planos', en: 'Compare plans', fr: 'Comparer les plans' })}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowIncludedFeatures((prev) => !prev)}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-xs font-medium text-[var(--color-action-primary)] hover:bg-[var(--color-bg-subtle)] transition-colors cursor-pointer"
          >
            <span>
              {L({
                pt: 'Consultar funcionalidades incluídas',
                en: 'View included features',
                fr: 'Consulter les fonctionnalités incluses',
              })}
            </span>
            {showIncludedFeatures ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        <p className="text-[11.5px] leading-relaxed text-[var(--color-text-muted)]">
          {PREPAID_EXPIRY_NOTE_COPY}
        </p>

        {/* Included Features Expandable Block */}
        {showIncludedFeatures && (
          <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] p-4 space-y-2.5">
            <p className="text-xs font-semibold text-[var(--color-text-primary)]">
              {L({
                pt: `Incluído no plano ${currentPlan.name}`,
                en: `Included in the ${currentPlan.name} plan`,
                fr: `Inclus dans le plan ${currentPlan.name}`,
              })}
            </p>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {currentPlan.features.map((feat, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2 text-xs text-[var(--color-text-secondary)]"
                >
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--color-action-primary)]" />
                  <span>{L(feat)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* B. Utilização e Consumo */}
      <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border-default)] pb-4">
          <div>
            <h3 className="text-base font-bold text-[var(--color-text-primary)]">
              {L({
                pt: 'Utilização e consumo',
                en: 'Usage and consumption',
                fr: 'Utilisation et consommation',
              })}
            </h3>
            <p className="mt-0.5 text-xs text-[var(--color-text-secondary)]">
              {L({
                pt: 'Os contadores abaixo reflectem apenas dados reais da tua conta. Recursos sem medição activa no servidor aparecem claramente assinalados.',
                ptPT: 'Os contadores abaixo refletem apenas dados reais da tua conta. Recursos sem medição ativa no servidor aparecem claramente assinalados.',
                en: 'Counters below reflect live measured account data only. Resources awaiting server-side metering are explicitly marked.',
                fr: 'Les compteurs ci-dessous reflètent uniquement les données réelles de votre compte. Les ressources en attente de mesure serveur sont clairement indiquées.',
              })}
            </p>
          </div>
          <button
            type="button"
            disabled={loadingUsage}
            onClick={() => void refreshUsage()}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3 text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingUsage ? 'animate-spin' : ''}`} />
            <span>{L({ pt: 'Actualizar', ptPT: 'Atualizar', en: 'Refresh', fr: 'Actualiser' })}</span>
          </button>
        </div>

        <div className="divide-y divide-[var(--color-border-default)]">
          {FEATURE_DISPLAY_ORDER.map((featureCode) => {
            const meta = COMMERCIAL_FEATURE_META[featureCode];
            const evaluation = entitlements?.[featureCode];
            const limitText = meta.formatLimit(currentPlan.limits[featureCode], locale);
            const isMeasured =
              evaluation?.meteringStatus === 'live_measured' && evaluation.currentUsage !== null;
            const percent = evaluation?.usagePercent ?? 0;

            return (
              <div
                key={featureCode}
                className="py-3.5 first:pt-0 last:pb-0 flex flex-col gap-2"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[var(--color-text-primary)]">
                      {L(meta.label)}
                    </p>
                    <p className="text-[11px] text-[var(--color-text-muted)]">
                      {L(meta.area)} · {L(evaluation?.sourceNote ?? meta.description)}
                    </p>
                  </div>

                  <div className="text-right shrink-0 tabular-nums">
                    {isMeasured && evaluation?.currentUsage !== null ? (
                      <p className="text-xs font-semibold text-[var(--color-text-primary)]">
                        {meta.formatUsage(evaluation.currentUsage, locale)}{' '}
                        <span className="font-normal text-[var(--color-text-muted)]">
                          / {limitText}
                        </span>
                      </p>
                    ) : (
                      <p className="text-xs text-[var(--color-text-secondary)]">
                        <span className="font-semibold text-[var(--color-text-primary)]">
                          {limitText}
                        </span>{' '}
                        <span className="text-[var(--color-text-muted)]">
                          ·{' '}
                          {L({
                            pt: 'Medição pendente',
                            en: 'Metering pending',
                            fr: 'Mesure en attente',
                          })}
                        </span>
                      </p>
                    )}
                  </div>
                </div>

                {isMeasured ? (
                  <div className="flex items-center gap-3">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--color-bg-subtle)]">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          evaluation?.availability === 'limit_reached'
                            ? 'bg-[var(--color-status-warning)]'
                            : 'bg-[var(--color-action-primary)]'
                        }`}
                        style={{ width: `${Math.min(100, Math.max(percent > 0 ? 4 : 0, percent))}%` }}
                      />
                    </div>
                    <span className="w-10 text-right font-mono text-[11px] text-[var(--color-text-muted)] tabular-nums">
                      {percent}%
                    </span>
                  </div>
                ) : (
                  <p className="text-[11px] text-[var(--color-text-muted)]">
                    {L({
                      pt: 'Sem bloqueios activos nesta fase inicial — o limite de referência será sincronizado com o backend comercial.',
                      ptPT: 'Sem bloqueios ativos nesta fase inicial — o limite de referência será sincronizado com o backend comercial.',
                      en: 'No active blocks during early access — reference limits will sync once the commercial backend is connected.',
                      fr: 'Aucun blocage actif en phase initiale — les limites de référence seront synchronisées avec le backend commercial.',
                    })}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between border-t border-[var(--color-border-default)] pt-4 text-xs">
          <span className="text-[var(--color-text-muted)]">
            {L({
              pt: 'Queres consultar a estrutura de créditos de IA e permissões por funcionalidade?',
              en: 'Want to review the AI credit structure and per-feature entitlements?',
              fr: 'Souhaitez-vous consulter la structure des crédits IA et des autorisations ?',
            })}
          </span>
          <button
            type="button"
            onClick={() => onSelectSubTab('usage')}
            className="shrink-0 font-semibold text-[var(--color-action-primary)] hover:underline cursor-pointer"
          >
            {L({
              pt: 'Ver Consumo e Créditos',
              en: 'View Usage & Credits',
              fr: 'Voir Consommation & Crédits',
            })}
          </button>
        </div>
      </section>
    </div>
  );
}
