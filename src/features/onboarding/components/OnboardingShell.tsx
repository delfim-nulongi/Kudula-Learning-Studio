import React, { useEffect } from 'react';
import { Check, Moon, Sun } from 'lucide-react';
import { KuduCompanion } from '@/src/components/kudu/KuduCompanion';
import { LanguageConfirmPicker } from '@/src/components/ui/LanguageConfirmPicker';
import { pickLocale } from '@/src/lib/i18n';
import { emitKuduEvent } from '@/src/lib/kudu/kuduEventBus';
import { useApp } from '@/src/stores/appContext';

export interface OnboardingStepDescriptor {
  step: number;
  title: string;
  subtitle: string;
}

interface OnboardingShellProps {
  modeLabel: string;
  userLine: string;
  title: string;
  subtitle: string;
  steps?: OnboardingStepDescriptor[];
  activeStep?: number;
  onSelectStep?: (step: number) => void;
  onDefer: () => void;
  saving?: boolean;
  children: React.ReactNode;
  footerLeft?: React.ReactNode;
  footerRight?: React.ReactNode;
  variant?: 'default' | 'university';
  isReconfiguring?: boolean;
}

export function OnboardingShell({
  modeLabel,
  userLine,
  title,
  subtitle,
  steps,
  activeStep = 1,
  onSelectStep,
  onDefer,
  saving = false,
  children,
  footerLeft,
  footerRight,
  variant = 'default',
  isReconfiguring = false,
}: OnboardingShellProps) {
  const { locale, resolvedTheme, setThemeMode } = useApp();
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  useEffect(() => {
    if (activeStep === 1) {
      emitKuduEvent({
        type: 'onboarding_started',
        source: 'OnboardingShell',
      });
    }
  }, [activeStep]);

  const totalSteps = steps?.length ?? 1;
  const readinessPct = Math.round((activeStep / Math.max(1, totalSteps)) * 100);

  return (
    <div className="min-h-screen bg-[var(--color-bg-canvas)] text-[var(--color-text-primary)] flex flex-col">
      {/* Clean 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[var(--color-border-default)] bg-[var(--color-bg-surface)]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-[1240px] items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/assets/aistudio/Favicon_e181c020.png"
              alt="Kudula Learning Studio"
              className="h-7 w-7 shrink-0 rounded-lg object-contain"
              referrerPolicy="no-referrer"
            />
            <div className="flex flex-col leading-none">
              <span className="text-base font-bold tracking-tight text-[var(--color-text-primary)] whitespace-nowrap shrink-0">
                Kudula
              </span>
              <span className="mt-0.5 font-mono text-[8.5px] font-semibold uppercase tracking-[0.22em] text-[var(--color-text-muted)] whitespace-nowrap">
                LEARNING STUDIO
              </span>
            </div>
          </div>

          <div className="hidden md:flex items-center gap-3 text-xs text-[var(--color-text-secondary)] truncate">
            <span className="font-medium text-[var(--color-text-primary)]">{modeLabel}</span>
            {steps && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {L({
                    pt: `Passo ${activeStep} de ${totalSteps} (${readinessPct}%)`,
                    en: `Step ${activeStep} of ${totalSteps} (${readinessPct}%)`,
                    fr: `Étape ${activeStep} sur ${totalSteps} (${readinessPct}%)`,
                  })}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <LanguageConfirmPicker size="sm" align="right" />

            <button
              type="button"
              onClick={() => setThemeMode(resolvedTheme === 'dark' ? 'light' : 'dark')}
              aria-label={
                resolvedTheme === 'dark'
                  ? L({
                      pt: 'Mudar para Canónico Claro',
                      en: 'Switch to Light theme',
                      fr: 'Passer au thème Clair',
                    })
                  : L({
                      pt: 'Mudar para Obsidian Navy',
                      en: 'Switch to Obsidian Navy',
                      fr: 'Passer à Obsidian Navy',
                    })
              }
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)] transition-colors cursor-pointer"
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>

            <button
              type="button"
              onClick={onDefer}
              disabled={saving}
              className="h-10 rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-4 text-xs font-semibold text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] transition-colors whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
            >
              {isReconfiguring
                ? L({
                    pt: 'Voltar ao Workspace',
                    en: 'Back to Workspace',
                    fr: "Retour à l'espace",
                  })
                : L({
                    pt: 'Configurar Mais Tarde',
                    en: 'Set Up Later',
                    fr: 'Configurer Plus Tard',
                  })}
            </button>
          </div>
        </div>
      </header>

      {/* Main Centered Container */}
      <main className="mx-auto w-full max-w-[1240px] flex-1 px-4 py-8 sm:px-6 lg:px-8 space-y-7">
        {/* Optional Editorial Stepper */}
        {steps && steps.length > 0 && (
          <nav
            aria-label={L({
              pt: 'Etapas do onboarding',
              en: 'Onboarding steps',
              fr: "Étapes d'intégration",
            })}
            className={`grid gap-3 ${
              steps.length === 5
                ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'
                : steps.length === 2
                  ? 'grid-cols-1 sm:grid-cols-2'
                  : 'grid-cols-2 lg:grid-cols-4'
            }`}
          >
            {steps.map((item) => {
              const isActive = item.step === activeStep;
              const isCompleted = item.step < activeStep;
              return (
                <button
                  key={item.step}
                  type="button"
                  onClick={() => onSelectStep?.(item.step)}
                  className={`group rounded-2xl border p-4 text-left transition-all cursor-pointer ${
                    isActive
                      ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-container)] shadow-xs'
                      : isCompleted
                        ? 'border-[var(--color-border-default)] bg-[var(--color-bg-surface)] hover:border-[var(--color-action-primary)]/50'
                        : 'border-[var(--color-border-default)] bg-[var(--color-bg-subtle)]/70 hover:bg-[var(--color-bg-surface)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`font-mono text-[11px] font-semibold tabular-nums ${
                        isActive
                          ? 'text-[var(--color-action-primary)]'
                          : isCompleted
                            ? 'text-[var(--color-status-success)]'
                            : 'text-[var(--color-text-muted)]'
                      }`}
                    >
                      0{item.step}.{' '}
                      {isActive
                        ? L({ pt: 'Activo', en: 'Active', fr: 'Actif' })
                        : isCompleted
                          ? L({ pt: 'Concluído', en: 'Done', fr: 'Terminé' })
                          : L({ pt: 'Pendente', en: 'Pending', fr: 'À venir' })}
                    </span>
                    {isCompleted && (
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[var(--color-status-success)]/15 text-[var(--color-status-success)]">
                        <Check className="h-3 w-3" />
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-sm font-bold text-[var(--color-text-primary)] truncate">
                    {item.title}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--color-text-secondary)] truncate">
                    {item.subtitle}
                  </p>
                </button>
              );
            })}
          </nav>
        )}

        {/* Editorial Hero Header with Calm Official KUDU Welcome Companion */}
        <section
          className={
            variant === 'university'
              ? 'rounded-2xl bg-[var(--color-bg-navy)] p-6 sm:p-8 text-white'
              : 'space-y-2'
          }
        >
          <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-5">
            <KuduCompanion
              size="lg"
              stateOverride={activeStep === 1 ? 'WELCOME' : undefined}
              surface="onboarding_hero"
            />
            <div className="min-w-0 flex-1">
              <p
                className={`text-xs font-medium ${
                  variant === 'university' ? 'text-[#7DD3FC]' : 'text-[var(--color-action-primary)]'
                }`}
              >
                {userLine}
              </p>
              {title && (
                <h1
                  className={`mt-1.5 max-w-3xl text-2xl sm:text-3xl font-bold tracking-tight text-balance ${
                    variant === 'university' ? 'text-white' : 'text-[var(--color-text-primary)]'
                  }`}
                >
                  {title}
                </h1>
              )}
              {subtitle && (
                <p
                  className={`mt-2 max-w-2xl text-sm leading-relaxed ${
                    variant === 'university' ? 'text-slate-300' : 'text-[var(--color-text-secondary)]'
                  }`}
                >
                  {subtitle}
                </p>
              )}
            </div>
          </div>
        </section>

        {/* Active Step Content */}
        <div>{children}</div>

        {/* Sticky/Clean Footer Action Bar */}
        {(footerLeft || footerRight) && (
          <footer className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">{footerLeft}</div>
            <div className="flex flex-wrap items-center justify-end gap-3">
              {saving && (
                <span className="font-mono text-xs text-[var(--color-text-muted)]">
                  {L({
                    pt: 'A guardar progresso...',
                    en: 'Saving progress...',
                    fr: 'Enregistrement...',
                  })}
                </span>
              )}
              {footerRight}
            </div>
          </footer>
        )}

        {/* Quiet Legal Footer */}
        <p className="pb-4 text-center text-xs text-[var(--color-text-muted)]">
          {L({
            pt: 'Kudula · Nulongi · Dados privados isolados por conta · Lei n.º 22/11 (APD Angola)',
            en: 'Kudula · Nulongi · Private per-account data isolation · Law No. 22/11 (APD Angola)',
            fr: 'Kudula · Nulongi · Données privées isolées par compte · Loi n° 22/11 (APD Angola)',
          })}
        </p>
      </main>
    </div>
  );
}
