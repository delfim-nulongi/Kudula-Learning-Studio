import React from 'react';
import { Columns2, Loader2, CheckCircle2, AlertTriangle, ShieldCheck } from 'lucide-react';
import { pickLocale, type AppLocale } from '@/src/lib/i18n';
import { useApp } from '@/src/stores/appContext';

function formatSavedTime(locale: AppLocale, iso: string | null): string {
  if (!iso) {
    return pickLocale(locale, { pt: 'Não gravada', en: 'Not saved', fr: 'Non enregistré' });
  }
  try {
    return new Intl.DateTimeFormat(locale, {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function ContextualBottomBar() {
  const {
    activeRoute,
    activeWorkspace,
    activeTask,
    resolvedTheme,
    openThemeValidator,
    studioStatusSummary,
    user,
    locale,
    t,
  } = useApp();

  const L = <T,>(map: { pt: T; en: T; fr: T }) => pickLocale(locale, map);

  return (
    <footer className="flex h-9 shrink-0 items-center justify-between gap-4 border-t border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-4 text-[11px] text-[var(--color-text-secondary)]">
      <div className="flex min-w-0 items-center gap-3">
        <span className="truncate font-medium text-[var(--color-text-primary)]">
          {activeWorkspace
            ? activeWorkspace.name
            : L({ pt: 'Sem workspace activo', en: 'No active workspace', fr: 'Aucun espace actif' })}
        </span>

        {activeRoute === 'studio' && (
          <div className="hidden sm:flex items-center gap-2 border-l border-[var(--color-border-default)] pl-3 font-mono tabular-nums text-[11px] text-[var(--color-text-muted)]">
            <span>
              {studioStatusSummary.linkedCount} {t('common.sources')}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {studioStatusSummary.citationCount} {t('shell.citations').toLowerCase()}
            </span>
            {studioStatusSummary.pendingApprovals > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-semibold text-[var(--color-status-warning)]">
                  {studioStatusSummary.pendingApprovals} {t('shell.pendingApprovals').toLowerCase()}
                </span>
              </>
            )}
            {studioStatusSummary.lastSavedAt && (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  {L({ pt: 'Guardado às', en: 'Saved at', fr: 'Enregistré à' })}{' '}
                  {formatSavedTime(locale, studioStatusSummary.lastSavedAt)}
                </span>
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
            <span>{L({ pt: 'Modo Seguro', en: 'Safe Mode', fr: 'Mode Sécurisé' })}</span>
          </span>
        )}
        <span className="hidden xl:inline font-mono text-[10px] uppercase tracking-wider text-[var(--color-text-muted)]">
          Kudula Learning Studio
        </span>
        <span className="hidden md:inline text-[var(--color-text-muted)]">
          {L({ pt: 'Tema', en: 'Theme', fr: 'Thème' })}:{' '}
          {resolvedTheme === 'dark' ? 'Obsidian Navy' : 'Daylight'}
        </span>
        <button
          type="button"
          onClick={openThemeValidator}
          className="inline-flex items-center gap-1 font-medium text-[var(--color-action-primary)] hover:underline cursor-pointer whitespace-nowrap"
        >
          <Columns2 className="h-3 w-3" />
          <span>{t('nav.themeValidator')}</span>
        </button>
      </div>
    </footer>
  );
}
