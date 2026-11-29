import { getKuduStateDefinition } from './canonicalStates';
import { kuduEventBus } from './kuduEventBus';
import { playKuduSubtleCue } from './kuduSound';
import { kuduTelemetry } from './kuduTelemetry';
import type {
  KuduAnimationMode,
  KuduControllerSnapshot,
  KuduDiagnosticsSnapshot,
  KuduDomainEvent,
  KuduPreferences,
  KuduStateId,
} from './types';

export interface SetKuduStateOptions {
  source?: string;
  contextNote?: string | null;
  durationMs?: number | null;
  force?: boolean;
  bypassCooldown?: boolean;
  /** If true, updates the contextual resting state that temporary animations revert to */
  updateResting?: boolean;
}

type SnapshotListener = () => void;

const DEFAULT_PREFS: KuduPreferences = {
  visible: true,
  animationMode: 'full',
  soundEffects: false,
};

const WELCOME_SESSION_KEY = 'kudula.kudu.welcomeShown';

function resolveEffectiveAnimationMode(
  prefs: KuduPreferences,
  osReducedMotion: boolean,
): KuduAnimationMode {
  if (prefs.animationMode === 'static') return 'static';
  if (osReducedMotion || prefs.animationMode === 'reduced') return 'reduced';
  return 'full';
}

/**
 * Central KUDU Behaviour Controller.
 * Single authoritative state machine coordinating all 12 canonical states across the platform:
 * - Deterministic priority resolution (1 = highest, 10 = lowest)
 * - Cooldown & duplicate event suppression
 * - Graceful interruption & cancellation
 * - Automatic return to contextual resting state (SILENT_MENTOR or RESTING_ZEN)
 * - Safe recovery after errors (never stuck in a temporary state)
 * - Real telemetry instrumentation
 */
export class KuduBehaviourController {
  private currentState: KuduStateId = 'SILENT_MENTOR';
  private previousState: KuduStateId = 'SILENT_MENTOR';
  private restingState: KuduStateId = 'SILENT_MENTOR';
  private contextNote: string | null = null;
  private source = 'system_init';
  private stateEnteredAt = Date.now();
  private transitionSequence = 0;
  private animationIntensity = 1;
  private durationOverrideMs: number | null = null;
  private isTemporary = false;

  private preferences: KuduPreferences = { ...DEFAULT_PREFS };
  private osReducedMotion = false;

  private revertTimer: ReturnType<typeof setTimeout> | null = null;
  private lastTriggeredAt = new Map<KuduStateId, number>();
  private welcomeConsumed = false;
  private listeners = new Set<SnapshotListener>();
  private cachedSnapshot: KuduControllerSnapshot;
  private unsubscribeBus: (() => void) | null = null;

  constructor() {
    this.welcomeConsumed = this.readWelcomeConsumed();
    this.cachedSnapshot = this.buildSnapshot();
    this.unsubscribeBus = kuduEventBus.subscribe((event) => {
      this.receiveEvent(event);
    });
  }

  private readWelcomeConsumed(): boolean {
    if (typeof window === 'undefined') return false;
    try {
      return window.sessionStorage.getItem(WELCOME_SESSION_KEY) === '1';
    } catch {
      return false;
    }
  }

  private markWelcomeConsumed(): void {
    this.welcomeConsumed = true;
    if (typeof window === 'undefined') return;
    try {
      window.sessionStorage.setItem(WELCOME_SESSION_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  }

  public getSnapshot(): KuduControllerSnapshot {
    return this.cachedSnapshot;
  }

  public getDiagnosticsSnapshot(): KuduDiagnosticsSnapshot {
    return {
      activeState: this.currentState,
      previousState: this.previousState,
      restingState: this.restingState,
      activeRenderer: kuduTelemetry.assetStatus.activeRenderer,
      assetStatus: { ...kuduTelemetry.assetStatus },
      preferences: { ...this.preferences },
      osReducedMotion: this.osReducedMotion,
      effectiveAnimationMode: resolveEffectiveAnimationMode(this.preferences, this.osReducedMotion),
      totalTransitions: kuduTelemetry.totalTransitions,
      suppressedByCooldown: kuduTelemetry.suppressedByCooldown,
      suppressedByPriority: kuduTelemetry.suppressedByPriority,
      suppressedByDuplicate: kuduTelemetry.suppressedByDuplicate,
      interruptedAnimations: kuduTelemetry.interruptedAnimations,
      animationFailures: kuduTelemetry.animationFailures,
      lastTransitionMs: kuduTelemetry.lastTransitionMs,
      avgTransitionMs: kuduTelemetry.getAverageTransitionMs(),
      measuredFps: kuduTelemetry.getMeasuredFps(),
      recentEvents: kuduTelemetry.getRecentEvents(),
    };
  }

  public subscribe(listener: SnapshotListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public setAnimationIntensity(intensity: number): void {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(intensity) ? intensity : 1));
    if (clamped === this.animationIntensity) return;
    this.animationIntensity = clamped;
    this.emitSnapshot();
  }

  public setAnimationDuration(durationMs: number | null): void {
    const normalized =
      durationMs === null ? null : Math.max(1200, Math.min(20000, Math.round(durationMs)));
    if (normalized === this.durationOverrideMs) return;
    this.durationOverrideMs = normalized;
    this.emitSnapshot();
  }

  public setOsReducedMotion(reduced: boolean): void {
    if (this.osReducedMotion === reduced) return;
    this.osReducedMotion = reduced;
    this.emitSnapshot();
  }

  public updatePreferences(next: Partial<KuduPreferences>, source = 'settings'): void {
    const merged: KuduPreferences = {
      visible: next.visible ?? this.preferences.visible,
      animationMode: next.animationMode ?? this.preferences.animationMode,
      soundEffects: next.soundEffects ?? this.preferences.soundEffects,
    };
    const changed =
      merged.visible !== this.preferences.visible ||
      merged.animationMode !== this.preferences.animationMode ||
      merged.soundEffects !== this.preferences.soundEffects;

    if (!changed) return;

    this.preferences = merged;
    kuduTelemetry.record('kudu_preference_changed', {
      source,
      state: this.currentState,
      metadata: {
        visible: merged.visible,
        animationMode: merged.animationMode,
        soundEffects: merged.soundEffects,
      },
    });
    this.emitSnapshot();
  }

  /**
   * Cancel any active temporary animation and revert cleanly to resting/neutral state.
   */
  public cancelActiveAnimation(source = 'manual_cancel'): void {
    if (this.revertTimer) {
      clearTimeout(this.revertTimer);
      this.revertTimer = null;
    }
    if (this.currentState !== this.restingState) {
      kuduTelemetry.record('kudu_animation_interrupted', {
        state: this.currentState,
        previousState: this.previousState,
        source,
        reason: 'active_animation_cancelled',
      });
      this.applyState(this.restingState, {
        source,
        contextNote: null,
        durationMs: null,
        isTemporary: false,
      });
    }
  }

  public returnToResting(source = 'return_to_resting'): void {
    this.cancelActiveAnimation(source);
  }

  public returnToPrevious(source = 'return_to_previous'): void {
    const target = this.previousState || this.restingState;
    this.setState(target, { source, force: true, bypassCooldown: true });
  }

  /**
   * Resolve a real application domain event into the appropriate canonical state.
   */
  public receiveEvent(event: KuduDomainEvent): boolean {
    switch (event.type) {
      case 'onboarding_started':
        return this.setState('WELCOME', {
          source: event.source,
          contextNote: event.contextNote ?? null,
          bypassCooldown: false,
        });

      case 'workspace_entered':
        if (this.welcomeConsumed) {
          return this.setState('SILENT_MENTOR', {
            source: event.source,
            contextNote: event.contextNote ?? null,
            updateResting: true,
          });
        }
        this.markWelcomeConsumed();
        return this.setState('WELCOME', {
          source: event.source,
          contextNote: event.contextNote ?? null,
        });

      case 'welcome_explicit':
        this.markWelcomeConsumed();
        return this.setState('WELCOME', {
          source: event.source,
          contextNote: event.contextNote ?? null,
          bypassCooldown: true,
        });

      // Voice: strictly bound to real microphone / processing lifecycle
      case 'voice_mic_activated':
      case 'voice_learner_speaking':
        return this.setState('ACTIVE_LISTENING', {
          source: event.source,
          contextNote: event.contextNote ?? null,
          durationMs: null,
          force: this.currentState !== 'COGNITIVE_ALERT',
        });

      case 'voice_listening_completed':
        if (this.currentState === 'ACTIVE_LISTENING') {
          return this.setState('SOCRATIC_REFLECTION', {
            source: event.source,
            contextNote: event.contextNote ?? null,
            force: true,
          });
        }
        return false;

      case 'voice_response_started':
        return this.setState(event.isSocratic === false ? 'EPISTEMIC_RIGOUR' : 'SOCRATIC_REFLECTION', {
          source: event.source,
          contextNote: event.contextNote ?? null,
          force: this.currentState === 'ACTIVE_LISTENING',
        });

      case 'voice_response_completed':
        if (this.currentState === 'ACTIVE_LISTENING' || this.currentState === 'SOCRATIC_REFLECTION') {
          return this.setState(this.restingState, {
            source: event.source,
            contextNote: event.contextNote ?? null,
            force: true,
            bypassCooldown: true,
          });
        }
        return false;

      case 'voice_session_ended':
        if (this.currentState === 'ACTIVE_LISTENING') {
          this.returnToResting(event.source);
          return true;
        }
        return false;

      // Tutor Kudu & Socratic Mode
      case 'tutor_interaction_started':
        return this.setState(event.isSocratic ? 'SOCRATIC_REFLECTION' : 'SILENT_MENTOR', {
          source: event.source,
          contextNote: event.contextNote ?? null,
        });

      case 'tutor_socratic_activated':
        return this.setState('SOCRATIC_REFLECTION', {
          source: event.source,
          contextNote: event.contextNote ?? null,
        });

      case 'tutor_dialectical_challenge':
        return this.setState('DIALECTICAL_CHALLENGE', {
          source: event.source,
          contextNote: event.contextNote ?? null,
        });

      case 'tutor_question_submitted':
        if (event.isDialectical) {
          return this.setState('DIALECTICAL_CHALLENGE', {
            source: event.source,
            contextNote: event.contextNote ?? null,
          });
        }
        return this.setState(event.isSocratic ? 'SOCRATIC_REFLECTION' : 'EPISTEMIC_RIGOUR', {
          source: event.source,
          contextNote: event.contextNote ?? null,
        });

      case 'tutor_hint_requested':
      case 'tutor_explanation_requested':
        return this.setState('GENTLE_GUIDANCE', {
          source: event.source,
          contextNote: event.contextNote ?? null,
        });

      case 'tutor_synthesis_completed':
        if (event.confirmed === false) return false;
        return this.setState('DISCOVERY', {
          source: event.source,
          contextNote: event.contextNote ?? null,
        });

      case 'tutor_response_completed':
        if (event.hasCitationGap) {
          return this.setState('COGNITIVE_ALERT', {
            source: event.source,
            contextNote: event.contextNote ?? null,
          });
        }
        if (this.currentState === 'EPISTEMIC_RIGOUR' || this.currentState === 'SOCRATIC_REFLECTION') {
          return this.setState(this.restingState, {
            source: event.source,
            contextNote: null,
            force: true,
            bypassCooldown: true,
          });
        }
        return false;

      // Smart Library & Reading Workspace
      case 'document_opened':
      case 'studio_activity_started':
        this.restingState = 'SILENT_MENTOR';
        if (this.currentState === 'RESTING_ZEN') {
          return this.setState('SILENT_MENTOR', {
            source: event.source,
            contextNote: event.contextNote ?? null,
            force: true,
            updateResting: true,
          });
        }
        return this.setState('SILENT_MENTOR', {
          source: event.source,
          contextNote: event.contextNote ?? null,
          updateResting: true,
        });

      case 'document_analysis_started':
      case 'source_verification_started':
        return this.setState('EPISTEMIC_RIGOUR', {
          source: event.source,
          contextNote: event.contextNote ?? null,
        });

      case 'document_analysis_completed':
      case 'source_verification_completed':
        if (event.hasCitationGap) {
          return this.setState('COGNITIVE_ALERT', {
            source: event.source,
            contextNote: event.contextNote ?? null,
          });
        }
        if (this.currentState === 'EPISTEMIC_RIGOUR') {
          return this.setState(this.restingState, {
            source: event.source,
            contextNote: null,
            force: true,
            bypassCooldown: true,
          });
        }
        return false;

      case 'citation_issue_detected':
        return this.setState('COGNITIVE_ALERT', {
          source: event.source,
          contextNote: event.contextNote ?? null,
        });

      case 'citation_issue_resolved':
        if (this.currentState === 'COGNITIVE_ALERT') {
          return this.setState(this.restingState, {
            source: event.source,
            contextNote: null,
            force: true,
            bypassCooldown: true,
          });
        }
        return false;

      case 'concept_connection_identified':
        if (event.confirmed === false) return false;
        return this.setState('DISCOVERY', {
          source: event.source,
          contextNote: event.contextNote ?? null,
        });

      // Quizzes & Flashcards (strictly gated on real validation outcomes)
      case 'quiz_question_presented':
        if (this.currentState === 'SILENT_MENTOR' || this.currentState === 'RESTING_ZEN') {
          return this.setState('SILENT_MENTOR', {
            source: event.source,
            contextNote: event.contextNote ?? null,
          });
        }
        return false;

      case 'quiz_answer_validated':
        if (event.isCorrect === false || event.needsGuidance) {
          return this.setState('GENTLE_GUIDANCE', {
            source: event.source,
            contextNote: event.contextNote ?? null,
          });
        }
        // Avoid celebrating every single trivial click — stay calm unless milestone confirmed
        return false;

      case 'quiz_completed':
      case 'exercise_completed':
        if (!event.confirmed) return false;
        if (typeof event.scorePercent === 'number' && event.scorePercent < 65) {
          return this.setState('GENTLE_GUIDANCE', {
            source: event.source,
            contextNote: event.contextNote ?? null,
          });
        }
        return this.setState('CELEBRATION', {
          source: event.source,
          contextNote: event.contextNote ?? null,
        });

      case 'flashcard_reviewed':
        if (event.needsGuidance) {
          return this.setState('GENTLE_GUIDANCE', {
            source: event.source,
            contextNote: event.contextNote ?? null,
          });
        }
        return false;

      case 'flashcard_deck_mastered':
      case 'learning_milestone_reached':
        if (!event.confirmed) return false;
        return this.setState('CELEBRATION', {
          source: event.source,
          contextNote: event.contextNote ?? null,
        });

      // Courses & Verified Credentials
      case 'course_started':
        return this.setState('EPISTEMIC_RIGOUR', {
          source: event.source,
          contextNote: event.contextNote ?? null,
          durationMs: 2800,
        });

      case 'lesson_completed':
        if (!event.confirmed) return false;
        return this.setState('DISCOVERY', {
          source: event.source,
          contextNote: event.contextNote ?? null,
        });

      case 'course_completed':
      case 'certificate_issued':
        if (!event.confirmed) return false;
        return this.setState('CERTIFIED_PRIDE', {
          source: event.source,
          contextNote: event.contextNote ?? null,
        });

      // Explicit user-initiated rest
      case 'cognitive_rest_started':
        this.restingState = 'RESTING_ZEN';
        return this.setState('RESTING_ZEN', {
          source: event.source,
          contextNote: event.contextNote ?? null,
          force: true,
          updateResting: true,
          durationMs: null,
        });

      case 'cognitive_rest_ended':
        this.restingState = 'SILENT_MENTOR';
        return this.setState('SILENT_MENTOR', {
          source: event.source,
          contextNote: event.contextNote ?? null,
          force: true,
          updateResting: true,
          durationMs: null,
        });

      // Never stay stuck in a temporary active state after an operation error
      case 'operation_failed':
        if (this.currentState !== 'SILENT_MENTOR' && this.currentState !== 'RESTING_ZEN') {
          this.returnToResting(event.source);
          return true;
        }
        return false;

      default:
        return false;
    }
  }

  /**
   * Core priority-aware state transition resolver.
   */
  public setState(nextState: KuduStateId, options: SetKuduStateOptions = {}): boolean {
    const startMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const source = options.source ?? 'direct_set';
    const nextDef = getKuduStateDefinition(nextState);
    const currentDef = getKuduStateDefinition(this.currentState);

    kuduTelemetry.record('kudu_state_requested', {
      state: nextState,
      previousState: this.currentState,
      source,
      metadata: {
        force: Boolean(options.force),
        requestedPriority: nextDef.priority,
        currentPriority: currentDef.priority,
      },
    });

    // 1. Deduplicate repeated identical state requests (unless forced or context note changed significantly)
    if (nextState === this.currentState && !options.force) {
      kuduTelemetry.recordSuppression('duplicate');
      return false;
    }

    // 2. Enforce priority hierarchy: lower-priority (higher number) cannot interrupt active higher-priority state
    const currentIsActiveOverride =
      this.currentState !== this.restingState &&
      (this.isTemporary || this.currentState === 'ACTIVE_LISTENING');

    if (!options.force && currentIsActiveOverride && nextDef.priority > currentDef.priority) {
      kuduTelemetry.recordSuppression('priority');
      return false;
    }

    // 3. Enforce per-state cooldowns to prevent animation spam
    if (!options.bypassCooldown && !options.force && nextDef.cooldownMs > 0) {
      const lastAt = this.lastTriggeredAt.get(nextState);
      const now = Date.now();
      if (lastAt && now - lastAt < nextDef.cooldownMs) {
        kuduTelemetry.recordSuppression('cooldown');
        return false;
      }
    }

    // 4. Record interruption if preempting a running temporary state
    if (this.revertTimer && this.currentState !== nextState) {
      clearTimeout(this.revertTimer);
      this.revertTimer = null;
      kuduTelemetry.record('kudu_animation_interrupted', {
        state: this.currentState,
        previousState: this.previousState,
        source,
        reason: `preempted_by_${nextState}`,
      });
    }

    if (options.updateResting && (nextState === 'SILENT_MENTOR' || nextState === 'RESTING_ZEN')) {
      this.restingState = nextState;
    }

    const effectiveDuration =
      options.durationMs !== undefined
        ? options.durationMs
        : this.durationOverrideMs !== null && nextDef.revertToResting
          ? this.durationOverrideMs
          : nextDef.defaultDurationMs;

    const isTemporary = Boolean(nextDef.revertToResting && effectiveDuration && effectiveDuration > 0);

    this.applyState(nextState, {
      source,
      contextNote: options.contextNote ?? null,
      durationMs: effectiveDuration,
      isTemporary,
      transitionStartMs: startMs,
    });

    if (this.preferences.soundEffects && nextDef.optionalToneHz) {
      playKuduSubtleCue(nextDef.optionalToneHz);
    }

    return true;
  }

  private applyState(
    nextState: KuduStateId,
    meta: {
      source: string;
      contextNote: string | null;
      durationMs: number | null;
      isTemporary: boolean;
      transitionStartMs?: number;
    },
  ): void {
    const prev = this.currentState;
    this.previousState = prev;
    this.currentState = nextState;
    this.contextNote = meta.contextNote;
    this.source = meta.source;
    this.stateEnteredAt = Date.now();
    this.transitionSequence += 1;
    this.isTemporary = meta.isTemporary;
    this.lastTriggeredAt.set(nextState, this.stateEnteredAt);

    if (this.revertTimer) {
      clearTimeout(this.revertTimer);
      this.revertTimer = null;
    }

    if (meta.isTemporary && meta.durationMs && meta.durationMs > 0) {
      const seqAtSchedule = this.transitionSequence;
      this.revertTimer = setTimeout(() => {
        if (this.transitionSequence !== seqAtSchedule) return;
        this.revertTimer = null;
        this.applyState(this.restingState, {
          source: 'auto_revert_resting',
          contextNote: null,
          durationMs: null,
          isTemporary: false,
        });
      }, meta.durationMs);
    }

    const endMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const transitionDuration =
      typeof meta.transitionStartMs === 'number' ? Math.max(0.1, endMs - meta.transitionStartMs) : 0.5;

    kuduTelemetry.record('kudu_state_changed', {
      state: nextState,
      previousState: prev,
      source: meta.source,
      durationMs: transitionDuration,
      metadata: {
        temporary: meta.isTemporary,
        revertTo: meta.isTemporary ? this.restingState : null,
      },
    });

    this.emitSnapshot();
  }

  private buildSnapshot(): KuduControllerSnapshot {
    return {
      currentState: this.currentState,
      previousState: this.previousState,
      restingState: this.restingState,
      contextNote: this.contextNote,
      source: this.source,
      stateEnteredAt: this.stateEnteredAt,
      transitionSequence: this.transitionSequence,
      animationIntensity: this.animationIntensity,
      durationOverrideMs: this.durationOverrideMs,
      isTemporary: this.isTemporary,
      preferences: { ...this.preferences },
      osReducedMotion: this.osReducedMotion,
      effectiveAnimationMode: resolveEffectiveAnimationMode(this.preferences, this.osReducedMotion),
    };
  }

  private emitSnapshot(): void {
    this.cachedSnapshot = this.buildSnapshot();
    for (const listener of this.listeners) {
      listener();
    }
  }

  public dispose(): void {
    if (this.revertTimer) {
      clearTimeout(this.revertTimer);
      this.revertTimer = null;
    }
    this.unsubscribeBus?.();
    this.unsubscribeBus = null;
    this.listeners.clear();
  }
}

export const kuduBehaviourController = new KuduBehaviourController();
