import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Brain,
  CheckCircle2,
  Compass,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';
import type { KuiAssessmentKind } from '@/src/types/contracts';
import { KuiQuickExplorerModal } from './KuiQuickExplorerModal';

export function KuiDashboardCard() {
  const { locale, kuiOverview, refreshKuiProfile, openSettingsAtSection, openOnboarding } = useApp();
  const [modalKind, setModalKind] = useState<KuiAssessmentKind | null>(null);

  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  useEffect(() => {
    void refreshKuiProfile();
  }, [locale, refreshKuiProfile]);

  const profile = kuiOverview?.profile;
  if (!profile) return null;

  const { declared, immediateInsight, consent, silentTutorAdaptationActive } = profile;
  const mi = declared.multipleIntelligences;
  const riasec = declared.riasec;

  const formatLabels = declared.preferences.preferredFormats
    .map((id) => kuiOverview.catalog.learningFormats.find((f) => f.id === id)?.label ?? id)
    .slice(0, 3);

  const joiner = L({ pt: ' e ', en: ' and ', fr: ' et ' });

  return (
    <>
      <section className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-[var(--color-action-primary)]">
              <Sparkles className="w-4 h-4" />
              <span className="text-[11px] font-semibold uppercase tracking-[0.06em]">
                {L({
                  pt: 'Perfil Dinâmico de Aprendizagem · KUI',
                  en: 'Dynamic Learning Profile · KUI',
                  fr: "Profil dynamique d'apprentissage · KUI",
                })}
              </span>
            </div>
            <h2 className="text-[17px] font-bold text-[var(--color-text-primary)] leading-snug">
              {immediateInsight.headline}
            </h2>
            <p className="text-[12.5px] text-[var(--color-text-secondary)] max-w-2xl leading-relaxed">
              {immediateInsight.summary}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openOnboarding(1)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3 py-1.5 text-[12px] font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:border-[var(--color-action-primary)]/40 transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-[var(--color-action-primary)]" />
              {L({
                pt: 'Reconfigurar Perfil / Calibração',
                en: 'Reconfigure Profile / Calibration',
                fr: 'Reconfigurer le profil / Calibration',
              })}
            </button>
            <button
              type="button"
              onClick={() => openSettingsAtSection('intelligence')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] px-3 py-1.5 text-[12px] font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] hover:border-[var(--color-action-primary)]/40 transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              {L({
                pt: 'Transparência & Privacidade',
                en: 'Transparency & Privacy',
                fr: 'Transparence & Confidentialité',
              })}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* Card 1: Declared learning calibration */}
          <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[var(--color-text-muted)]">
                {L({
                  pt: 'Estilo Calibrado',
                  en: 'Calibrated Style',
                  fr: 'Style calibré',
                })}
              </span>
              <span className="text-[11px] font-medium text-[var(--color-action-primary)]">
                {L({ pt: 'Declarado', en: 'Declared', fr: 'Déclaré' })}
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {formatLabels.map((label) => (
                <span
                  key={label}
                  className="inline-flex items-center rounded-md border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-2 py-0.5 text-[11.5px] font-medium text-[var(--color-text-primary)]"
                >
                  {label}
                </span>
              ))}
            </div>
            <p className="text-[11.5px] text-[var(--color-text-secondary)] leading-snug">
              {immediateInsight.tutorCalibrationBullets[1] ??
                L({
                  pt: 'Aplicado automaticamente no Tutor Kudu e Kudu Voice.',
                  en: 'Automatically applied to Tutor Kudu and Kudu Voice.',
                  fr: 'Appliqué automatiquement au Tuteur Kudu et à Kudu Voice.',
                })}
            </p>
          </div>

          {/* Card 2: Multiple Intelligences exploratory card */}
          <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-3.5 flex flex-col justify-between gap-2.5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[var(--color-text-primary)]">
                  <Brain className="w-3.5 h-3.5 text-[var(--color-action-primary)]" />
                  {L({
                    pt: 'Inteligências Múltiplas',
                    en: 'Multiple Intelligences',
                    fr: 'Intelligences multiples',
                  })}
                </span>
                {mi ? (
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <span className="text-[10.5px] text-[var(--color-text-muted)]">~40s</span>
                )}
              </div>
              <p className="mt-1.5 text-[11.5px] text-[var(--color-text-secondary)] leading-snug">
                {mi
                  ? `${L({
                      pt: 'Destaque exploratório:',
                      en: 'Exploratory highlight:',
                      fr: 'Point fort exploratoire :',
                    })} ${mi.topDimensions
                      .slice(0, 2)
                      .map((d) => d.label)
                      .join(joiner)}.`
                  : L({
                      pt: 'Mapeia rapidamente que tipos de explicação e analogia funcionam melhor para ti.',
                      en: 'Quickly map which explanation styles and analogies work best for you.',
                      fr: "Cartographiez rapidement quels types d'explications et d'analogies vous conviennent le mieux.",
                    })}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setModalKind('multiple_intelligences')}
              className="inline-flex items-center gap-1 text-[12px] font-semibold text-[var(--color-action-primary)] hover:underline self-start cursor-pointer"
            >
              {mi
                ? L({ pt: 'Ver ou actualizar', en: 'View or update', fr: 'Voir ou mettre à jour' })
                : L({ pt: 'Explorar agora (40s)', en: 'Explore now (40s)', fr: 'Explorer maintenant (40s)' })}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Card 3: RIASEC interests exploratory card */}
          <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-3.5 flex flex-col justify-between gap-2.5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[var(--color-text-primary)]">
                  <Compass className="w-3.5 h-3.5 text-[var(--color-action-primary)]" />
                  {L({
                    pt: 'Interesses (RIASEC)',
                    en: 'Interests (RIASEC)',
                    fr: 'Intérêts (RIASEC)',
                  })}
                </span>
                {riasec?.riasecCode ? (
                  <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                    {riasec.riasecCode}
                  </span>
                ) : (
                  <span className="text-[10.5px] text-[var(--color-text-muted)]">~30s</span>
                )}
              </div>
              <p className="mt-1.5 text-[11.5px] text-[var(--color-text-secondary)] leading-snug">
                {riasec
                  ? riasec.topDimensions
                      .slice(0, 3)
                      .map((d) => d.label.split(' ')[0])
                      .join(' · ')
                  : L({
                      pt: 'Descobre as áreas que mais te motivam para personalizar exemplos e percursos.',
                      en: 'Discover the fields that motivate you most to personalize examples and pathways.',
                      fr: 'Découvrez les domaines qui vous motivent le plus pour personnaliser les exemples et parcours.',
                    })}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setModalKind('riasec')}
              className="inline-flex items-center gap-1 text-[12px] font-semibold text-[var(--color-action-primary)] hover:underline self-start cursor-pointer"
            >
              {riasec
                ? L({ pt: 'Ver ou actualizar', en: 'View or update', fr: 'Voir ou mettre à jour' })
                : L({ pt: 'Explorar agora (30s)', en: 'Explore now (30s)', fr: 'Explorer maintenant (30s)' })}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Subtle non-intrusive status strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11.5px] text-[var(--color-text-muted)] border-t border-[var(--color-border-default)]">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            {consent.behavioralPersonalization
              ? silentTutorAdaptationActive
                ? L({
                    pt: 'Adaptação silenciosa do Tutor Kudu activa com base nos teus padrões recentes.',
                    en: 'Silent Tutor Kudu adaptation is active based on your recent patterns.',
                    fr: 'Adaptation silencieuse du Tuteur Kudu active selon vos habitudes récentes.',
                  })
                : L({
                    pt: 'Adaptação silenciosa preparada — o Tutor ajusta-se suavemente à medida que estudas.',
                    en: 'Silent adaptation ready — the Tutor gently adjusts as you study.',
                    fr: 'Adaptation silencieuse prête — le Tuteur s’ajuste en douceur au fil de vos études.',
                  })
              : L({
                  pt: 'Adaptação comportamental pausada (apenas preferências declaradas activas).',
                  en: 'Behavioral adaptation paused (only declared preferences active).',
                  fr: 'Adaptation comportementale en pause (seules les préférences déclarées sont actives).',
                })}
          </span>
          {consent.minorEnhancedProtection && (
            <span className="font-medium text-emerald-700 dark:text-emerald-300">
              {L({
                pt: 'Protecção reforçada para menores activa',
                en: 'Enhanced minor protection active',
                fr: 'Protection renforcée pour mineurs active',
              })}
            </span>
          )}
        </div>
      </section>

      <KuiQuickExplorerModal kind={modalKind} onClose={() => setModalKind(null)} />
    </>
  );
}
