import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Loader2, Moon, RefreshCw, Sun } from 'lucide-react';
import { motion } from 'motion/react';
import { BrandLogo } from '@/src/components/ui/BrandLogo';
import { Button } from '@/src/components/ui/Button';
import { useApp } from '@/src/stores/appContext';

interface BootStep {
  id: string;
  label: string;
}

const BOOT_STEPS: BootStep[] = [
  { id: 'theme', label: 'A carregar Design System v2.0 e preferências de tema' },
  { id: 'api', label: 'A verificar disponibilidade da API e contratos' },
  { id: 'session', label: 'A preparar sessão e contexto do workspace' },
];

/**
 * SCR-01 / SCR-158 — Splash Screen & Inicialização Cognitiva (Design System v2.0)
 * Limpo, sereno e sem telemetria decorativa, com suporte bicanónico Light/Dark.
 */
export function SplashScreen() {
  const {
    resolvedTheme,
    setThemeMode,
    isBooting,
    bootError,
    readiness,
    isAuthenticated,
    bootstrapSystem,
    dismissSplash,
  } = useApp();

  const [visualProgress, setVisualProgress] = useState(18);
  const [stepIndex, setStepIndex] = useState(0);

  useEffect(() => {
    if (bootError) return;
    const t1 = window.setTimeout(() => {
      setVisualProgress(54);
      setStepIndex(1);
    }, 320);
    const t2 = window.setTimeout(() => {
      setVisualProgress(84);
      setStepIndex(2);
    }, 740);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [bootError]);

  const isReady = !isBooting && !bootError && Boolean(readiness);
  const effectiveProgress = bootError ? visualProgress : isReady ? 100 : visualProgress;
  const activeStepLabel = bootError
    ? 'Ligação interrompida durante a inicialização.'
    : isReady
      ? isAuthenticated
        ? 'Sessão pronta. Pronto para regressar ao workspace.'
        : 'Sistema pronto. Avance para iniciar sessão ou criar conta.'
      : BOOT_STEPS[stepIndex]?.label ?? BOOT_STEPS[0].label;

  return (
    <div className="relative flex min-h-screen w-full flex-col justify-between overflow-hidden bg-[var(--color-bg-canvas)] px-6 py-6 text-[var(--color-text-primary)] transition-colors duration-200">
      {/* Subtle ambient background accent — disciplined, non-noisy */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div
          className="absolute left-1/2 top-1/2 h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl"
          style={{
            background:
              resolvedTheme === 'dark'
                ? 'radial-gradient(circle, rgba(59,130,246,0.14) 0%, rgba(56,189,248,0.06) 45%, transparent 72%)'
                : 'radial-gradient(circle, rgba(37,99,235,0.09) 0%, rgba(2,132,199,0.05) 45%, transparent 72%)',
          }}
        />
      </div>

      {/* Top Bar: Clean Theme Toggle & Phase Tag */}
      <div className="relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between">
        <span className="font-mono text-xs font-medium text-[var(--color-text-muted)]">
          Kudula Web · F0
        </span>
        <button
          type="button"
          onClick={() => setThemeMode(resolvedTheme === 'dark' ? 'light' : 'dark')}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-3 py-1.5 text-xs font-medium text-[var(--color-text-secondary)] hover:border-[var(--color-border-strong)] hover:text-[var(--color-text-primary)] cursor-pointer"
        >
          {resolvedTheme === 'dark' ? (
            <>
              <Sun className="h-3.5 w-3.5" />
              <span>Epistemic Daylight</span>
            </>
          ) : (
            <>
              <Moon className="h-3.5 w-3.5" />
              <span>Midnight Focus</span>
            </>
          )}
        </button>
      </div>

      {/* Center Stage: Official Kudula Brand & Calm Progressive Boot */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: 'easeOut' }}
        className="relative z-10 mx-auto flex w-full max-w-md flex-col items-center text-center"
      >
        <div className="mb-7 flex flex-col items-center gap-5">
          <div className="relative">
            <BrandLogo variant="emblem" size="lg" />
          </div>
          <BrandLogo variant="wordmark" size="lg" />
        </div>

        <p className="text-sm font-medium text-[var(--color-text-secondary)]">
          Inteligência para Aprender, Orientação para Crescer.
        </p>

        {/* Progress Card */}
        <div className="mt-8 w-full rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-5 text-left">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-2 font-medium text-[var(--color-text-primary)]">
              {bootError ? (
                <span className="h-2 w-2 rounded-full bg-[var(--color-status-error)]" />
              ) : isReady ? (
                <CheckCircle2 className="h-4 w-4 text-[var(--color-status-success)] shrink-0" />
              ) : (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--color-action-primary)] shrink-0" />
              )}
              <span>{activeStepLabel}</span>
            </span>
            <span className="font-mono text-[11px] font-medium text-[var(--color-text-muted)] tabular-nums">
              {effectiveProgress}%
            </span>
          </div>

          <div
            className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--color-bg-subtle)]"
            role="progressbar"
            aria-valuenow={effectiveProgress}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className={`h-full transition-all duration-300 ease-out ${
                bootError
                  ? 'bg-[var(--color-status-error)]'
                  : isReady
                    ? 'bg-[var(--color-status-success)]'
                    : 'bg-[var(--color-action-primary)]'
              }`}
              style={{ width: `${effectiveProgress}%` }}
            />
          </div>

          {bootError ? (
            <div className="mt-4 flex flex-col gap-3">
              <p className="text-xs text-[var(--color-status-error)]">{bootError}</p>
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
                onClick={() => bootstrapSystem()}
              >
                Tentar inicializar novamente
              </Button>
            </div>
          ) : (
            <div className="mt-4 flex items-center justify-between gap-3">
              <span className="text-[11px] text-[var(--color-text-muted)]">
                {isReady ? 'Design System v2.0 e API prontos' : 'A preparar fundação...'}
              </span>
              <Button
                variant="primary"
                size="sm"
                disabled={!isReady}
                rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
                onClick={dismissSplash}
              >
                {isAuthenticated ? 'Entrar no workspace' : 'Continuar para Acesso'}
              </Button>
            </div>
          )}
        </div>
      </motion.div>

      {/* Footer: Clean Brand Attribution */}
      <div className="relative z-10 mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-2 text-xs text-[var(--color-text-muted)]">
        <span>Nulongi · Kudula Platform</span>
        <span>SCR-01 / SCR-158 · Fundação Web</span>
      </div>
    </div>
  );
}
