import React from 'react';
import {
  ArrowRight,
  ChevronRight,
  Coffee,
  Maximize2,
  Minimize2,
  PanelRightClose,
  Presentation,
  Send,
  ShieldCheck,
} from 'lucide-react';
import { KuduCompanion } from '@/src/components/kudu/KuduCompanion';
import { pickLocale } from '@/src/lib/i18n';
import { useKudu } from '@/src/lib/kudu/kuduContext';
import { useApp } from '@/src/stores/appContext';
import { Button } from '../ui/Button';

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
    openVisualBoardInStudio,
    locale,
    t,
  } = useApp();
  const { snapshot, activeDefinition, emitEvent } = useKudu();

  const L = <T,>(map: { pt: T; en: T; fr: T }) => pickLocale(locale, map);
  const isResting = snapshot.currentState === 'RESTING_ZEN';

  const handleToggleRest = () => {
    emitEvent({
      type: isResting ? 'cognitive_rest_ended' : 'cognitive_rest_started',
      source: 'TutorKuduDock',
    });
  };

  if (tutorDockState === 'collapsed') {
    return (
      <div className="hidden lg:flex shrink-0 flex-col items-center gap-1.5 border-l border-[var(--color-border-default)] bg-[var(--color-bg-surface)] py-3 px-1">
        <button
          type="button"
          onClick={() => setTutorDockState('expanded')}
          title={t('shell.openTutor')}
          aria-label={t('shell.openTutor')}
          className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--color-action-primary)] hover:bg-[var(--color-bg-subtle)] cursor-pointer"
        >
          <KuduCompanion size="xs" surface="tutor_dock_collapsed" />
        </button>
        <button
          type="button"
          onClick={openVisualBoardInStudio}
          title={L({
            pt: 'Quadro Visual Sincronizado',
            en: 'Synchronized Visual Board',
            fr: 'Tableau visuel synchronisé',
          })}
          aria-label={L({
            pt: 'Abrir Quadro Visual Sincronizado',
            en: 'Open Synchronized Visual Board',
            fr: 'Ouvrir le Tableau visuel synchronisé',
          })}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-action-primary)] transition-colors cursor-pointer"
        >
          <Presentation className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  if (tutorDockState === 'compact') {
    return (
      <aside
        aria-label={t('tutor.title')}
        className="hidden lg:flex w-16 shrink-0 flex-col items-center justify-between border-l border-[var(--color-border-default)] bg-[var(--color-bg-surface)] py-3"
      >
        <div className="flex flex-col items-center gap-2">
          <button
            type="button"
            onClick={() => setTutorDockState('expanded')}
            title={`${t('shell.openTutor')} · ${activeDefinition.displayName[locale] ?? activeDefinition.displayName['pt-AO']}`}
            aria-label={t('shell.openTutor')}
            className="flex h-11 w-11 items-center justify-center rounded-xl hover:bg-[var(--color-bg-subtle)] transition-colors cursor-pointer"
          >
            <KuduCompanion size="sm" surface="tutor_dock_compact" />
          </button>
          <span className="text-[10px] font-semibold tracking-wide text-[var(--color-text-muted)]">
            Kudu
          </span>
          <button
            type="button"
            onClick={openVisualBoardInStudio}
            title={L({
              pt: 'Quadro Visual Sincronizado',
              en: 'Synchronized Visual Board',
              fr: 'Tableau visuel synchronisé',
            })}
            aria-label={L({
              pt: 'Abrir Quadro Visual Sincronizado',
              en: 'Open Synchronized Visual Board',
              fr: 'Ouvrir le Tableau visuel synchronisé',
            })}
            className="mt-1 flex h-8 w-8 items-center justify-center rounded-lg text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-action-primary)] transition-colors cursor-pointer"
          >
            <Presentation className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex flex-col items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTutorDockState('expanded')}
            title={L({ pt: 'Expandir painel', en: 'Expand panel', fr: 'Déplier le panneau' })}
            aria-label={L({ pt: 'Expandir painel', en: 'Expand panel', fr: 'Déplier le panneau' })}
            className="rounded-lg p-2 text-[var(--color-text-muted)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] cursor-pointer"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setTutorDockState('collapsed')}
            title={L({ pt: 'Recolher painel', en: 'Collapse panel', fr: 'Réduire le panneau' })}
            aria-label={L({ pt: 'Recolher painel', en: 'Collapse panel', fr: 'Réduire le panneau' })}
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
    emitEvent({
      type: 'tutor_interaction_started',
      source: 'TutorKuduDock',
    });
    setTutorDockState('expanded');
    navigate('studio');
  };

  return (
    <aside
      aria-label={t('tutor.title')}
      className="hidden lg:flex w-[340px] xl:w-[370px] shrink-0 flex-col border-l border-[var(--color-border-default)] bg-[var(--color-bg-surface)]"
    >
      <div className="flex h-14 items-center justify-between bg-[var(--color-bg-navy)] px-4 text-white">
        <div className="flex items-center gap-2.5 min-w-0">
          <KuduCompanion size="sm" surface="tutor_dock_header" />
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-white">{t('tutor.title')}</h2>
            <p className="truncate text-[11px] text-slate-300">
              {activeDefinition.shortCaption[locale] ?? activeDefinition.shortCaption['pt-AO']}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={openVisualBoardInStudio}
            title={L({
              pt: 'Quadro Visual Sincronizado',
              en: 'Synchronized Visual Board',
              fr: 'Tableau visuel synchronisé',
            })}
            aria-label={L({
              pt: 'Abrir Quadro Visual Sincronizado',
              en: 'Open Synchronized Visual Board',
              fr: 'Ouvrir le Tableau visuel synchronisé',
            })}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
          >
            <Presentation className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleToggleRest}
            title={
              isResting
                ? L({ pt: 'Retomar acompanhamento', en: 'Resume study presence', fr: 'Reprendre l’étude' })
                : L({ pt: 'Pausa cognitiva (Zen)', en: 'Cognitive rest (Zen)', fr: 'Pause cognitive (Zen)' })
            }
            aria-label={
              isResting
                ? L({ pt: 'Retomar acompanhamento', en: 'Resume study presence', fr: 'Reprendre l’étude' })
                : L({ pt: 'Pausa cognitiva (Zen)', en: 'Cognitive rest (Zen)', fr: 'Pause cognitive (Zen)' })
            }
            className={`rounded-lg p-1.5 transition-colors cursor-pointer ${
              isResting
                ? 'bg-white/20 text-[#7DD3FC]'
                : 'text-slate-300 hover:bg-white/10 hover:text-white'
            }`}
          >
            <Coffee className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setTutorDockState('compact')}
            title={L({ pt: 'Modo compacto', en: 'Compact mode', fr: 'Mode compact' })}
            aria-label={L({ pt: 'Modo compacto', en: 'Compact mode', fr: 'Mode compact' })}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <Minimize2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setTutorDockState('collapsed')}
            title={L({ pt: 'Recolher dock', en: 'Collapse dock', fr: 'Réduire le panneau' })}
            aria-label={L({ pt: 'Recolher dock', en: 'Collapse dock', fr: 'Réduire le panneau' })}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-3.5 space-y-2.5">
          <p className="text-xs font-semibold text-[var(--color-text-primary)]">
            {L({
              pt: 'Contexto pedagógico activo',
              en: 'Active pedagogical context',
              fr: 'Contexte pédagogique actif',
            })}
          </p>
          <dl className="space-y-1.5 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--color-text-muted)]">{t('shell.workspace')}</dt>
              <dd className="truncate font-medium text-[var(--color-text-primary)]">
                {activeWorkspace?.name ?? 'Main'}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--color-text-muted)]">
                {L({ pt: 'Fontes prontas', en: 'Ready sources', fr: 'Sources prêtes' })}
              </dt>
              <dd className="font-mono tabular-nums font-medium text-[var(--color-action-primary)]">
                {readyDocsCount} {t('common.documents')}
              </dd>
            </div>
            {user?.profileType === 'general_education' && (
              <div className="flex justify-between gap-2">
                <dt className="text-[var(--color-text-muted)]">{t('auth.profile.general')}</dt>
                <dd className="truncate font-medium text-[var(--color-text-primary)]">
                  {user.onboarding.schoolContext.gradeLevel}
                </dd>
              </div>
            )}
          </dl>

          {user?.safetyProfile?.minorSafeMode && (
            <div className="flex items-center gap-2 rounded-lg border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] px-2.5 py-2 text-[11px] text-[var(--color-text-secondary)]">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-[var(--color-status-success)]" />
              <span>
                {L({
                  pt: 'Modo Seguro para menores aplicado automaticamente.',
                  en: 'Youth Safe Mode applied automatically.',
                  fr: 'Mode Sécurisé mineurs appliqué automatiquement.',
                })}
              </span>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-canvas)] p-4 space-y-3">
          <p className="text-xs font-semibold text-[var(--color-text-primary)]">
            {L({
              pt: 'Estudar com citações verificáveis',
              en: 'Study with verifiable citations',
              fr: 'Étudier avec des citations vérifiables',
            })}
          </p>
          <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
            {L({
              pt: 'Abra o Learning Studio para vincular os seus documentos, conversar com o Tutor Kudu em Split-View e saltar directamente para cada passagem citada.',
              en: 'Open Learning Studio to link your documents, chat with Tutor Kudu in Split-View, and jump straight to every cited passage.',
              fr: 'Ouvrez Learning Studio pour lier vos documents, échanger avec le Tuteur Kudu en vue partagée et accéder à chaque passage cité.',
            })}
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
            {t('dashboard.openStudio')}
          </Button>
        </div>
      </div>

      <form
        onSubmit={handleOpenInStudio}
        className="border-t border-[var(--color-border-default)] p-3"
      >
        <label htmlFor="kudu-dock-draft" className="sr-only">
          {t('tutor.placeholderGeneral')}
        </label>
        <div className="flex items-center gap-2">
          <input
            id="kudu-dock-draft"
            type="text"
            value={tutorDraft}
            onChange={(e) => setTutorDraft(e.target.value)}
            placeholder={L({
              pt: 'Escreva uma pergunta e abra no Studio...',
              en: 'Write a question and open in Studio...',
              fr: 'Posez une question et ouvrez dans le Studio...',
            })}
            className="h-9 flex-1 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-canvas)] px-3 text-xs text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:border-[var(--color-action-primary)] focus:outline-none"
          />
          <Button
            type="submit"
            size="icon"
            variant="primary"
            aria-label={t('tutor.send')}
          >
            <Send className="h-3.5 w-3.5" />
          </Button>
        </div>
      </form>
    </aside>
  );
}
