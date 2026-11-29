import { KUDU_OFFICIAL_IDENTITY } from './canonicalStates';
import type {
  KuduAssetStatus,
  KuduRendererKind,
  KuduStateId,
  KuduTelemetryEventName,
  KuduTelemetryRecord,
} from './types';

const MAX_RECENT_EVENTS = 60;
const MAX_TRANSITION_SAMPLES = 40;
const MAX_FPS_SAMPLES = 20;

type TelemetryListener = () => void;

/**
 * Real, in-session telemetry & performance diagnostic store for the KUDU Character System.
 * Strictly records genuine runtime events and measurements — zero fabricated metrics
 * and zero biometric/cognitive inference about learners.
 */
class KuduTelemetryStore {
  private events: KuduTelemetryRecord[] = [];
  private listeners = new Set<TelemetryListener>();
  private transitionSamplesMs: number[] = [];
  private fpsSamples: number[] = [];

  public totalTransitions = 0;
  public suppressedByCooldown = 0;
  public suppressedByPriority = 0;
  public suppressedByDuplicate = 0;
  public interruptedAnimations = 0;
  public animationFailures = 0;
  public lastTransitionMs: number | null = null;

  public assetStatus: KuduAssetStatus = {
    official3DModelPath: KUDU_OFFICIAL_IDENTITY.official3DAssetExpectedPath,
    official3DModelAvailable: false,
    hasWorkingRig: false,
    fallbackImagePath: KUDU_OFFICIAL_IDENTITY.officialFallbackPortraitPath,
    fallbackImageLoaded: false,
    fallbackImageError: false,
    assetLoadTimeMs: null,
    activeRenderer: 'motion_25d_fallback',
    fallbackReason: 'Official rigged 3D master asset (.glb) is not present in workspace; using approved KUDU portrait with Motion 2.5D fallback renderer.',
  };

  private fallbackLogged = false;

  public record(
    event: KuduTelemetryEventName,
    payload?: {
      state?: KuduStateId;
      previousState?: KuduStateId;
      source?: string;
      durationMs?: number;
      reason?: string;
      renderer?: KuduRendererKind;
      metadata?: Record<string, string | number | boolean | null>;
    },
  ): KuduTelemetryRecord {
    const entry: KuduTelemetryRecord = {
      id: `kt_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      event,
      timestamp: new Date().toISOString(),
      state: payload?.state,
      previousState: payload?.previousState,
      source: payload?.source,
      durationMs: typeof payload?.durationMs === 'number' ? Number(payload.durationMs.toFixed(2)) : undefined,
      reason: payload?.reason,
      renderer: payload?.renderer ?? this.assetStatus.activeRenderer,
      metadata: payload?.metadata,
    };

    this.events = [entry, ...this.events].slice(0, MAX_RECENT_EVENTS);

    if (event === 'kudu_state_changed') {
      this.totalTransitions += 1;
      if (typeof payload?.durationMs === 'number' && Number.isFinite(payload.durationMs)) {
        this.lastTransitionMs = Number(payload.durationMs.toFixed(2));
        this.transitionSamplesMs.push(this.lastTransitionMs);
        if (this.transitionSamplesMs.length > MAX_TRANSITION_SAMPLES) {
          this.transitionSamplesMs.shift();
        }
      }
    } else if (event === 'kudu_animation_interrupted') {
      this.interruptedAnimations += 1;
    } else if (event === 'kudu_animation_failed') {
      this.animationFailures += 1;
    }

    this.notify();
    return entry;
  }

  public recordSuppression(kind: 'cooldown' | 'priority' | 'duplicate'): void {
    if (kind === 'cooldown') this.suppressedByCooldown += 1;
    else if (kind === 'priority') this.suppressedByPriority += 1;
    else this.suppressedByDuplicate += 1;
    this.notify();
  }

  public recordMeasuredFps(fps: number): void {
    if (!Number.isFinite(fps) || fps <= 0 || fps > 240) return;
    this.fpsSamples.push(Math.round(fps));
    if (this.fpsSamples.length > MAX_FPS_SAMPLES) {
      this.fpsSamples.shift();
    }
    this.notify();
  }

  public markFallbackActivated(renderer: KuduRendererKind, reason: string): void {
    this.assetStatus = {
      ...this.assetStatus,
      activeRenderer: renderer,
      fallbackReason: reason,
    };
    if (!this.fallbackLogged) {
      this.fallbackLogged = true;
      this.record('kudu_fallback_activated', {
        renderer,
        reason,
        source: 'KuduAssetManager',
        metadata: {
          missing3DAsset: this.assetStatus.official3DModelPath,
          fallbackPortrait: this.assetStatus.fallbackImagePath,
        },
      });
    } else {
      this.notify();
    }
  }

  public markFallbackAssetLoaded(loadTimeMs: number): void {
    if (this.assetStatus.fallbackImageLoaded) return;
    this.assetStatus = {
      ...this.assetStatus,
      fallbackImageLoaded: true,
      fallbackImageError: false,
      assetLoadTimeMs: Number(loadTimeMs.toFixed(1)),
    };
    this.record('kudu_asset_loaded', {
      durationMs: loadTimeMs,
      source: 'KuduAssetManager',
      metadata: {
        assetPath: this.assetStatus.fallbackImagePath,
        kind: 'approved_2d_3d_render_portrait',
      },
    });
  }

  public markFallbackAssetFailed(reason: string): void {
    this.assetStatus = {
      ...this.assetStatus,
      fallbackImageLoaded: false,
      fallbackImageError: true,
    };
    this.record('kudu_asset_load_failed', {
      source: 'KuduAssetManager',
      reason,
      metadata: {
        assetPath: this.assetStatus.fallbackImagePath,
      },
    });
  }

  public getAverageTransitionMs(): number | null {
    if (this.transitionSamplesMs.length === 0) return null;
    const sum = this.transitionSamplesMs.reduce((acc, v) => acc + v, 0);
    return Number((sum / this.transitionSamplesMs.length).toFixed(2));
  }

  public getMeasuredFps(): number | null {
    if (this.fpsSamples.length === 0) return null;
    const sum = this.fpsSamples.reduce((acc, v) => acc + v, 0);
    return Math.round(sum / this.fpsSamples.length);
  }

  public getRecentEvents(): KuduTelemetryRecord[] {
    return this.events;
  }

  public subscribe(listener: TelemetryListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    for (const listener of this.listeners) {
      listener();
    }
  }
}

export const kuduTelemetry = new KuduTelemetryStore();
