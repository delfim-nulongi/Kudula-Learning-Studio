import React, { useEffect, useRef, useState } from 'react';
import { motion, type TargetAndTransition, type Transition } from 'motion/react';
import {
  getKuduStateDefinition,
  KUDU_OFFICIAL_IDENTITY,
} from '@/src/lib/kudu/canonicalStates';
import { useKudu } from '@/src/lib/kudu/kuduContext';
import { kuduTelemetry } from '@/src/lib/kudu/kuduTelemetry';
import { useKuduVideoCatalog } from '@/src/lib/kudu/kuduVideoCatalog';
import type { KuduStateId } from '@/src/lib/kudu/types';
import { useApp } from '@/src/stores/appContext';
import { ensureKuduAssetsReady } from './KuduAssetManager';

export type KuduCompanionSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

export interface KuduCompanionProps {
  size?: KuduCompanionSize;
  /** Optional local override (strictly for static previews or onboarding welcome when needed) */
  stateOverride?: KuduStateId;
  /** Render a clean unboxed state caption next to/below KUDU */
  showCaption?: boolean;
  /** Layout orientation when showCaption is true */
  captionPlacement?: 'right' | 'bottom';
  /** Surface context for accessible aria-label */
  surface?: string;
  /** Live audio input amplitude (0..1) strictly during ACTIVE_LISTENING */
  audioLevel?: number;
  /** Allow rendering even if user toggled compact visibility? Defaults to false (respects user pref) */
  ignoreVisibilityPref?: boolean;
  className?: string;
}

const SIZE_CLASSES: Record<KuduCompanionSize, { box: string; ring: string; radius: string }> = {
  xs: { box: 'h-7 w-7', ring: 'p-[1.5px]', radius: 'rounded-lg' },
  sm: { box: 'h-10 w-10', ring: 'p-[2px]', radius: 'rounded-xl' },
  md: { box: 'h-14 w-14', ring: 'p-[2px]', radius: 'rounded-2xl' },
  lg: { box: 'h-20 w-20', ring: 'p-[2.5px]', radius: 'rounded-2xl' },
  xl: { box: 'h-28 w-28', ring: 'p-[3px]', radius: 'rounded-3xl' },
};

/**
 * Expressive multi-keyframe GPU-composited choreography for each of the 12 canonical states.
 * Brings the official 3D KUDU owl alive with natural posture shifts, rhythmic gestures, and
 * organic presence even when a cached MP4/WebM state clip has not been attached yet.
 */
function buildStateChoreography(
  stateId: KuduStateId,
  intensity: number,
  clampedAudio: number,
): { animate: TargetAndTransition; transition: Transition } {
  const k = Math.max(0.25, Math.min(1, intensity));

  switch (stateId) {
    case 'WELCOME':
      return {
        animate: {
          rotate: [0, -6.5 * k, 5.5 * k, -3.5 * k, 2 * k, 0],
          y: [0, -4.5 * k, -1.5 * k, -3 * k, 0],
          scale: [1, 1.055, 1.03, 1.045, 1],
        },
        transition: { duration: 2.2, repeat: Infinity, repeatDelay: 1.4, ease: 'easeInOut' },
      };
    case 'ACTIVE_LISTENING':
      return {
        animate: {
          rotate: [-3.5 * k, -6 * k - clampedAudio * 3, -2.5 * k],
          y: [-1 * k, -2.8 * k - clampedAudio * 2, -1 * k],
          scale: [1.02, 1.045 + clampedAudio * 0.055, 1.02],
        },
        transition: { duration: 1.35, repeat: Infinity, ease: 'easeInOut' },
      };
    case 'SOCRATIC_REFLECTION':
      return {
        animate: {
          rotate: [3 * k, 6.5 * k, 4 * k, 2.5 * k],
          y: [0, -1.5 * k, 0.5 * k, 0],
          scale: [1, 1.028, 1.01, 1],
        },
        transition: { duration: 3.4, repeat: Infinity, ease: 'easeInOut' },
      };
    case 'CELEBRATION':
      return {
        animate: {
          rotate: [0, -7 * k, 7 * k, -4 * k, 0],
          y: [0, -6.5 * k, -1 * k, -5 * k, 0],
          scale: [1, 1.08, 1.02, 1.065, 1],
        },
        transition: { duration: 1.5, repeat: Infinity, repeatDelay: 0.7, ease: 'easeInOut' },
      };
    case 'GENTLE_GUIDANCE':
      return {
        animate: {
          rotate: [-2 * k, -4.5 * k, -1.5 * k],
          y: [0, -2.2 * k, 0.5 * k],
          scale: [1.01, 1.038, 1.01],
        },
        transition: { duration: 2.6, repeat: Infinity, ease: 'easeInOut' },
      };
    case 'COGNITIVE_ALERT':
      return {
        animate: {
          rotate: [0, -4.5 * k, 4.5 * k, -2 * k, 0],
          y: [0, -3 * k, -1 * k, -2 * k, 0],
          scale: [1.02, 1.055, 1.03, 1.045, 1.02],
        },
        transition: { duration: 1.2, repeat: Infinity, repeatDelay: 1.2, ease: 'easeInOut' },
      };
    case 'RESTING_ZEN':
      return {
        animate: {
          rotate: [0, 1.4 * k, 0],
          y: [0.5 * k, 2.5 * k, 0.5 * k],
          scale: [0.99, 1.012, 0.99],
        },
        transition: { duration: 4.8, repeat: Infinity, ease: 'easeInOut' },
      };
    case 'DIALECTICAL_CHALLENGE':
      return {
        animate: {
          rotate: [-4.5 * k, 5.5 * k, -3 * k],
          y: [-0.5 * k, -2.5 * k, -0.5 * k],
          scale: [1.02, 1.048, 1.02],
        },
        transition: { duration: 2.4, repeat: Infinity, ease: 'easeInOut' },
      };
    case 'DISCOVERY':
      return {
        animate: {
          rotate: [0, 4.5 * k, -2 * k, 0],
          y: [0, -6 * k, -2.5 * k, 0],
          scale: [1, 1.075, 1.035, 1],
        },
        transition: { duration: 1.85, repeat: Infinity, repeatDelay: 1.0, ease: 'easeOut' },
      };
    case 'EPISTEMIC_RIGOUR':
      return {
        animate: {
          rotate: [-1.5 * k, 1.5 * k, -1.5 * k],
          y: [0, -1.8 * k, 0],
          scale: [1.01, 1.032, 1.01],
        },
        transition: { duration: 2.5, repeat: Infinity, ease: 'easeInOut' },
      };
    case 'CERTIFIED_PRIDE':
      return {
        animate: {
          rotate: [0, -2.5 * k, 2.5 * k, 0],
          y: [0, -4.5 * k, -2 * k, 0],
          scale: [1.02, 1.07, 1.045, 1.02],
        },
        transition: { duration: 2.4, repeat: Infinity, ease: 'easeInOut' },
      };
    case 'SILENT_MENTOR':
    default:
      return {
        animate: {
          rotate: [-1 * k, 1.2 * k, -1 * k],
          y: [0, -1.5 * k, 0],
          scale: [1, 1.022, 1],
        },
        transition: { duration: 4.2, repeat: Infinity, ease: 'easeInOut' },
      };
  }
}

/**
 * Reusable official KUDU Character Component (Hybrid Video + Lifelike Motion 2.5D Renderer).
 * - Preserves the exact official KUDU owl character identity (/assets/aistudio/screen_f834d45d.png).
 * - Automatically plays server-cached short muted MP4/WebM state clips when available in full motion mode.
 * - Seamlessly falls back to expressive 12-state compositor-only Motion choreography with zero visual breaks.
 * - Respects user preferences (visible / hidden, full / reduced / static) & OS prefers-reduced-motion.
 */
export function KuduCompanion({
  size = 'sm',
  stateOverride,
  showCaption = false,
  captionPlacement = 'right',
  surface = 'workspace',
  audioLevel = 0,
  ignoreVisibilityPref = false,
  className = '',
}: KuduCompanionProps) {
  const { locale } = useApp();
  const { snapshot } = useKudu();
  const { catalog } = useKuduVideoCatalog();
  const [imgFailed, setImgFailed] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [isBlinking, setIsBlinking] = useState(false);
  const activeAnimStateRef = useRef<KuduStateId | null>(null);

  const stateId: KuduStateId = stateOverride ?? snapshot.currentState;
  const def = getKuduStateDefinition(stateId);
  const effectiveMode = snapshot.effectiveAnimationMode;
  const intensity = snapshot.animationIntensity;

  const stateVideo = catalog.items.find(
    (item) => item.stateId === stateId && item.status === 'ready' && Boolean(item.videoUrl),
  );
  const shouldUseVideo =
    effectiveMode === 'full' && Boolean(stateVideo?.videoUrl) && !videoFailed;

  // Reset video load flags whenever target video URL changes
  useEffect(() => {
    setVideoReady(false);
    setVideoFailed(false);
  }, [stateVideo?.videoUrl, stateId]);

  // Preload official KUDU portrait once & log genuine fallback status
  useEffect(() => {
    void ensureKuduAssetsReady();
  }, []);

  // Subtle natural blinking cadence ONLY in full animation mode when displaying portrait fallback
  useEffect(() => {
    if (
      (!ignoreVisibilityPref && !snapshot.preferences.visible) ||
      effectiveMode !== 'full' ||
      (shouldUseVideo && videoReady) ||
      def.visual.blinkIntervalMs <= 0
    ) {
      setIsBlinking(false);
      return;
    }

    let blinkOffTimer: ReturnType<typeof setTimeout> | null = null;
    const interval = setInterval(() => {
      setIsBlinking(true);
      blinkOffTimer = setTimeout(() => setIsBlinking(false), 140);
    }, def.visual.blinkIntervalMs);

    return () => {
      clearInterval(interval);
      if (blinkOffTimer) clearTimeout(blinkOffTimer);
    };
  }, [
    def.visual.blinkIntervalMs,
    effectiveMode,
    ignoreVisibilityPref,
    shouldUseVideo,
    snapshot.preferences.visible,
    videoReady,
  ]);

  // Measure real animation lifecycle & short transition frame cadence strictly on state change
  useEffect(() => {
    if ((!ignoreVisibilityPref && !snapshot.preferences.visible) || stateOverride) return;
    if (effectiveMode === 'static') return;

    const animStart = performance.now();
    activeAnimStateRef.current = stateId;

    kuduTelemetry.record('kudu_animation_started', {
      state: stateId,
      source: surface,
      metadata: {
        mode: effectiveMode,
        clip: shouldUseVideo ? `cached_video:${stateId}` : def.visual.gestureClipName,
      },
    });

    // Bounded short RAF window (~360ms) to measure real transition FPS without continuous background loops
    let rafId: number | null = null;
    let frames = 0;
    const sampleWindowMs = Math.max(260, Math.round(def.visual.enterDurationSec * 1000));
    const sampleStart = performance.now();

    const tick = (now: number) => {
      frames += 1;
      const elapsed = now - sampleStart;
      if (elapsed < sampleWindowMs) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        if (frames >= 3 && elapsed > 0) {
          kuduTelemetry.recordMeasuredFps((frames * 1000) / elapsed);
        }
        kuduTelemetry.record('kudu_animation_completed', {
          state: stateId,
          source: surface,
          durationMs: now - animStart,
          metadata: {
            mode: effectiveMode,
            sampledFrames: frames,
          },
        });
      }
    };

    if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
      rafId = window.requestAnimationFrame(tick);
    }

    return () => {
      if (rafId !== null && typeof window !== 'undefined') {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [
    def.visual.enterDurationSec,
    def.visual.gestureClipName,
    effectiveMode,
    ignoreVisibilityPref,
    shouldUseVideo,
    snapshot.preferences.visible,
    snapshot.transitionSequence,
    stateId,
    stateOverride,
    surface,
  ]);

  if (!ignoreVisibilityPref && !snapshot.preferences.visible) {
    return null;
  }

  const sizeTokens = SIZE_CLASSES[size];
  const isFullMotion = effectiveMode === 'full';
  const isReducedMotion = effectiveMode === 'reduced';
  const isStatic = effectiveMode === 'static';

  const clampedAudio =
    stateId === 'ACTIVE_LISTENING' && isFullMotion
      ? Math.max(0, Math.min(1, audioLevel))
      : 0;

  const choreography = buildStateChoreography(stateId, intensity, clampedAudio);

  const captionText =
    snapshot.contextNote && !stateOverride
      ? snapshot.contextNote
      : def.shortCaption[locale] ?? def.shortCaption['pt-AO'];

  const stateDisplayName = def.displayName[locale] ?? def.displayName['pt-AO'];
  const ariaText = def.ariaAnnouncement[locale] ?? def.ariaAnnouncement['pt-AO'];

  const showParticles =
    isFullMotion &&
    (size === 'md' || size === 'lg' || size === 'xl') &&
    def.visual.particleAccent !== 'none';

  const showAcousticRing =
    isFullMotion && stateId === 'ACTIVE_LISTENING' && (size === 'md' || size === 'lg' || size === 'xl');

  const avatarFrame = (
    <div
      className={`relative shrink-0 select-none ${sizeTokens.box} ${sizeTokens.radius}`}
      data-kudu-state={stateId}
      data-kudu-mode={effectiveMode}
      data-kudu-renderer={shouldUseVideo && videoReady ? 'video_cached' : 'motion_25d_fallback'}
      aria-label={`${KUDU_OFFICIAL_IDENTITY.characterName} — ${stateDisplayName}. ${ariaText}`}
      title={`${KUDU_OFFICIAL_IDENTITY.characterName} · ${stateDisplayName}`}
    >
      {/* Subtle contextual halo glow (never loud or neon) */}
      {!isStatic && (
        <motion.div
          aria-hidden="true"
          initial={false}
          animate={{
            opacity:
              stateId === 'SILENT_MENTOR'
                ? 0.35
                : stateId === 'ACTIVE_LISTENING'
                  ? 0.72 + clampedAudio * 0.25
                  : 0.72,
            scale:
              isFullMotion && stateId === 'ACTIVE_LISTENING'
                ? 1.05 + clampedAudio * 0.1
                : isFullMotion && def.visual.breathCycleSec > 0 && stateId !== 'SILENT_MENTOR'
                  ? [1, 1.06, 1]
                  : 1,
          }}
          transition={
            isFullMotion && stateId !== 'ACTIVE_LISTENING' && stateId !== 'SILENT_MENTOR'
              ? {
                  duration: def.visual.breathCycleSec,
                  repeat: Infinity,
                  ease: 'easeInOut',
                }
              : { duration: isReducedMotion ? 0.2 : 0.3 }
          }
          className={`pointer-events-none absolute -inset-1 ${sizeTokens.radius} blur-md`}
          style={{ background: def.visual.haloColor }}
        />
      )}

      {/* Audio-reactive listening ripple strictly during ACTIVE_LISTENING */}
      {showAcousticRing && (
        <motion.div
          aria-hidden="true"
          animate={{
            scale: [1, 1.14 + clampedAudio * 0.1, 1],
            opacity: [0.55, 0.15, 0.55],
          }}
          transition={{ duration: 1.4, repeat: Infinity, ease: 'easeInOut' }}
          className={`pointer-events-none absolute -inset-1 border-2 ${sizeTokens.radius}`}
          style={{ borderColor: def.visual.ringToken }}
        />
      )}

      {/* Main animated character frame (compositor-only properties) */}
      <motion.div
        key={`${stateId}-${effectiveMode}`}
        initial={false}
        animate={
          isStatic
            ? { rotate: 0, y: 0, scale: 1 }
            : isReducedMotion
              ? { rotate: 0, y: 0, scale: 1, opacity: 1 }
              : shouldUseVideo && videoReady
                ? { rotate: 0, y: 0, scale: 1 + clampedAudio * 0.02 }
                : choreography.animate
        }
        transition={
          isStatic || isReducedMotion || (shouldUseVideo && videoReady)
            ? { duration: 0.22, ease: [0.16, 1, 0.3, 1] }
            : choreography.transition
        }
        className={`relative h-full w-full overflow-hidden ${sizeTokens.radius} ${sizeTokens.ring} border bg-[var(--color-bg-surface)] shadow-xs transition-colors duration-200`}
        style={{
          borderColor: def.visual.ringToken,
        }}
      >
        {/* Inner character media layer */}
        <div
          className={`relative h-full w-full overflow-hidden ${sizeTokens.radius} bg-[#EFECE8] dark:bg-[#1A2234]`}
        >
          {/* Base official KUDU portrait (always mounted for instant zero-flash fallback) */}
          {!imgFailed ? (
            <img
              src={KUDU_OFFICIAL_IDENTITY.officialFallbackPortraitPath}
              alt={`${KUDU_OFFICIAL_IDENTITY.characterName} — ${stateDisplayName}`}
              referrerPolicy="no-referrer"
              draggable={false}
              onError={() => {
                setImgFailed(true);
                kuduTelemetry.markFallbackAssetFailed('img_element_error');
              }}
              className="h-full w-full object-cover object-center transition-[filter,opacity] duration-300"
              style={{
                filter: isStatic ? 'none' : def.visual.filterProfile,
                opacity: shouldUseVideo && videoReady ? 0 : 1,
              }}
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-[var(--color-bg-subtle)] text-[var(--color-action-primary)] font-bold text-xs">
              KD
            </div>
          )}

          {/* Server-cached muted short MP4/WebM clip overlay when ready in full motion mode */}
          {shouldUseVideo && stateVideo?.videoUrl && (
            <video
              key={stateVideo.videoUrl}
              src={stateVideo.videoUrl}
              autoPlay
              muted
              playsInline
              loop
              preload="auto"
              onCanPlay={() => setVideoReady(true)}
              onError={() => {
                setVideoFailed(true);
                setVideoReady(false);
              }}
              className={`absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-200 ${
                videoReady ? 'opacity-100' : 'opacity-0'
              }`}
            />
          )}

          {/* Subtle natural eye-blink veil (only in full mode portrait fallback) */}
          {isFullMotion && !videoReady && isBlinking && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-[26%] h-[18%] bg-[#D9C7B5]/35 backdrop-blur-[0.5px] transition-opacity duration-100"
            />
          )}

          {/* Calm RESTING_ZEN dimmed eyelid veil */}
          {stateId === 'RESTING_ZEN' && !videoReady && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[#0B1C30]/18 transition-opacity duration-300"
            />
          )}

          {/* Epistemic rigour / Discovery subtle precision light sweep */}
          {isFullMotion && !videoReady && (stateId === 'EPISTEMIC_RIGOUR' || stateId === 'DISCOVERY') && (
            <motion.div
              aria-hidden="true"
              initial={{ x: '-100%', opacity: 0 }}
              animate={{ x: '130%', opacity: [0, 0.4, 0] }}
              transition={{ duration: 2.1, repeat: Infinity, ease: 'easeInOut', repeatDelay: 0.7 }}
              className={`pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent ${
                stateId === 'DISCOVERY' ? 'via-amber-300/50' : 'via-sky-300/45'
              } to-transparent`}
            />
          )}
        </div>
      </motion.div>

      {/* Restrained golden/amber micro-motes ONLY on confirmed CELEBRATION, DISCOVERY, CERTIFIED_PRIDE */}
      {showParticles && (
        <div aria-hidden="true" className="pointer-events-none absolute -inset-1.5">
          {[
            { top: '6%', right: '6%', delay: 0 },
            { top: '16%', left: '4%', delay: 0.25 },
            { bottom: '14%', right: '2%', delay: 0.5 },
          ].map((pt, idx) => (
            <motion.span
              key={`${stateId}-mote-${idx}`}
              initial={{ opacity: 0, scale: 0.4, y: 3 }}
              animate={{ opacity: [0, 0.85, 0], scale: [0.5, 1, 0.6], y: [3, -4, -7] }}
              transition={{
                duration: 1.8,
                delay: pt.delay,
                repeat: 1,
                ease: 'easeOut',
              }}
              className="absolute h-1.5 w-1.5 rounded-full bg-amber-400/90 shadow-xs"
              style={{
                top: pt.top,
                left: pt.left,
                right: pt.right,
                bottom: pt.bottom,
              }}
            />
          ))}
        </div>
      )}
    </div>
  );

  if (!showCaption) {
    return <div className={`inline-flex items-center ${className}`}>{avatarFrame}</div>;
  }

  return (
    <div
      className={`inline-flex min-w-0 ${
        captionPlacement === 'bottom'
          ? 'flex-col items-center text-center gap-1.5'
          : 'items-center gap-2.5 text-left'
      } ${className}`}
    >
      {avatarFrame}
      <div className="min-w-0">
        <p className="truncate text-xs font-semibold text-[var(--color-text-primary)]">
          {stateDisplayName}
        </p>
        <p
          aria-live={stateId === 'COGNITIVE_ALERT' ? 'polite' : 'off'}
          className="truncate text-[11px] text-[var(--color-text-muted)]"
        >
          {captionText}
        </p>
      </div>
    </div>
  );
}
