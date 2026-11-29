import React, { createContext, useCallback, useContext, useEffect, useMemo, useSyncExternalStore } from 'react';
import { useApp } from '@/src/stores/appContext';
import { getKuduStateDefinition } from './canonicalStates';
import {
  kuduBehaviourController,
  type SetKuduStateOptions,
} from './kuduBehaviourController';
import { emitKuduEvent } from './kuduEventBus';
import { kuduTelemetry } from './kuduTelemetry';
import type {
  KuduAnimationMode,
  KuduCanonicalStateDefinition,
  KuduControllerSnapshot,
  KuduDiagnosticsSnapshot,
  KuduDomainEvent,
  KuduPreferences,
  KuduStateId,
} from './types';

const KUDU_LOCAL_PREFS_KEY = 'kudula.kudu.prefs.v1';

function readLocalKuduPrefs(): Partial<KuduPreferences> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(KUDU_LOCAL_PREFS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<KuduPreferences>;
    return {
      visible: typeof parsed.visible === 'boolean' ? parsed.visible : undefined,
      animationMode:
        parsed.animationMode === 'full' ||
        parsed.animationMode === 'reduced' ||
        parsed.animationMode === 'static'
          ? parsed.animationMode
          : undefined,
      soundEffects: typeof parsed.soundEffects === 'boolean' ? parsed.soundEffects : undefined,
    };
  } catch {
    return {};
  }
}

function writeLocalKuduPrefs(prefs: KuduPreferences): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(KUDU_LOCAL_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors
  }
}

interface KuduContextValue {
  snapshot: KuduControllerSnapshot;
  activeDefinition: KuduCanonicalStateDefinition;
  setState: (state: KuduStateId, options?: SetKuduStateOptions) => boolean;
  emitEvent: (event: KuduDomainEvent) => void;
  cancelAnimation: (source?: string) => void;
  returnToResting: (source?: string) => void;
  updateKuduPreferences: (patch: Partial<KuduPreferences>) => Promise<void>;
  getDiagnostics: () => KuduDiagnosticsSnapshot;
}

const KuduContext = createContext<KuduContextValue | null>(null);

export function KuduProvider({ children }: { children: React.ReactNode }) {
  const { user, sessionId, updatePreferences } = useApp();

  const snapshot = useSyncExternalStore(
    (cb) => kuduBehaviourController.subscribe(cb),
    () => kuduBehaviourController.getSnapshot(),
    () => kuduBehaviourController.getSnapshot(),
  );

  // Sync OS prefers-reduced-motion dynamically
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    kuduBehaviourController.setOsReducedMotion(mq.matches);
    const onChange = (ev: MediaQueryListEvent) => {
      kuduBehaviourController.setOsReducedMotion(ev.matches);
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Hydrate preferences from authenticated UserPreferences or local fallback
  useEffect(() => {
    const localPrefs = readLocalKuduPrefs();
    const userPrefs = user?.preferences;
    const visible =
      typeof userPrefs?.kuduMascotVisible === 'boolean'
        ? userPrefs.kuduMascotVisible
        : localPrefs.visible ?? true;
    const animationMode: KuduAnimationMode =
      userPrefs?.kuduAnimationMode ?? localPrefs.animationMode ?? 'full';
    const soundEffects =
      typeof userPrefs?.kuduSoundEffects === 'boolean'
        ? userPrefs.kuduSoundEffects
        : localPrefs.soundEffects ?? false;

    kuduBehaviourController.updatePreferences(
      { visible, animationMode, soundEffects },
      userPrefs ? 'user_profile_sync' : 'local_storage_sync',
    );
  }, [
    user?.preferences?.kuduMascotVisible,
    user?.preferences?.kuduAnimationMode,
    user?.preferences?.kuduSoundEffects,
  ]);

  const updateKuduPreferences = useCallback(
    async (patch: Partial<KuduPreferences>) => {
      const current = kuduBehaviourController.getSnapshot().preferences;
      const merged: KuduPreferences = {
        visible: patch.visible ?? current.visible,
        animationMode: patch.animationMode ?? current.animationMode,
        soundEffects: patch.soundEffects ?? current.soundEffects,
      };
      kuduBehaviourController.updatePreferences(merged, 'user_settings');
      writeLocalKuduPrefs(merged);

      if (sessionId) {
        try {
          await updatePreferences({
            kuduMascotVisible: merged.visible,
            kuduAnimationMode: merged.animationMode,
            kuduSoundEffects: merged.soundEffects,
          });
        } catch {
          // Local preference remains applied if network sync fails
        }
      }
    },
    [sessionId, updatePreferences],
  );

  const value = useMemo<KuduContextValue>(
    () => ({
      snapshot,
      activeDefinition: getKuduStateDefinition(snapshot.currentState),
      setState: (state, options) => kuduBehaviourController.setState(state, options),
      emitEvent: (event) => emitKuduEvent(event),
      cancelAnimation: (source) => kuduBehaviourController.cancelActiveAnimation(source),
      returnToResting: (source) => kuduBehaviourController.returnToResting(source),
      updateKuduPreferences,
      getDiagnostics: () => kuduBehaviourController.getDiagnosticsSnapshot(),
    }),
    [snapshot, updateKuduPreferences],
  );

  return <KuduContext.Provider value={value}>{children}</KuduContext.Provider>;
}

export function useKudu(): KuduContextValue {
  const ctx = useContext(KuduContext);
  if (!ctx) {
    // Graceful fallback if rendered outside provider during isolated tests
    const snap = kuduBehaviourController.getSnapshot();
    return {
      snapshot: snap,
      activeDefinition: getKuduStateDefinition(snap.currentState),
      setState: (state, options) => kuduBehaviourController.setState(state, options),
      emitEvent: (event) => emitKuduEvent(event),
      cancelAnimation: (source) => kuduBehaviourController.cancelActiveAnimation(source),
      returnToResting: (source) => kuduBehaviourController.returnToResting(source),
      updateKuduPreferences: async (patch) => {
        kuduBehaviourController.updatePreferences(patch, 'fallback_hook');
      },
      getDiagnostics: () => kuduBehaviourController.getDiagnosticsSnapshot(),
    };
  }
  return ctx;
}

export function useKuduDiagnostics(): KuduDiagnosticsSnapshot {
  const controllerSnap = useSyncExternalStore(
    (cb) => kuduBehaviourController.subscribe(cb),
    () => kuduBehaviourController.getSnapshot(),
    () => kuduBehaviourController.getSnapshot(),
  );
  const telemetryVersion = useSyncExternalStore(
    (cb) => kuduTelemetry.subscribe(cb),
    () =>
      `${kuduTelemetry.totalTransitions}:${kuduTelemetry.suppressedByCooldown}:${kuduTelemetry.suppressedByPriority}:${kuduTelemetry.suppressedByDuplicate}:${kuduTelemetry.interruptedAnimations}:${kuduTelemetry.getRecentEvents().length}:${kuduTelemetry.getMeasuredFps() ?? 'n'}:${kuduTelemetry.assetStatus.fallbackImageLoaded}`,
    () => '0',
  );

  return useMemo(
    () => kuduBehaviourController.getDiagnosticsSnapshot(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [controllerSnap, telemetryVersion],
  );
}
