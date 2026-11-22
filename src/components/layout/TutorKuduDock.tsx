import React from 'react';
import {
  ArrowRight,
  ChevronRight,
  Maximize2,
  Minimize2,
  PanelRightClose,
  Send,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { useApp } from '@/src/stores/appContext';
import { Button } from '../ui/Button';

/**
 * Tutor Kudu Dock — Global 3-State Collapsible Side Panel (outside /studio).
 * Preserves draft and workspace context and launches straight into the F2 Learning Studio.
 */
export function TutorKuduDock() {
  const {
    tutorDockState,
    setTutorDockState,
    tutorDraft,
    setTutorDraft,
    activeWorkspace,
    documents,
    user,
    navigate,
  } = useApp();

  if (tutorDockState === 'collapsed') {
    return (
      <div className="hidden lg:flex shrink-0 flex-col items-center border-l border-[var(--color-border-default)] bg-[var(--color-bg-surface)] py-3 px-1">
        <button
          type="button"
          onClick={() => setTutorDockState('expanded')}
          title="Abrir Tutor Kudu"
          aria-label="Abrir Tutor Kudu Dock"
          className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--color-action-primary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer"
        >
          <Sparkles className="h-4 w-4" />
        </button>
      </div>
    );
  }

  if (tutorDockState === 'compact') {
    return (
      <aside
        aria-label="Tutor Kudu (modo compacto)"
        className="hidden lg:flex w-16 shrink-0 flex-col items-center justify-between border-l border-[var(--color-border-default)] bg-[var(--color-bg-surface)] py-3"
      >
        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={() => setTutorDockState('expanded')}
            title="Expandir Tutor Kudu"
            aria-label="Expandir Tutor Kudu"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] text-[var(--color-action-primary)] hover:border-[var(--color-action-primary)] cursor-pointer"
          >
            <Sparkles className="h-4 w-4" />
          </button>
          <span className="text-[10px] font-semibold tracking-wide text-[var(--color-text-muted)]">
            Kudu
          </span>
        </div>

        <div className="flex flex-col items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTutorDockState('expanded')}
            title="Expandir painel"
            aria-label="Expandir painel"
            className="rounded-lg p-2 text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] cursor-pointer"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setTutorDockState('collapsed')}
            title="Recolher totalmente"
            aria-label="Recolher painel totalmente"
            className="rounded-lg p-2 text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] cursor-pointer"
          >
            <PanelRightClose className="h-3.5 w-3.5" />
          </button>
        </div>
      </aside>
    );
  }

  const readyDocsCount = documents.filter((d) => d.status === 'ready').length;

  const handleOpenInStudio = (e: React.FormEvent) => {
    e.preventDefault();
    setTutorDockState('expanded');
    navigate('studio');
  };

  return (
    <aside
      aria-label="Tutor Kudu Dock"
      className="hidden lg:flex w-[340px] xl:w-[370px] shrink-0 flex-col border-l border-[var(--color-border-default)] bg-[var(--color-bg-surface)]"
    >
      {/* Deep Navy Header matching SCR-26 */}
      <div className="flex h-14 items-center justify-between bg-[var(--color-bg-navy)] px-4 text-white">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#006591] text-white">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-white">Tutor Kudu</h2>
            <p className="truncate text-[11px] text-slate-300">
              Pronto no Estúdio de Aprendizagem
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setTutorDockState('compact')}
            title="Modo compacto"
            aria-label="Reduzir para modo compacto"
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <Minimize2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setTutorDockState('collapsed')}
            title="Recolher dock"
            aria-label="Recolher Tutor Kudu Dock"
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Dock Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-3.5 space-y-2.5">
          <p className="text-xs font-semibold text-[var(--color-text-primary)]">
            Contexto pedagógico activo
          </p>
          <dl className="space-y-1.5 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--color-text-muted)]">Workspace</dt>
              <dd className="truncate font-medium text-[var(--color-text-primary)]">
                {activeWorkspace?.name ?? 'Principal'}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--color-text-muted)]">Fontes prontas</dt>
              <dd className="font-mono tabular-nums font-medium text-[var(--color-action-primary)]">
                {readyDocsCount} documento{readyDocsCount === 1 ? '' : 's'}
              </dd>
            </div>
            {user?.profileType === 'general_education' && (
              <div className="flex justify-between gap-2">
                <dt className="text-[var(--color-text-muted)]">Ensino Geral</dt>
                <dd className="truncate font-medium text-[var(--color-text-primary)]">
                  {user.onboarding.schoolContext.gradeLevel}
                </dd>
              </div>
            )}
          </dl>

          {user?.safetyProfile?.minorSafeMode && (
            <div className="flex items-center gap-2 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-2.5 py-2 text-[11px] text-[var(--color-text-secondary)]">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[var(--color-status-success)]" />
              <span>Modo Seguro para menores aplicado automaticamente.</span>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] p-4 space-y-3">
          <p className="text-xs font-semibold text-[var(--color-text-primary)]">
            Estudar com citações verificáveis
          </p>
          <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
            Abra o Learning Studio para vincular os seus PDFs e TXTs, conversar com o Tutor Kudu em
            Split-View e saltar directamente para cada passagem citada no Leitor Activo.
          </p>
          <Button
            size="sm"
            variant="primary"
            className="w-full"
            onClick={() => {
              setTutorDockState('expanded');
              navigate('studio');
            }}
            rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
          >
            Abrir Learning Studio
          </Button>
        </div>
      </div>

      {/* Persistent Draft Composer -> carries draft directly into Studio */}
      <form
        onSubmit={handleOpenInStudio}
        className="border-t border-[var(--color-border-default)] p-3"
      >
        <label htmlFor="kudu-dock-draft" className="sr-only">
          Escrever pergunta para o Tutor Kudu
        </label>
        <div className="flex items-center gap-2">
          <input
            id="kudu-dock-draft"
            type="text"
            value={tutorDraft}
            onChange={(e) => setTutorDraft(e.target.value)}
            placeholder="Escreva uma pergunta e abra no Studio..."
            className="h-9 flex-1 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
          />
          <Button
            type="submit"
            size="icon"
            variant="primary"
            aria-label="Abrir pergunta no Learning Studio"
          >
            <Send className="h-3.5 w-3.5" />
          </Button>
        </div>
      </form>
    </aside>
  );
}
