import React, { useState } from 'react';
import { ArrowRight, Info, X } from 'lucide-react';
import { COMMERCIAL_FEATURE_META } from '@/src/lib/commercial/planCatalog';
import { useCommercial } from '@/src/lib/commercial/commercialContext';
import type { CommercialFeatureCode } from '@/src/lib/commercial/types';
import { pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';

interface ContextualPlanNoticeProps {
  featureCode: CommercialFeatureCode;
  className?: string;
}

/**
 * Reusable, calm, non-blocking contextual upgrade notice.
 *
 * Appears ONLY when a real measured resource has reached its current plan's reference limit.
 * Never blocks early-access users from continuing their work.
 */
export function ContextualPlanNotice({ featureCode, className = '' }: ContextualPlanNoticeProps) {
  const { locale } = useApp();
  const { getEntitlement, openSubscriptionArea } = useCommercial();
  const [dismissed, setDismissed] = useState(false);

  const evaluation = getEntitlement(featureCode);

  if (
    dismissed ||
    !evaluation ||
    evaluation.meteringStatus !== 'live_measured' ||
    evaluation.availability !== 'limit_reached' ||
    evaluation.currentUsage === null
  ) {
    return null;
  }

  const meta = COMMERCIAL_FEATURE_META[featureCode];
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  return (
    <div
      role="status"
      className={`rounded-2xl border border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${className}`}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-action-primary)]" />
        <div className="min-w-0 space-y-0.5">
          <p className="text-xs font-medium text-[var(--color-text-primary)] leading-relaxed">
            {L({
              pt: 'Já atingiste o limite disponível no teu plano actual. Conhece os planos da Kudula e descobre mais possibilidades de aprendizagem.',
              ptPT: 'Já atingiste o limite disponível no teu plano atual. Conhece os planos da Kudula e descobre mais possibilidades de aprendizagem.',
              en: 'You have reached the available limit on your current plan. Explore Kudula’s plans to discover more learning capacity.',
              fr: 'Vous avez atteint la limite disponible de votre plan actuel. Découvrez les plans de Kudula pour élargir vos possibilités d’apprentissage.',
            })}
          </p>
          <p className="text-[11px] text-[var(--color-text-muted)] tabular-nums">
            {L(meta.shortLabel)}: {meta.formatUsage(evaluation.currentUsage, locale)} /{' '}
            {meta.formatLimit(evaluation.limit, locale)} ({evaluation.planName}) ·{' '}
            {L({
              pt: 'Podes continuar a usar livremente durante o acesso inicial gratuito.',
              en: 'You can continue using Kudula freely during early access.',
              fr: 'Vous pouvez continuer librement durant l’accès initial gratuit.',
            })}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => openSubscriptionArea('plans')}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--color-action-primary)] px-3 text-xs font-semibold text-[var(--color-action-text)] hover:bg-[var(--color-action-hover)] transition-colors cursor-pointer whitespace-nowrap"
        >
          <span>{L({ pt: 'Conhecer planos', en: 'View plans', fr: 'Voir les plans' })}</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          aria-label={L({ pt: 'Ocultar aviso', en: 'Dismiss notice', fr: 'Masquer l’avis' })}
          onClick={() => setDismissed(true)}
          className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--color-text-muted)] hover:bg-[var(--color-bg-surface)] hover:text-[var(--color-text-primary)] cursor-pointer"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
