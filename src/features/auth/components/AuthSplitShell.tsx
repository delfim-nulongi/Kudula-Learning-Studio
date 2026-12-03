import React from 'react';
import { ArrowLeft, Moon, ShieldCheck, Sun } from 'lucide-react';
import { BrandLogo } from '@/src/components/ui/BrandLogo';
import { LanguageConfirmPicker } from '@/src/components/ui/LanguageConfirmPicker';
import { pickLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';

interface AuthSplitShellProps {
  /** 50/50 for SCR-02, 5/7 for SCR-03..SCR-06 */
  ratio?: 'equal' | 'asymmetric';
  leftHeaderBadge?: string;
  leftContent: React.ReactNode;
  leftFooter?: React.ReactNode;
  rightTopLeft?: React.ReactNode;
  rightTopBadge?: React.ReactNode;
  rightContent: React.ReactNode;
  rightFooterLeft?: React.ReactNode;
  screenCode: string;
}

/**
 * Shared bicanonical split-screen frame for Kudula F1 Auth & Recovery (SCR-02..SCR-06).
 * Preserves deep scholarly navy authority panel on the left and clean adaptive Epistemic/Midnight surface on the right.
 */
export function AuthSplitShell({
  ratio = 'asymmetric',
  leftHeaderBadge,
  leftContent,
  leftFooter,
  rightTopLeft,
  rightTopBadge,
  rightContent,
  rightFooterLeft,
  screenCode,
}: AuthSplitShellProps) {
  const { locale, resolvedTheme, setThemeMode, setAuthScreen } = useApp();
  const L = <T,>(map: { pt: T; ptPT?: T; en: T; fr: T }) => pickLocale(locale, map);

  const leftColClass = ratio === 'equal' ? 'lg:col-span-6' : 'lg:col-span-5';
  const rightColClass = ratio === 'equal' ? 'lg:col-span-6' : 'lg:col-span-7';

  return (
    <div className="min-h-screen w-full bg-[var(--color-bg-canvas)] text-[var(--color-text-primary)] grid grid-cols-1 lg:grid-cols-12">
      {/* LEFT PANEL: Deep Scholarly Navy Authority Panel */}
      <aside
        className={`${leftColClass} relative flex flex-col justify-between overflow-hidden bg-[#131B2E] dark:bg-[#0B1120] p-7 sm:p-10 lg:p-12 text-[#EAF1FF] border-b lg:border-b-0 lg:border-r border-white/10`}
      >
        {/* Subtle ambient gradients matching reference geometry */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 -left-28 h-80 w-80 rounded-full bg-[#0284C7]/20 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -right-24 h-72 w-72 rounded-full bg-[#38BDF8]/15 blur-3xl"
        />

        {/* Top Brand Row */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <BrandLogo variant="full" size="sm" forceTheme="dark" showStudioSubtitle />
          </div>
          {leftHeaderBadge && (
            <span className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/8 px-2.5 py-1 font-mono text-[11px] font-medium text-[#BAE6FD]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#38BDF8]" aria-hidden="true" />
              <span>{leftHeaderBadge}</span>
            </span>
          )}
        </div>

        {/* Center Narrative / Stepper */}
        <div className="relative z-10 my-8 lg:my-auto py-2">{leftContent}</div>

        {/* Bottom Institutional Anchor */}
        <div className="relative z-10 pt-4">
          {leftFooter ?? (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4 text-[11px] text-[#94A3B8]">
              <span>Nulongi · Kudula Learning Studio</span>
              <span className="font-mono text-[#BAE6FD]/80">
                {L({
                  pt: 'Proteção de Dados · Lei n.º 22/11',
                  en: 'Data Protection · Law No. 22/11',
                  fr: 'Protection des Données · Loi n° 22/11',
                })}
              </span>
            </div>
          )}
        </div>
      </aside>

      {/* RIGHT PANEL: Clean Epistemic Daylight / Midnight Focus Form Surface */}
      <main
        className={`${rightColClass} flex flex-col justify-between bg-[var(--color-bg-canvas)] dark:bg-[var(--color-bg-canvas)] p-6 sm:p-10 lg:p-12`}
      >
        {/* Top Utility Bar */}
        <div className="mx-auto flex w-full max-w-xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {rightTopLeft ?? (
              <button
                type="button"
                onClick={() => setAuthScreen('landing')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-action-primary)] transition-colors cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {L({
                    pt: 'Voltar à página inicial',
                    en: 'Back to homepage',
                    fr: "Retour à l'accueil",
                  })}
                </span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {rightTopBadge}
            <LanguageConfirmPicker size="sm" align="right" />
            <button
              type="button"
              onClick={() => setThemeMode(resolvedTheme === 'dark' ? 'light' : 'dark')}
              aria-label={L({
                pt: 'Alternar tema Claro/Escuro',
                en: 'Toggle Light/Dark theme',
                fr: 'Basculer le thème Clair/Sombre',
              })}
              title={
                resolvedTheme === 'dark'
                  ? L({
                      pt: 'Mudar para Epistemic Daylight',
                      en: 'Switch to Epistemic Daylight',
                      fr: 'Passer à Epistemic Daylight',
                    })
                  : L({
                      pt: 'Mudar para Midnight Focus',
                      en: 'Switch to Midnight Focus',
                      fr: 'Passer à Midnight Focus',
                    })
              }
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-2.5 text-xs font-medium text-[var(--color-text-secondary)] hover:border-[var(--color-border-strong)] hover:text-[var(--color-text-primary)] cursor-pointer whitespace-nowrap shrink-0"
            >
              {resolvedTheme === 'dark' ? (
                <>
                  <Sun className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Daylight</span>
                </>
              ) : (
                <>
                  <Moon className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Midnight</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Main Form Stage */}
        <div className="mx-auto my-auto w-full max-w-xl py-8">{rightContent}</div>

        {/* Clean Regulatory & Support Footer */}
        <footer className="mx-auto flex w-full max-w-xl flex-col sm:flex-row items-center justify-between gap-2 border-t border-[var(--color-border-default)] pt-4 text-xs text-[var(--color-text-muted)]">
          <div className="flex items-center gap-2">
            {rightFooterLeft ?? (
              <>
                <ShieldCheck className="h-3.5 w-3.5 text-[var(--color-accent-cyan)]" />
                <span>
                  {L({
                    pt: 'Conformidade APD Angola (Lei n.º 22/11)',
                    en: 'APD Angola Compliance (Law No. 22/11)',
                    fr: 'Conformité APD Angola (Loi n° 22/11)',
                  })}
                </span>
              </>
            )}
          </div>
          <div className="flex items-center gap-3">
            <span className="font-mono text-[11px]">{screenCode}</span>
            <span>•</span>
            <span>Kudula Learning Studio</span>
          </div>
        </footer>
      </main>
    </div>
  );
}
