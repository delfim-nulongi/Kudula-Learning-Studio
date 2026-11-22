import React from 'react';
import { Columns2, Loader2, CheckCircle2, AlertTriangle, ShieldCheck } from 'lucide-react';
import { useApp } from '@/src/stores/appContext';

function formatSavedTime(iso: string | null): string {
  if (!iso) return 'Não gravada';
  try {
    return new Intl.DateTimeFormat('pt-PT', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

/**
 * Contextual Bottom Bar — Clean, non-telemetry operational bar for workspace context,
 * real Learning Studio session status, and active async task visibility.
 */
export function ContextualBottomBar() {
  const {
    activeRoute,
    activeWorkspace,
    activeTask,
    resolvedTheme,
    openThemeValidator,
    studioStatusSummary,
    user,
  } = useApp();

  return (
    <footer className="flex h-9 shrink-0 items-center justify-between gap-4 border-t border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-4 text-[11px] text-[var(--color-text-secondary)]">
      <div className="flex min-w-0 items-center gap-3">
        <span className="truncate font-medium text-[var(--color-text-primary)]">
          {activeWorkspace ? activeWorkspace.name : 'Sem workspace activo'}
        </span>

        {activeRoute === 'studio' && (
          <div className="hidden sm:flex items-center gap-2 border-l border-[var(--color-border-default)] pl-3 font-mono tabular-nums text-[11px] text-[var(--color-text-muted)]">
            <span>
              {studioStatusSummary.linkedCount} fonte{studioStatusSummary.linkedCount === 1 ? '' : 's'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {studioStatusSummary.citationCount} citaç{studioStatusSummary.citationCount === 1 ? 'ão' : 'ões'}
            </span>
            {studioStatusSummary.pendingApprovals > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-[var(--color-status-warning)]">
                  {studioStatusSummary.pendingApprovals} aprovação pendente
                </span>
              </>
            )}
            {studioStatusSummary.lastSavedAt && (
              <>
                <span aria-hidden="true">·</span>
                <span>Guardado às {formatSavedTime(studioStatusSummary.lastSavedAt)}</span>
              </>
            )}
          </div>
        )}

        {activeTask && (
          <span className="hidden md:inline-flex items-center gap-1.5 border-l border-[var(--color-border-default)] pl-3">
            {activeTask.state === 'completed' ? (
              <CheckCircle2 className="h-3.5 w-3.5 text-[var(--color-status-success)]" />
            ) : activeTask.state === 'awaiting_approval' ? (
              <AlertTriangle className="h-3.5 w-3.5 text-[var(--color-status-warning)]" />
            ) : (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--color-action-primary)]" />
            )}
            <span className="truncate max-w-[220px]">{activeTask.title}</span>
            <span className="font-mono tabular-nums text-[var(--color-text-muted)]">
              {activeTask.progress}%
            </span>
          </span>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-3">
        {user?.safetyProfile?.minorSafeMode && (
          <span className="hidden lg:inline-flex items-center gap-1 text-[var(--color-status-success)] font-medium">
            <ShieldCheck className="h-3 w-3" />
            <span>Modo Seguro</span>
          </span>
        )}
        <span className="hidden md:inline text-[var(--color-text-muted)]">
          Tema: {resolvedTheme === 'dark' ? 'Obsidian Navy' : 'Daylight'}
        </span>
        <button
          type="button"
          onClick={openThemeValidator}
          className="inline-flex items-center gap-1 font-medium text-[var(--color-action-primary)] hover:underline cursor-pointer whitespace-nowrap"
        >
          <Columns2 className="h-3 w-3" />
          <span>SCR-210</span>
        </button>
      </div>
    </footer>
  );
}
