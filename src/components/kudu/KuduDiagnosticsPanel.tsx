import React, { useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Film,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { getReadableApiError, kudulaApi } from '@/src/lib/api/client';
import { formatBytes, pickLocale } from '@/src/lib/i18n';
import { KUDU_CANONICAL_STATE_LIST } from '@/src/lib/kudu/canonicalStates';
import { useKudu, useKuduDiagnostics } from '@/src/lib/kudu/kuduContext';
import { setKuduVideoCatalog, useKuduVideoCatalog } from '@/src/lib/kudu/kuduVideoCatalog';
import type { KuduStateId } from '@/src/lib/kudu/types';
import { useApp } from '@/src/stores/appContext';
import { KuduCompanion } from './KuduCompanion';

const MAX_CLIENT_VIDEO_BYTES = 8 * 1024 * 1024;

/**
 * Real KUDU Character System Diagnostics & Short Video Clip Studio (Settings -> AI Diagnostics).
 * Displays strictly verified runtime state, genuine asset/fallback status, real transition timings,
 * active-animation FPS samples, suppression counters, live telemetry log, interactive 12-state
 * verification triggers, and server-cached short MP4/WebM clip management per behavioural state.
 */
export function KuduDiagnosticsPanel() {
  const { locale, pushToast } = useApp();
  const { setState, returnToResting } = useKudu();
  const diag = useKuduDiagnostics();
  const { catalog } = useKuduVideoCatalog();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadTargetState, setUploadTargetState] = useState<KuduStateId | null>(null);
  const [busyStateId, setBusyStateId] = useState<KuduStateId | null>(null);

  const L = <T,>(map: { pt: T; en: T; fr: T }) => pickLocale(locale, map);

  const handleTestState = (id: KuduStateId) => {
    setState(id, {
      source: 'settings_diagnostics_verify',
      force: true,
      bypassCooldown: true,
    });
  };

  const handleTriggerUpload = (stateId: KuduStateId) => {
    setUploadTargetState(stateId);
    fileInputRef.current?.click();
  };

  const handleVideoFileSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    const stateId = uploadTargetState;
    setUploadTargetState(null);
    if (!file || !stateId) return;

    if (file.size > MAX_CLIENT_VIDEO_BYTES) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Clipe excede 8 MB',
          en: 'Clip exceeds 8 MB limit',
          fr: 'Le clip dépasse 8 Mo',
        }),
        description: L({
          pt: 'Use um vídeo curto MP4 ou WebM (3s–4s) com até 8 MB.',
          en: 'Use a short 3s–4s MP4 or WebM video up to 8 MB.',
          fr: 'Utilisez une courte vidéo MP4 ou WebM (3s–4s) de 8 Mo maximum.',
        }),
      });
      return;
    }

    setBusyStateId(stateId);
    try {
      const res = await kudulaApi.uploadKuduVideo(stateId, file);
      setKuduVideoCatalog(res.data.catalog);
      handleTestState(stateId);
      pushToast({
        tone: 'success',
        title: L({
          pt: 'Clipe KUDU guardado em cache',
          en: 'KUDU state clip cached',
          fr: 'Clip KUDU mis en cache',
        }),
        description: L({
          pt: `O estado ${stateId} reproduz agora o vídeo curto mudo automaticamente.`,
          en: `${stateId} will now automatically play this muted short clip.`,
          fr: `L'état ${stateId} lit désormais ce court clip muet automatiquement.`,
        }),
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Falha ao guardar clipe',
          en: 'Failed to save clip',
          fr: "Impossible d'enregistrer le clip",
        }),
        description: getReadableApiError(
          err,
          L({
            pt: 'Verifique se o ficheiro é um MP4 ou WebM válido.',
            en: 'Ensure the file is a valid MP4 or WebM clip.',
            fr: 'Vérifiez que le fichier est un clip MP4 ou WebM valide.',
          }),
        ),
      });
    } finally {
      setBusyStateId(null);
    }
  };

  const handleRemoveVideo = async (stateId: KuduStateId) => {
    setBusyStateId(stateId);
    try {
      const res = await kudulaApi.deleteKuduVideo(stateId);
      setKuduVideoCatalog(res.data.catalog);
      pushToast({
        tone: 'info',
        title: L({
          pt: 'Clipe removido',
          en: 'Clip removed',
          fr: 'Clip supprimé',
        }),
        description: L({
          pt: `${stateId} voltou à coreografia Motion 2.5D.`,
          en: `${stateId} returned to Motion 2.5D choreography.`,
          fr: `${stateId} est revenu à la chorégraphie Motion 2.5D.`,
        }),
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: L({
          pt: 'Erro ao remover clipe',
          en: 'Error removing clip',
          fr: 'Erreur lors de la suppression',
        }),
        description: getReadableApiError(err, 'Erro inesperado.'),
      });
    } finally {
      setBusyStateId(null);
    }
  };

  const videoByState = new Map(catalog.items.map((item) => [item.stateId, item]));
  const activeVideoReady = videoByState.get(diag.activeState)?.status === 'ready';

  return (
    <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-6 shadow-xs space-y-5">
      <input
        ref={fileInputRef}
        type="file"
        accept="video/mp4,video/webm"
        className="hidden"
        onChange={handleVideoFileSelected}
      />

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border-default)] pb-4">
        <div className="flex items-center gap-3 min-w-0">
          <KuduCompanion size="lg" surface="settings_diagnostics" ignoreVisibilityPref />
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-[var(--color-text-primary)]">
              {L({
                pt: 'Diagnóstico & Estúdio de Animação KUDU',
                en: 'KUDU Character Diagnostics & Animation Studio',
                fr: 'Diagnostic & Studio Animation KUDU',
              })}
            </h3>
            <p className="text-xs text-[var(--color-text-secondary)]">
              {L({
                pt: 'Telemetria real de estados, coreografia Motion 2.5D e cache de vídeos curtos MP4/WebM.',
                en: 'Real state telemetry, Motion 2.5D choreography, and cached short MP4/WebM state clips.',
                fr: 'Télémétrie réelle, chorégraphie Motion 2.5D et cache de courts clips MP4/WebM.',
              })}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => returnToResting('diagnostics_reset')}
          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 text-xs font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-subtle)] hover:text-[var(--color-text-primary)] transition-colors cursor-pointer whitespace-nowrap"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>{L({ pt: 'Repor repouso', en: 'Return to rest', fr: 'Retour au repos' })}</span>
        </button>
      </div>

      {/* Asset & Renderer Truthfulness Banner */}
      <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] p-4 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--color-text-primary)]">
            {activeVideoReady || diag.assetStatus.official3DModelAvailable ? (
              <CheckCircle2 className="h-4 w-4 text-[var(--color-status-success)]" />
            ) : (
              <AlertTriangle className="h-4 w-4 text-[var(--color-status-warning)]" />
            )}
            {L({
              pt: 'Renderizador Activo & Vídeos em Cache',
              en: 'Active Renderer & Cached Video Clips',
              fr: 'Moteur de Rendu & Clips Vidéo en Cache',
            })}
          </span>
          <span className="font-mono text-[11px] font-semibold text-[var(--color-action-primary)]">
            {activeVideoReady ? 'video_cached' : diag.activeRenderer}
          </span>
        </div>
        <p className="text-xs leading-relaxed text-[var(--color-text-secondary)]">
          {L({
            pt: 'Todos os 12 estados usam coreografia dinâmica expressiva em tempo real. Pode associar clipes curtos mudos (MP4/WebM de 3s–4s) a qualquer estado abaixo para reprodução instantânea em cache. A síntese automática por IA (Gemini Omni Flash) requer chave API com facturação activa e encontra-se inactiva.',
            en: 'All 12 states run real-time expressive choreography. You can attach muted 3s–4s MP4/WebM clips to any state below for instant cached playback. Cloud AI video synthesis (Gemini Omni Flash) requires a billing-enabled API key and is currently inactive.',
            fr: 'Les 12 états utilisent une chorégraphie dynamique en temps réel. Vous pouvez associer de courts clips muets MP4/WebM (3s–4s) ci-dessous. La synthèse vidéo cloud (Gemini Omni Flash) nécessite une clé API facturée.',
          })}
        </p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[var(--color-text-muted)] font-mono tabular-nums">
          <span>
            {L({ pt: 'Clipes em cache', en: 'Cached clips', fr: 'Clips en cache' })}:{' '}
            {catalog.readyCount}/{catalog.totalStates}
          </span>
          <span>·</span>
          <span>3D GLB: {diag.assetStatus.official3DModelAvailable ? 'LOADED' : 'MISSING'}</span>
          <span>·</span>
          <span>
            {L({ pt: 'Retrato oficial', en: 'Official portrait', fr: 'Portrait officiel' })}:{' '}
            {diag.assetStatus.fallbackImageLoaded
              ? `${diag.assetStatus.assetLoadTimeMs ?? 0} ms`
              : diag.assetStatus.fallbackImageError
                ? 'ERROR'
                : 'LOADING'}
          </span>
          <span>·</span>
          <span>
            {L({ pt: 'Modo efectivo', en: 'Effective mode', fr: 'Mode effectif' })}:{' '}
            {diag.effectiveAnimationMode}
            {diag.osReducedMotion ? ' (OS reduced-motion)' : ''}
          </span>
        </div>
      </div>

      {/* Real Measured Counters (Zero Fabricated Values) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-3">
          <p className="text-[11px] text-[var(--color-text-muted)]">
            {L({ pt: 'Estado Activo', en: 'Active State', fr: 'État Actif' })}
          </p>
          <p className="mt-1 font-mono text-xs font-bold text-[var(--color-action-primary)] truncate">
            {diag.activeState}
          </p>
          <p className="mt-0.5 text-[10.5px] text-[var(--color-text-muted)]">
            {L({ pt: 'Repouso', en: 'Resting', fr: 'Repos' })}: {diag.restingState}
          </p>
        </div>

        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-3">
          <p className="text-[11px] text-[var(--color-text-muted)]">
            {L({ pt: 'Transições Reais', en: 'Real Transitions', fr: 'Transitions Réelles' })}
          </p>
          <p className="mt-1 font-mono text-base font-bold tabular-nums text-[var(--color-text-primary)]">
            {diag.totalTransitions}
          </p>
          <p className="mt-0.5 text-[10.5px] text-[var(--color-text-muted)] tabular-nums">
            {diag.avgTransitionMs !== null ? `${diag.avgTransitionMs} ms avg` : '—'}
          </p>
        </div>

        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-3">
          <p className="text-[11px] text-[var(--color-text-muted)]">
            {L({ pt: 'FPS em Transição', en: 'Measured Transition FPS', fr: 'FPS Mesuré' })}
          </p>
          <p className="mt-1 font-mono text-base font-bold tabular-nums text-[var(--color-text-primary)]">
            {diag.measuredFps !== null ? `${diag.measuredFps} FPS` : '—'}
          </p>
          <p className="mt-0.5 text-[10.5px] text-[var(--color-text-muted)]">
            {L({ pt: 'Sem loop inactivo', en: 'Zero idle loop', fr: 'Sans boucle inactive' })}
          </p>
        </div>

        <div className="rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-surface)] p-3">
          <p className="text-[11px] text-[var(--color-text-muted)]">
            {L({ pt: 'Protecções Activas', en: 'Guardrails Fired', fr: 'Protections Actives' })}
          </p>
          <p className="mt-1 font-mono text-xs font-bold tabular-nums text-[var(--color-text-primary)]">
            {diag.suppressedByPriority}P · {diag.suppressedByCooldown}C · {diag.suppressedByDuplicate}D
          </p>
          <p className="mt-0.5 text-[10.5px] text-[var(--color-text-muted)] tabular-nums">
            {L({ pt: 'Interrupções', en: 'Interrupts', fr: 'Interruptions' })}: {diag.interruptedAnimations}
          </p>
        </div>
      </div>

      {/* 12 Canonical States Verification & Short Video Clip Matrix */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-text-primary)]">
            <ShieldCheck className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
            {L({
              pt: '12 Estados Canónicos & Clipes Curtos (MP4/WebM)',
              en: '12 Canonical States & Short Video Clips (MP4/WebM)',
              fr: '12 États Canoniques & Courts Clips (MP4/WebM)',
            })}
          </span>
          <span className="text-[11px] text-[var(--color-text-muted)]">
            {L({
              pt: 'Clique num cartão para pré-visualizar ou carregue um clipe mudo de 3s–4s',
              en: 'Click a card to preview or attach a muted 3s–4s clip',
              fr: 'Cliquez pour prévisualiser ou associer un clip muet 3s–4s',
            })}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {KUDU_CANONICAL_STATE_LIST.map((st) => {
            const isCurrent = diag.activeState === st.id;
            const clip = videoByState.get(st.id);
            const hasVideo = clip?.status === 'ready' && Boolean(clip.videoUrl);
            const isBusy = busyStateId === st.id;

            return (
              <div
                key={st.id}
                className={`rounded-xl border p-3 transition-colors space-y-2 ${
                  isCurrent
                    ? 'border-[var(--color-action-primary)] bg-[var(--color-bg-subtle)]'
                    : 'border-[var(--color-border-default)] bg-[var(--color-bg-surface)]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => handleTestState(st.id)}
                  className="w-full text-left cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-1 text-[10px] font-mono text-[var(--color-text-muted)]">
                    <span>
                      {String(st.order).padStart(2, '0')} · P{st.priority}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 font-sans text-[10px] font-semibold ${
                        hasVideo
                          ? 'text-[var(--color-status-success)]'
                          : 'text-[var(--color-text-muted)]'
                      }`}
                    >
                      <Film className="h-3 w-3" />
                      {hasVideo
                        ? L({ pt: 'Vídeo activo', en: 'Video ready', fr: 'Vidéo prête' })
                        : 'Motion 2.5D'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs font-semibold text-[var(--color-text-primary)] truncate">
                    {st.displayName[locale] ?? st.displayName['pt-AO']}
                  </p>
                  <p className="font-mono text-[10px] text-[var(--color-text-muted)] truncate">
                    {st.internalName}
                  </p>
                </button>

                <div className="flex items-center justify-between gap-1.5 border-t border-[var(--color-border-default)] pt-2">
                  <span className="font-mono text-[10px] text-[var(--color-text-muted)] truncate">
                    {hasVideo && clip?.fileSizeBytes
                      ? formatBytes(clip.fileSizeBytes, locale)
                      : L({ pt: 'Sem MP4', en: 'No clip', fr: 'Sans clip' })}
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleTriggerUpload(st.id)}
                      className="inline-flex h-6 items-center gap-1 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-2 text-[10.5px] font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-subtle)] disabled:opacity-50 cursor-pointer"
                    >
                      {isBusy ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Upload className="h-3 w-3" />
                      )}
                      <span>
                        {hasVideo
                          ? L({ pt: 'Trocar', en: 'Replace', fr: 'Remplacer' })
                          : L({ pt: 'MP4', en: 'Upload', fr: 'MP4' })}
                      </span>
                    </button>
                    {hasVideo && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleRemoveVideo(st.id)}
                        title={L({ pt: 'Remover clipe', en: 'Remove clip', fr: 'Supprimer' })}
                        aria-label={L({ pt: 'Remover clipe', en: 'Remove clip', fr: 'Supprimer' })}
                        className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-[var(--color-border-default)] text-[var(--color-text-muted)] hover:border-[var(--color-status-error)]/40 hover:text-[var(--color-status-error)] disabled:opacity-50 cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Recent Real Telemetry Log */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-text-primary)]">
            <Activity className="h-3.5 w-3.5 text-[var(--color-action-primary)]" />
            {L({
              pt: 'Eventos de Telemetria Recentes (Sessão Actual)',
              en: 'Recent Real Telemetry Events (Current Session)',
              fr: 'Événements de Télémétrie Récents',
            })}
          </span>
          <span className="font-mono text-[10.5px] text-[var(--color-text-muted)] tabular-nums">
            {diag.recentEvents.length} {L({ pt: 'registos', en: 'records', fr: 'entrées' })}
          </span>
        </div>

        <div className="max-h-44 overflow-y-auto rounded-xl border border-[var(--color-border-default)] bg-[var(--color-bg-subtle)] divide-y divide-[var(--color-border-default)]">
          {diag.recentEvents.length === 0 ? (
            <p className="p-3 text-xs text-[var(--color-text-muted)]">
              {L({
                pt: 'Nenhum evento registado ainda nesta sessão.',
                en: 'No telemetry events recorded yet in this session.',
                fr: 'Aucun événement enregistré pour le moment.',
              })}
            </p>
          ) : (
            diag.recentEvents.slice(0, 14).map((ev) => (
              <div
                key={ev.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 text-[11px] font-mono"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-semibold text-[var(--color-action-primary)]">
                    {ev.event}
                  </span>
                  {ev.state && (
                    <span className="text-[var(--color-text-primary)] truncate">
                      {ev.previousState ? `${ev.previousState} → ${ev.state}` : ev.state}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 text-[10px] text-[var(--color-text-muted)] tabular-nums shrink-0">
                  {ev.source && <span>{ev.source}</span>}
                  {typeof ev.durationMs === 'number' && <span>{ev.durationMs}ms</span>}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
